/**
 * Camera frame de-duplication for the QR scanner (pure — unit-testable with Node).
 *
 * VisionCamera reports the same QR on many consecutive frames. The gate drops a frame when:
 *   1. a scan request for that code is still running (in flight), or
 *   2. that code triggered a scan less than `cooldownMs` ago (default 2.5 s).
 * A code is identified by both its clean id and its canonical URL, so the same sticker read in
 * either form shares one cooldown. Manual entry does not go through the gate.
 */

import { CONFIG } from '../constants/config';

export const getFrameCooldownMs = () => CONFIG.FRAME_COOLDOWN_MS;
export const getMaxConcurrentScans = () => CONFIG.MAX_CONCURRENT_SCANS;
export const FRAME_COOLDOWN_MS = CONFIG.FRAME_COOLDOWN_MS;
export const MAX_CONCURRENT_SCANS = CONFIG.MAX_CONCURRENT_SCANS;

export interface ScanFrameGate {
  /** True when a camera frame for this code may start a scan now. */
  canProcess(keys: string[], now?: number): boolean;
  /** Record that a scan for this code started (begins cooldown + in-flight lock). */
  begin(keys: string[], now?: number): void;
  /** Record that the scan request for this code finished (releases the in-flight lock only). */
  end(keys: string[]): void;
  /** True while any scan request is running. */
  hasInFlight(): boolean;
  /** Number of scan requests running (one per can, whatever number of keys it has). */
  activeCount(): number;
  reset(): void;
}

export function createScanFrameGate(cooldownMs?: number): ScanFrameGate {
  const lastTriggered = new Map<string, number>();
  const inFlight = new Set<string>();
  let active = 0;
  const clean = (keys: string[]) => keys.filter((k) => typeof k === 'string' && k.length > 0);
  const getCooldown = () => cooldownMs ?? CONFIG.FRAME_COOLDOWN_MS;

  return {
    canProcess(keys, now = Date.now()) {
      const ks = clean(keys);
      if (ks.some((k) => inFlight.has(k))) return false;
      const last = Math.max(0, ...ks.map((k) => lastTriggered.get(k) || 0));
      return now - last >= getCooldown();
    },
    begin(keys, now = Date.now()) {
      const currentCooldown = getCooldown();
      for (const k of clean(keys)) {
        lastTriggered.set(k, now);
        inFlight.add(k);
      }
      active += 1;
      if (lastTriggered.size > 200) {
        lastTriggered.forEach((t, k) => {
          if (now - t > Math.max(15000, currentCooldown)) lastTriggered.delete(k);
        });
      }
    },
    end(keys) {
      const ks = clean(keys);
      if (ks.some((k) => inFlight.has(k))) active = Math.max(0, active - 1);
      for (const k of ks) inFlight.delete(k);
    },
    hasInFlight() {
      return inFlight.size > 0;
    },
    activeCount() {
      return active;
    },
    reset() {
      lastTriggered.clear();
      inFlight.clear();
      active = 0;
    },
  };
}
