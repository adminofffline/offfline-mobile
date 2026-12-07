import api from '../api/client';

export interface BackendClockStatus {
  isSimulated: boolean;
  frozen: boolean;
  offsetMs: number;
  currentTimeMs: number;
  settlementTime: string | null;
  syncedAt: number | null;
}

const IST_OFFSET_MS = 330 * 60 * 1000;

let clockState: BackendClockStatus = {
  isSimulated: false,
  frozen: false,
  offsetMs: 0,
  currentTimeMs: Date.now(),
  settlementTime: null,
  syncedAt: null,
};

let syncTimestampLocalMs = Date.now();
const listeners = new Set<(state: BackendClockStatus) => void>();

function emitClock() {
  for (const listener of listeners) {
    try {
      listener(clockState);
    } catch {}
  }
}

export function applyClockPayload(payload: Record<string, any> | null | undefined): void {
  if (!payload || typeof payload !== 'object') return;
  const nowLocal = Date.now();

  let serverMs: number | null = null;
  if (typeof payload.currentTimeMs === 'number' && Number.isFinite(payload.currentTimeMs)) {
    serverMs = payload.currentTimeMs;
  } else if (typeof payload.currentTime === 'string' || typeof payload.timestamp === 'string') {
    const parsed = Date.parse(payload.currentTime || payload.timestamp);
    if (Number.isFinite(parsed)) serverMs = parsed;
  }

  const offsetMs =
    typeof payload.offsetMs === 'number' && Number.isFinite(payload.offsetMs)
      ? payload.offsetMs
      : serverMs !== null
        ? serverMs - nowLocal
        : clockState.offsetMs;

  syncTimestampLocalMs = nowLocal;
  clockState = {
    isSimulated: Boolean(payload.isSimulated),
    frozen: Boolean(payload.frozen),
    offsetMs,
    currentTimeMs: serverMs ?? nowLocal + offsetMs,
    settlementTime:
      typeof payload.settlementTime === 'string'
        ? payload.settlementTime
        : clockState.settlementTime,
    syncedAt: nowLocal,
  };
  emitClock();
}

export async function syncAuthoritativeClock(): Promise<BackendClockStatus> {
  try {
    // Try test clock endpoint when simulation mode is enabled on dev/staging backend.
    const res = await api.get('/test/clock', { timeout: 5000 });
    if (res?.data) {
      applyClockPayload(res.data);
      return clockState;
    }
  } catch (err: any) {
    // 403 SIMULATION_FORBIDDEN is expected in production: fall back to /public/health server timestamp.
    if (err?.response?.status !== 403 && err?.response?.status !== 401) {
      // Still try /public/health below
    }
  }

  try {
    const healthRes = await api.get('/public/health', { timeout: 5000 });
    if (healthRes?.data?.timestamp) {
      applyClockPayload({ timestamp: healthRes.data.timestamp, isSimulated: false, frozen: false });
    }
  } catch {
    // Keep last known offset on transient failure
  }
  return clockState;
}

export function nowMs(): number {
  if (clockState.frozen) {
    return clockState.currentTimeMs;
  }
  if (clockState.syncedAt !== null) {
    return Date.now() + clockState.offsetMs;
  }
  return Date.now();
}

export function getAuthoritativeDate(): Date {
  return new Date(nowMs());
}

export function getAuthoritativeISTDayKey(dateInput?: Date | number): string {
  const ms =
    dateInput instanceof Date
      ? dateInput.getTime()
      : typeof dateInput === 'number'
        ? dateInput
        : nowMs();
  const istDate = new Date(ms + IST_OFFSET_MS);
  const y = istDate.getUTCFullYear();
  const m = String(istDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(istDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getClockStatus(): BackendClockStatus {
  return clockState;
}

export function resetClockClient(): void {
  syncTimestampLocalMs = Date.now();
  clockState = {
    isSimulated: false,
    frozen: false,
    offsetMs: 0,
    currentTimeMs: syncTimestampLocalMs,
    settlementTime: null,
    syncedAt: null,
  };
  emitClock();
}

export function subscribeClock(listener: (state: BackendClockStatus) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
