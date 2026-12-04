/**
 * Camera frame de-duplication for the QR scanner (pure — unit-testable with Node).
 *
 * VisionCamera reports the same QR on many consecutive frames. The gate drops a frame when:
 *   1. a scan request for that code is still running (in flight), or
 *   2. that code triggered a scan less than `cooldownMs` ago (default 2.5 s).
 * A code is identified by both its clean id and its canonical URL, so the same sticker read in
 * either form shares one cooldown. Manual entry does not go through the gate.
 */

export const FRAME_COOLDOWN_MS = 2500;

export interface ScanFrameGate {
  /** True when a camera frame for this code may start a scan now. */
  canProcess(keys: string[], now?: number): boolean;
  /** Record that a scan for this code started (begins cooldown + in-flight lock). */
  begin(keys: string[], now?: number): void;
  /** Record that the scan request for this code finished (releases the in-flight lock only). */
  end(keys: string[]): void;
  /** True while any scan request is running. */
  hasInFlight(): boolean;
  reset(): void;
}

export function createScanFrameGate(cooldownMs: number = FRAME_COOLDOWN_MS): ScanFrameGate {
  const lastTriggered = new Map<string, number>();
  const inFlight = new Set<string>();
  const clean = (keys: string[]) => keys.filter((k) => typeof k === 'string' && k.length > 0);

  return {
    canProcess(keys, now = Date.now()) {
      const ks = clean(keys);
      if (ks.some((k) => inFlight.has(k))) return false;
      const last = Math.max(0, ...ks.map((k) => lastTriggered.get(k) || 0));
      return now - last >= cooldownMs;
    },
    begin(keys, now = Date.now()) {
      for (const k of clean(keys)) {
        lastTriggered.set(k, now);
        inFlight.add(k);
      }
      if (lastTriggered.size > 200) {
        lastTriggered.forEach((t, k) => {
          if (now - t > Math.max(15000, cooldownMs)) lastTriggered.delete(k);
        });
      }
    },
    end(keys) {
      for (const k of clean(keys)) inFlight.delete(k);
    },
    hasInFlight() {
      return inFlight.size > 0;
    },
    reset() {
      lastTriggered.clear();
      inFlight.clear();
    },
  };
}
