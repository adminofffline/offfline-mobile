import React, { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import {
  clearBootstrap,
  getBootstrapState,
  loadBootstrap,
  patchBootstrapSection,
  reloadBootstrapSection,
  subscribeBootstrap,
} from '../store/bootstrapStore';
import { subscribeRealtime } from '../services/realtimeClient';
import { isSectionError } from '../types/bootstrap';
import { createAccess } from '../utils/access';
import type { Access } from '../utils/access';
import type { BootstrapLabel, BootstrapPayload, BootstrapSectionName } from '../types/bootstrap';

/**
 * Fetches the role bootstrap once per session and revalidates it (conditional GET) on foreground
 * and on the server's `bootstrap:changed` event. Screens read it through the hooks below and must
 * not re-fetch anything that is already in it.
 */
export const BootstrapProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { token, user } = useAuth();
  const signedIn = Boolean(token && user);

  useEffect(() => {
    if (!signedIn) {
      clearBootstrap();
      return;
    }
    // Already fetched from the network this session (sign-in / restore): nothing to do. Served from the
    // persisted cache: revalidate now with the cached ETag.
    loadBootstrap({ force: getBootstrapState().source !== 'network' }).catch(() => {});
  }, [signedIn, user?._id]);

  useEffect(() => {
    if (!signedIn) return;
    const revalidate = () => loadBootstrap({ force: true }).catch(() => {});
    const offRealtime = subscribeRealtime(['bootstrap', '*'], (eventName) => {
      if (eventName === 'bootstrap:changed' || eventName === 'pricing:updated' || eventName === 'reconnected') revalidate();
    });
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') revalidate();
    });
    return () => {
      offRealtime();
      appState.remove();
    };
  }, [signedIn]);

  return <>{children}</>;
};

function useStore() {
  return useSyncExternalStore(subscribeBootstrap, getBootstrapState, getBootstrapState);
}

export function useBootstrap() {
  const state = useStore();
  const reload = useCallback(() => loadBootstrap({ force: true }), []);
  return { ...state, reload };
}

/** One section of the bootstrap. `error` is set when only that section failed; `retry` re-fetches just it. */
export function useBootstrapSection<K extends BootstrapSectionName>(section: K) {
  const { data, status } = useStore();
  const raw = data ? data[section] : undefined;
  const failed = isSectionError(raw);
  const retry = useCallback(() => reloadBootstrapSection(section), [section]);
  return {
    data: failed ? undefined : (raw as Exclude<BootstrapPayload[K], { error: string }> | undefined),
    loading: status === 'loading' || (status === 'idle' && !data),
    error: failed ? (raw as { error: string }).error : null,
    retry,
  };
}

/**
 * The one access helper (utils/access): `can(permission)`, `route('METHOD /path')`, `nav(key)`, `surface`.
 * Authorization shown in the UI comes from the backend; the backend still re-checks every request.
 */
export function useAccess(): Access {
  const { data } = useStore();
  return useMemo(() => createAccess(data), [data]);
}

export function useLabels(group: string): Record<string, BootstrapLabel> {
  const { data } = useBootstrapSection('labels');
  return useMemo(() => (data && (data as any)[group]) || {}, [data, group]);
}

export function useOptions<T = any>(name: string): T | undefined {
  const { data } = useBootstrapSection('options');
  return data ? ((data as any)[name] as T) : undefined;
}

export function useCounters() {
  const { data } = useBootstrapSection('counters');
  return {
    notificationsUnread: Number((data as any)?.notifications_unread ?? 0),
    pendingActions: Number((data as any)?.pending_actions ?? 0),
  };
}

/** Lets a screen update a bootstrap counter locally after a write instead of refetching. */
export function adjustUnreadNotifications(delta: number | 'zero') {
  patchBootstrapSection('counters', (current: any) => {
    if (!current || isSectionError(current)) return current;
    const next = delta === 'zero' ? 0 : Math.max(0, Number(current.notifications_unread || 0) + delta);
    return { ...current, notifications_unread: next };
  });
}
