import { AppState, AppStateStatus } from 'react-native';
import { CONFIG } from '../constants/config';
import apiCache from '../api/cache';
import { SecureStorage } from '../utils/secureStorage';
import { refreshRuntimeConfig } from './appConfig';
import { applyClockPayload } from './clockService';

export type RealtimeEventHandler = (eventName: string, payload: Record<string, any>) => void;

const EVENT_CACHE_PREFIXES: Record<string, string[]> = {
  'pricing:updated': ['runtime_config'],
  'campaign:created': ['manufacturer_', 'plant_', 'distributor_'],
  'campaign:updated': ['manufacturer_', 'plant_', 'distributor_'],
  'workorder:updated': ['manufacturer_', 'plant_', 'distributor_'],
  'production:updated': ['manufacturer_', 'plant_'],
  'qr:scanned': ['manufacturer_', 'plant_', 'distributor_'],
  'settlement:updated': ['manufacturer_', 'plant_', 'distributor_'],
  'notification:created': ['notifications_'],
};

let activeXhr: XMLHttpRequest | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let appStateSub: { remove: () => void } | null = null;
let isStarted = false;
let backoffMs = 1500;
let processedLength = 0;
let buffer = '';
const recentEvents = new Map<string, number>();
const listeners = new Set<RealtimeEventHandler>();

export function parseSseChunk(
  chunk: string,
  carryBuffer: string
): { events: Array<{ event: string; data: string }>; remainder: string } {
  const combined = carryBuffer + chunk;
  const blocks = combined.split(/\r?\n\r?\n/);
  const remainder = blocks.pop() ?? '';
  const events: Array<{ event: string; data: string }> = [];

  for (const block of blocks) {
    if (!block.trim() || block.startsWith(':')) continue;
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length > 0) {
      events.push({ event: eventName, data: dataLines.join('\n') });
    }
  }
  return { events, remainder };
}

function handleEvent(eventName: string, rawData: string) {
  let payload: Record<string, any> = {};
  try {
    payload = JSON.parse(rawData);
  } catch {
    payload = { raw: rawData };
  }

  const eventId = payload.event_id ?? payload.seq;
  const dedupeKey =
    eventId !== undefined && eventId !== null
      ? `${eventName}:eid:${String(eventId)}`
      : `${eventName}:${rawData}`;

  const now = Date.now();
  const prev = recentEvents.get(dedupeKey) || 0;
  if (now - prev < 150) return;
  recentEvents.set(dedupeKey, now);
  if (recentEvents.size > 100) {
    for (const [k, ts] of recentEvents.entries()) {
      if (now - ts > 5000) recentEvents.delete(k);
    }
  }

  const prefixes = EVENT_CACHE_PREFIXES[eventName];
  if (prefixes) {
    for (const prefix of prefixes) {
      apiCache.invalidate(prefix);
    }
  }

  if (eventName === 'pricing:updated') {
    refreshRuntimeConfig(true).catch(() => {});
  } else if (eventName === 'clock:updated') {
    applyClockPayload(payload);
  }

  for (const listener of listeners) {
    try {
      listener(eventName, payload);
    } catch {}
  }
}

function scheduleReconnect() {
  if (!isStarted || reconnectTimer) return;
  const delay = backoffMs;
  backoffMs = Math.min(backoffMs * 2, 30000);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectSse();
  }, delay);
}

function abortActiveStream() {
  if (activeXhr) {
    try {
      activeXhr.abort();
    } catch {}
    activeXhr = null;
  }
  processedLength = 0;
  buffer = '';
}

function connectSse() {
  if (!isStarted) return;
  const token = SecureStorage.getCachedToken();
  if (!token) return;

  abortActiveStream();

  const xhr = new XMLHttpRequest();
  activeXhr = xhr;
  const url = `${CONFIG.API_BASE_URL.replace(/\/+$/, '')}/realtime/events`;

  xhr.open('GET', url, true);
  xhr.setRequestHeader('Authorization', `Bearer ${token}`);
  xhr.setRequestHeader('Accept', 'text/event-stream');
  xhr.setRequestHeader('Cache-Control', 'no-cache');

  xhr.onprogress = () => {
    if (activeXhr !== xhr) return;
    const text = xhr.responseText || '';
    if (text.length <= processedLength) return;
    const delta = text.slice(processedLength);
    processedLength = text.length;

    const { events, remainder } = parseSseChunk(delta, buffer);
    buffer = remainder;
    for (const ev of events) {
      if (ev.event === 'connected') {
        backoffMs = 1500;
      }
      handleEvent(ev.event, ev.data);
    }
  };

  xhr.onreadystatechange = () => {
    if (activeXhr !== xhr) return;
    if (xhr.readyState === 2 && xhr.status >= 200 && xhr.status < 300) {
      backoffMs = 1500;
    }
    if (xhr.readyState === 4) {
      activeXhr = null;
      if (isStarted) {
        scheduleReconnect();
      }
    }
  };

  xhr.onerror = () => {
    if (activeXhr !== xhr) return;
    activeXhr = null;
    if (isStarted) {
      scheduleReconnect();
    }
  };

  try {
    xhr.send();
  } catch {
    activeXhr = null;
    scheduleReconnect();
  }
}

export function startRealtimeSync(): void {
  if (isStarted) return;
  isStarted = true;
  backoffMs = 1500;

  if (!appStateSub) {
    appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active' && isStarted) {
        if (!activeXhr) {
          connectSse();
        }
        handleEvent('app:foreground', JSON.stringify({ timestamp: Date.now() }));
      }
    });
  }

  connectSse();
}

export function stopRealtimeSync(): void {
  isStarted = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (appStateSub) {
    appStateSub.remove();
    appStateSub = null;
  }
  abortActiveStream();
  recentEvents.clear();
}

export function subscribeRealtimeEvents(handler: RealtimeEventHandler): () => void {
  listeners.add(handler);
  return () => {
    listeners.delete(handler);
  };
}
