import { AppState, AppStateStatus } from 'react-native';
import { CONFIG } from '../constants/config';
import { SecureStorage } from '../utils/secureStorage';
import apiCache from '../api/cache';
import { refreshSessionToken } from '../api/client';

/**
 * Authenticated Server-Sent Events (SSE) client for React Native.
 * Uses XMLHttpRequest incremental streaming with Authorization header
 * (never passes JWTs in query strings) and AppState foreground/background lifecycle.
 */

const EVENT_TO_TAGS: Record<string, string[]> = {
  'pricing:updated': ['pricing', 'quote', 'bootstrap'],
  'bootstrap:changed': ['bootstrap'],
  'campaign:created': ['campaigns', 'dashboard', 'analytics'],
  'campaign:updated': ['campaigns', 'dashboard', 'analytics'],
  'workorder:updated': ['campaigns', 'orders', 'dashboard'],
  'production:updated': ['production', 'dashboard', 'campaigns'],
  'qr:scanned': ['campaigns', 'scans', 'analytics', 'dashboard'],
  'wallet:updated': ['wallet', 'dashboard', 'auth'],
  'settlement:updated': ['settlements', 'payments', 'dashboard'],
};

type RealtimeListener = (eventName: string, payload: Record<string, any>) => void;

interface Subscription {
  tags: Set<string>;
  listener: RealtimeListener;
}

const subscriptions = new Set<Subscription>();
const recentEvents = new Map<string, number>();

let activeXhr: XMLHttpRequest | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let appStateSubscription: { remove: () => void } | null = null;
let isStarted = false;
let hasConnectedOnce = false;
let needsReconnectSync = false;
let backoffMs = 1500;
let streamOpenedAt = 0;
let lastResyncAt = 0;

// A stream that closes within this long was not really connected (a proxy cut it, or the server refused it).
const STABLE_STREAM_MS = 15000;
// A reconnect may force a full data resync at most this often, so a flapping stream cannot reload the app in a loop.
const MIN_RESYNC_INTERVAL_MS = 30000;
let processedLength = 0;
let sseBuffer = '';

export function subscribeRealtime(tags: string[], listener: RealtimeListener): () => void {
  const sub: Subscription = { tags: new Set(tags), listener };
  subscriptions.add(sub);
  return () => {
    subscriptions.delete(sub);
  };
}

function notifySubscribers(eventName: string, tags: string[], payload: Record<string, any>) {
  const tagSet = new Set(tags);
  subscriptions.forEach((sub) => {
    const matches =
      sub.tags.has('*') ||
      tags.includes('*') ||
      Array.from(sub.tags).some((t) => tagSet.has(t));
    if (matches) {
      try {
        sub.listener(eventName, payload);
      } catch {}
    }
  });
}

function handleRealtimePayload(eventName: string, rawData: string) {
  let payload: Record<string, any> = {};
  try {
    payload = JSON.parse(rawData);
  } catch {
    payload = {};
  }

  const eventId = payload.event_id ?? payload.seq;
  const resourceId = payload.campaign_id ?? payload.settlement_id ?? payload.id ?? '';
  const dedupeKey =
    eventId !== undefined && eventId !== null
      ? `${eventName}:eid:${String(eventId)}`
      : `${eventName}:${String(resourceId)}:${rawData}`;

  const now = Date.now();
  const prevTs = recentEvents.get(dedupeKey) || 0;
  if (now - prevTs < 100) return;
  recentEvents.set(dedupeKey, now);
  if (recentEvents.size > 100) {
    for (const [k, ts] of recentEvents.entries()) {
      if (now - ts > 5000) recentEvents.delete(k);
    }
  }

  const tags = EVENT_TO_TAGS[eventName] || ['*'];
  apiCache.invalidateTags(tags);

  // Pricing and other server-owned config arrive through the bootstrap, which the BootstrapProvider
  // revalidates on `bootstrap:changed` / `pricing:updated`; nothing is fetched separately here.
  if (eventName === 'clock:updated') {
    const { applyClockPayload } = require('./clockService');
    applyClockPayload(payload);
  }

  notifySubscribers(eventName, tags, payload);
}

function parseSseChunk(chunk: string) {
  if (!chunk) return;
  sseBuffer += chunk;
  const blocks = sseBuffer.split('\n\n');
  sseBuffer = blocks.pop() || '';

  for (const block of blocks) {
    if (!block.trim() || block.startsWith(':')) continue;
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length > 0 && eventName !== 'connected') {
      handleRealtimePayload(eventName, dataLines.join('\n'));
    }
  }
}

function scheduleReconnect() {
  if (!isStarted) return;
  needsReconnectSync = true;
  if (streamOpenedAt && Date.now() - streamOpenedAt >= STABLE_STREAM_MS) backoffMs = 1500;
  streamOpenedAt = 0;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  const jitter = Math.floor(Math.random() * 600);
  const delay = backoffMs + jitter;
  backoffMs = Math.min(backoffMs * 2, 30000);
  reconnectTimer = setTimeout(() => {
    connectStream();
  }, delay);
}

function closeActiveStream() {
  if (activeXhr) {
    try {
      activeXhr.abort();
    } catch {}
    activeXhr = null;
  }
  processedLength = 0;
  sseBuffer = '';
}

function connectStream() {
  if (!isStarted || !CONFIG.API_BASE_URL) return;
  const token = SecureStorage.getCachedToken();
  if (!token) return;

  closeActiveStream();

  const xhr = new XMLHttpRequest();
  activeXhr = xhr;
  const url = `${CONFIG.API_BASE_URL.replace(/\/+$/, '')}/events`;

  xhr.open('GET', url, true);
  xhr.setRequestHeader('Authorization', `Bearer ${token}`);
  xhr.setRequestHeader('Accept', 'text/event-stream');
  xhr.setRequestHeader('Cache-Control', 'no-cache');

  xhr.onreadystatechange = () => {
    if (activeXhr !== xhr) return;
    if (xhr.readyState === XMLHttpRequest.HEADERS_RECEIVED) {
      if (xhr.status === 401) {
        closeActiveStream();
        refreshSessionToken()
          .then((newToken) => {
            if (newToken && isStarted) {
              backoffMs = 1500;
              scheduleReconnect();
            } else {
              stopRealtimeSync();
            }
          })
          .catch(() => {
            stopRealtimeSync();
          });
        return;
      }
      if (xhr.status === 403) {
        stopRealtimeSync();
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        // The backoff is only reset once the stream has proven stable (see closeStream), not on connect.
        streamOpenedAt = Date.now();
        if (hasConnectedOnce && needsReconnectSync) {
          needsReconnectSync = false;
          if (Date.now() - lastResyncAt >= MIN_RESYNC_INTERVAL_MS) {
            lastResyncAt = Date.now();
            apiCache.invalidateTags(['*']);
            notifySubscribers('reconnected', ['*'], {});
          }
        }
        hasConnectedOnce = true;
      }
    }
  };

  xhr.onprogress = () => {
    if (activeXhr !== xhr) return;
    const text = xhr.responseText || '';
    if (text.length > processedLength) {
      const delta = text.slice(processedLength);
      processedLength = text.length;
      parseSseChunk(delta);
    }
  };

  xhr.onerror = () => {
    if (activeXhr !== xhr) return;
    closeActiveStream();
    scheduleReconnect();
  };

  xhr.onloadend = () => {
    if (activeXhr !== xhr) return;
    const status = xhr.status;
    closeActiveStream();
    if (status === 401 || status === 403) {
      return;
    }
    scheduleReconnect();
  };

  try {
    xhr.send();
  } catch {
    closeActiveStream();
    scheduleReconnect();
  }
}

function handleAppStateChange(nextState: AppStateStatus) {
  if (!isStarted) return;
  if (nextState === 'active') {
    needsReconnectSync = true;
    backoffMs = 1500;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    apiCache.invalidateTags(['*']);
    notifySubscribers('app:foreground', ['*'], {});
    connectStream();
  } else if (nextState === 'background' || nextState === 'inactive') {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    closeActiveStream();
  }
}

export function startRealtimeSync(): void {
  if (isStarted) return;
  if (!SecureStorage.getCachedToken()) return;
  isStarted = true;
  appStateSubscription = AppState.addEventListener('change', handleAppStateChange);
  connectStream();
}

export function stopRealtimeSync(): void {
  isStarted = false;
  hasConnectedOnce = false;
  needsReconnectSync = false;
  if (appStateSubscription) {
    appStateSubscription.remove();
    appStateSubscription = null;
  }
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  closeActiveStream();
  recentEvents.clear();
}
