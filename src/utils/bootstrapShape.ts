import type { BootstrapPayload } from '../types/bootstrap';

/**
 * What may be written to disk. `dashboard` is business data and is never persisted. `session` holds the
 * user's personal details, so it is split off (it goes to the keychain, the rest to AsyncStorage).
 * Anything that looks like a token or secret is dropped at any depth, whatever section it sits in.
 */
const SECRET_KEY = /token|secret|password|passcode|otp|authorization|api[_-]?key|pin[_-]?hash|private/i;

export function scrubSecrets<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => scrubSecrets(v)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY.test(k)) continue;
      out[k] = scrubSecrets(v);
    }
    return out as T;
  }
  return value;
}

export function splitForPersistence(data: BootstrapPayload): { session: unknown; shared: BootstrapPayload } {
  const { dashboard: _dashboard, session, ...shared } = data;
  return { session: scrubSecrets(session), shared: scrubSecrets(shared) as BootstrapPayload };
}

export function joinPersisted(session: unknown, shared: BootstrapPayload): BootstrapPayload {
  return { ...shared, session: session as BootstrapPayload['session'] };
}

/**
 * One piece of the bootstrap `dashboard` as an API-shaped response (`{ data }`), so a screen reads it
 * exactly like the matching GET. The backend stores each extra as the whole response body
 * (`today_scans` is `{ scans: [...] }`, `profile` is `{ profile: {...} }`) and spreads the base read in,
 * so `requests` arrives as a bare array. Null when absent or when that section failed.
 */
export function dashboardPieceAsResponse(dashboard: unknown, key: string): { data: any } | null {
  if (!dashboard || typeof dashboard !== 'object' || Array.isArray(dashboard)) return null;
  const root = dashboard as Record<string, any>;
  if (typeof root.error === 'string') return null;
  const value = root[key];
  if (value === undefined || value === null) return null;
  if (typeof value === 'object' && !Array.isArray(value) && typeof value.error === 'string') return null;
  return { data: Array.isArray(value) ? { [key]: value } : value };
}
