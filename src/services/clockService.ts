import api from '../api/client';
import apiCache from '../api/cache';
import { applyRuntimeConfig, CONFIG } from '../constants/config';

export interface BackendClockState {
  offsetMs: number;
  settlementTime: string | null;
  settlementHour: number | null;
  settlementMinute: number | null;
  settlementAutoEnabled: boolean;
}

let clockState: BackendClockState | null = null;

function parseClockPayload(data: any): BackendClockState {
  const serverIso = data?.currentTimeISO || data?.timestamp;
  const serverMs = serverIso ? new Date(serverIso).getTime() : NaN;
  const offsetMs = Number.isFinite(serverMs) ? serverMs - Date.now() : Number(data?.offsetMs || 0);

  let settlementHour = typeof data?.settlementHour === 'number' ? data.settlementHour : CONFIG.SETTLEMENT_HOUR;
  let settlementMinute = typeof data?.settlementMinute === 'number' ? data.settlementMinute : CONFIG.SETTLEMENT_MINUTE;
  const settlementTime = typeof data?.settlementTime === 'string' ? data.settlementTime : CONFIG.SETTLEMENT_TIME;

  if ((settlementHour === null || settlementMinute === null) && settlementTime && /^\d{1,2}:\d{2}$/.test(settlementTime)) {
    const [h, m] = settlementTime.split(':').map(Number);
    if (Number.isFinite(h) && Number.isFinite(m)) {
      settlementHour = h;
      settlementMinute = m;
    }
  }

  return {
    offsetMs: Number.isFinite(offsetMs) ? offsetMs : 0,
    settlementTime: settlementTime ?? null,
    settlementHour: settlementHour ?? null,
    settlementMinute: settlementMinute ?? null,
    settlementAutoEnabled: Boolean(data?.settlementAutoEnabled ?? CONFIG.SETTLEMENT_AUTO_ENABLED ?? true),
  };
}

const isSimulationClockEnabled = (): boolean =>
  typeof __DEV__ !== 'undefined' &&
  Boolean(__DEV__) &&
  String(process.env.EXPO_PUBLIC_ENABLE_SIMULATION_CLOCK || '').toLowerCase() === 'true';

export function applyClockPayload(data: any): BackendClockState | null {
  if (!data || typeof data !== 'object') return clockState;
  applyRuntimeConfig(data);
  clockState = parseClockPayload(data);
  return clockState;
}

/** Fetches the authoritative backend clock and settlement schedule using the production-safe endpoint. */
export async function fetchBackendClock(forceRefresh = false): Promise<BackendClockState | null> {
  const endpoint = isSimulationClockEnabled() ? '/test/clock' : '/public/health';
  try {
    const res = await apiCache.fetchWithCache(
      'backend_clock',
      () => api.get(endpoint),
      { ttlMs: 30000, forceRefresh, tags: ['settlements', 'clock'] }
    );
    if (res?.data) {
      return applyClockPayload(res.data);
    }
    return clockState;
  } catch {
    return clockState;
  }
}

/** Authoritative server-synced Date (falls back to device clock only if clock endpoint has not responded yet). */
export function getServerNow(): Date {
  const offset = clockState?.offsetMs ?? 0;
  return new Date(Date.now() + offset);
}

export function getCachedClockState(): BackendClockState | null {
  return clockState;
}

export function resetClockCache(): void {
  clockState = null;
}
