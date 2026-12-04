/**
 * Scan GPS fix rules (pure — no React Native imports, so it can be unit-tested with Node).
 *
 * While a scanner is open, LocationContext keeps a live high-frequency GPS watch and caches the
 * latest real fix. A scan uses that cached fix instantly when it is still trustworthy; otherwise
 * a fresh GPS lock is taken. A fix is never invented and never reused once it is stale.
 */

export interface ScanFix {
  latitude: number;
  longitude: number;
  /** Metres, as reported by the device. */
  accuracy: number;
  /** Epoch ms when the device produced the fix. */
  timestamp: number;
}

/** A cached fix older than this no longer proves where the device is; a fresh lock is taken. */
export const SCAN_FIX_MAX_AGE_MS = 60000;
/** Same limit the server enforces (GPS_INSUFFICIENT_ACCURACY). */
export const SCAN_FIX_MAX_ACCURACY_M = 200;

/** True for a real device fix usable for a scan right now. */
export function isUsableScanFix(fix: ScanFix | null | undefined, now: number = Date.now()): fix is ScanFix {
  return Boolean(
    fix &&
      Number.isFinite(fix.latitude) &&
      Number.isFinite(fix.longitude) &&
      Math.abs(fix.latitude) <= 90 &&
      Math.abs(fix.longitude) <= 180 &&
      !(fix.latitude === 0 && fix.longitude === 0) &&
      Number.isFinite(fix.accuracy) &&
      fix.accuracy > 0 &&
      fix.accuracy <= SCAN_FIX_MAX_ACCURACY_M &&
      Number.isFinite(fix.timestamp) &&
      now - fix.timestamp <= SCAN_FIX_MAX_AGE_MS
  );
}
