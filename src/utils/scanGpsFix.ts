/**
 * Scan GPS fix rules (pure — no React Native imports, so it can be unit-tested with Node).
 */

export interface ScanFix {
  latitude: number;
  longitude: number;
  /** Metres, as reported by the device. */
  accuracy: number;
  /** Epoch ms when the device produced the fix. */
  timestamp: number;
}

export const SCAN_FIX_MAX_AGE_MS = 60000;
export const SCAN_FIX_MAX_ACCURACY_M = 200;

let runtimeMaxAgeMs = SCAN_FIX_MAX_AGE_MS;
let runtimeMaxAccuracyM = SCAN_FIX_MAX_ACCURACY_M;

export function setScanGpsLimits(limits: { maxAgeMs?: number; maxAccuracyM?: number }) {
  if (typeof limits.maxAgeMs === 'number' && limits.maxAgeMs > 0) {
    runtimeMaxAgeMs = limits.maxAgeMs;
  }
  if (typeof limits.maxAccuracyM === 'number' && limits.maxAccuracyM > 0) {
    runtimeMaxAccuracyM = limits.maxAccuracyM;
  }
}

export const getScanFixMaxAgeMs = () => runtimeMaxAgeMs;
export const getScanFixMaxAccuracyM = () => runtimeMaxAccuracyM;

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
      fix.accuracy <= runtimeMaxAccuracyM &&
      Number.isFinite(fix.timestamp) &&
      now - fix.timestamp <= runtimeMaxAgeMs
  );
}
