import { fetchBootstrap } from '../api/bootstrap';
import { applyRuntimeConfig } from '../constants/config';
import { isSectionError } from '../types/bootstrap';
import { clearBootstrapCache, loadBootstrapCache, saveBootstrapCache } from '../utils/bootstrapCache';
import { dashboardPieceAsResponse } from '../utils/bootstrapShape';
import type { BootstrapPayload, BootstrapSectionName } from '../types/bootstrap';

/**
 * One bootstrap store for the whole app (read once, reuse everywhere).
 *
 * The role setup (permissions, route_access, navigation, labels, options, session) is persisted by
 * utils/bootstrapCache, keyed by user id and version, so a cold start renders from it and then
 * revalidates with If-None-Match. `dashboard` (business data) and any token/secret are never persisted.
 * `source` is 'cache' until the network has confirmed or replaced the cached copy.
 */
export type BootstrapStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface BootstrapState {
  status: BootstrapStatus;
  data: BootstrapPayload | null;
  etag: string | null;
  error: string | null;
  source: 'network' | 'cache' | null;
}

const EMPTY: BootstrapState = { status: 'idle', data: null, etag: null, error: null, source: null };

let state: BootstrapState = EMPTY;
let generation = 0;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function setState(next: BootstrapState) {
  state = next;
  listeners.forEach((l) => {
    try {
      l();
    } catch {}
  });
}

export function subscribeBootstrap(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getBootstrapState(): BootstrapState {
  return state;
}

/** Pushes server-owned config (pricing, flags) into the runtime config the services already read. */
function applyServerConfig(data: BootstrapPayload) {
  if (data.pricing && !isSectionError(data.pricing)) applyRuntimeConfig(data.pricing);
  if (data.feature_flags && !isSectionError(data.feature_flags)) applyRuntimeConfig({ feature_flags: data.feature_flags });
}

/** Loads (or conditionally revalidates) the bootstrap. Concurrent calls share one request. */
export function loadBootstrap(options?: { force?: boolean }): Promise<void> {
  if (inFlight) return inFlight;
  if (state.status === 'ready' && !options?.force) return Promise.resolve();
  const startGen = generation;
  const hadData = Boolean(state.data);
  if (!hadData) setState({ ...state, status: 'loading', error: null });

  inFlight = (async () => {
    try {
      const result = await fetchBootstrap({ etag: hadData ? state.etag : null });
      if (startGen !== generation) return; // logged out / switched account meanwhile
      if (result.notModified) {
        setState({ ...state, status: 'ready', error: null, source: 'network' });
        return;
      }
      if (result.data) {
        applyServerConfig(result.data);
        setState({ status: 'ready', data: result.data, etag: result.etag, error: null, source: 'network' });
        saveBootstrapCache(result.data, result.etag);
      }
    } catch (err: any) {
      if (startGen !== generation) return;
      const message = err?.normalizedError?.message || err?.response?.data?.message || err?.message || 'Could not load your workspace.';
      // Keep any data we already have; only report an error state when there is nothing to show.
      setState(hadData ? { ...state, status: 'ready', error: message } : { status: 'error', data: null, etag: null, error: message, source: null });
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/**
 * Session restore: one /bootstrap request yields the signed-in user (`session`) together with the
 * first-screen data, so `/me` is not needed. Returns the user, or null when the server sent no
 * session (the caller then falls back to `/me`). Request errors are rethrown unchanged.
 */
export async function adoptBootstrapSession(): Promise<Record<string, any> | null> {
  const startGen = generation;
  const result = await fetchBootstrap();
  if (startGen !== generation || !result.data) return null;
  const session = result.data.session;
  if (!session || isSectionError(session)) return null;
  applyServerConfig(result.data);
  setState({ status: 'ready', data: result.data, etag: result.etag, error: null, source: 'network' });
  saveBootstrapCache(result.data, result.etag);
  return session as Record<string, any>;
}

/**
 * Cold start: restores the persisted bootstrap into memory so the first render needs no network.
 * Returns the cached session user, or null when nothing usable is cached. The caller then revalidates
 * (loadBootstrap sends the cached ETag as If-None-Match).
 */
export async function hydrateBootstrapFromCache(): Promise<Record<string, any> | null> {
  const startGen = generation;
  const cached = await loadBootstrapCache();
  if (!cached || startGen !== generation) return null;
  const session = cached.data.session;
  if (!session || isSectionError(session)) return null;
  applyServerConfig(cached.data);
  setState({ status: 'ready', data: cached.data, etag: cached.etag, error: null, source: 'cache' });
  return session as Record<string, any>;
}

/** Re-fetches a single section and merges it, so one failed section can be retried in isolation. */
export async function reloadBootstrapSection(section: BootstrapSectionName): Promise<void> {
  const startGen = generation;
  try {
    const result = await fetchBootstrap({ include: [section] });
    if (startGen !== generation || !result.data) return;
    const merged: BootstrapPayload = { ...(state.data || {}), [section]: (result.data as any)[section] };
    applyServerConfig(merged);
    // The merged payload no longer matches the server's full-payload ETag.
    setState({ status: 'ready', data: merged, etag: null, error: null, source: 'network' });
  } catch (err: any) {
    if (startGen !== generation) return;
    const failed: BootstrapPayload = { ...(state.data || {}), [section]: { error: 'SECTION_UNAVAILABLE' } };
    setState({ ...state, data: failed });
  }
}

/** Applies a local change (e.g. a counter after a write) without refetching. */
export function patchBootstrapSection<K extends BootstrapSectionName>(section: K, patch: (current: BootstrapPayload[K]) => BootstrapPayload[K]) {
  if (!state.data) return;
  const next = { ...state.data, [section]: patch(state.data[section]) } as BootstrapPayload;
  setState({ ...state, data: next });
}

/** Drops the in-memory copy only (the persisted cache survives, so a restart can still render from it). */
export function clearBootstrap() {
  generation += 1;
  inFlight = null;
  setState(EMPTY);
}

/** Logout / account switch: drops memory and the persisted cache. */
export function purgeBootstrap(): Promise<void> {
  clearBootstrap();
  return clearBootstrapCache();
}

/**
 * First-screen data the backend already delivered in the bootstrap (`dashboard`). Screens use it for
 * their first render and only call the API again for refresh, filters, pagination or detail.
 * Returns undefined when the section is absent or failed, so the caller falls back to one on-demand fetch.
 */
export function getBootstrapDashboardKey<T = any>(key: string): T | undefined {
  const dashboard = state.data?.dashboard;
  if (!dashboard || isSectionError(dashboard)) return undefined;
  const value = (dashboard as Record<string, any>)[key];
  if (value === undefined || value === null || isSectionError(value)) return undefined;
  return value as T;
}

/** The same piece as an API-shaped response; null when the bootstrap did not carry it. */
export function getBootstrapDashboardResponse(key: string): { data: any } | null {
  return dashboardPieceAsResponse(state.data?.dashboard, key);
}
