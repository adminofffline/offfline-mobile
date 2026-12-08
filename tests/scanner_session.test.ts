/**
 * Scanner session regression tests (Plant + Distributor share DashboardQRScannerModal).
 *
 *  A. Live GPS cache: a scan uses the cached watch fix only while it is real, accurate and fresh.
 *  B. Frame de-duplication: 2.5 s per-code cooldown + in-flight lock → one API call per can.
 *  C. Close/unmount cleanup: frames and late results after exit never reach the UI / toasts.
 *  D. "Complete Scanning" confirmation with the live session count.
 *
 * Run: node --experimental-strip-types tests/scanner_session.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { isUsableScanFix, SCAN_FIX_MAX_AGE_MS, SCAN_FIX_MAX_ACCURACY_M } from '../src/utils/scanGpsFix.ts';
import { createScanFrameGate, FRAME_COOLDOWN_MS, MAX_CONCURRENT_SCANS } from '../src/utils/scanFrameGate.ts';

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');
const modal = read('src/components/DashboardQRScannerModal.tsx');
const ctx = read('src/context/LocationContext.tsx');
const screens = {
  plant: read('src/screens/water-plant/WaterPlantDashboardScreen.tsx'),
  distributor: read('src/screens/distributor/DistributorDashboardScreen.tsx'),
};
const handlerOf = (src: string) => {
  const start = src.indexOf('const handleRealQrScanned = useCallback(');
  assert.ok(start > 0, 'handleRealQrScanned not found');
  return src.slice(start, src.indexOf('\n  const handle', start + 50));
};
const processCodeBody = (() => {
  const start = modal.indexOf('const processCode = useCallback(');
  assert.ok(start > 0);
  return modal.slice(start, modal.indexOf('processCodeRef.current = processCode;', start));
})();

// ── A. Live GPS cache ─────────────────────────────────────────────────────────
const NOW = 1_800_000_000_000;
const fix = { latitude: 12.9007, longitude: 80.2279, accuracy: 15, timestamp: NOW - 1_000 };

test('A1. Fresh, accurate real fix is used instantly', () => {
  assert.equal(isUsableScanFix(fix, NOW), true);
  assert.equal(isUsableScanFix({ ...fix, accuracy: SCAN_FIX_MAX_ACCURACY_M }, NOW), true);
});

test('A2. Stale, coarse, invalid or missing fixes are never reused', () => {
  assert.equal(isUsableScanFix({ ...fix, timestamp: NOW - SCAN_FIX_MAX_AGE_MS - 1 }, NOW), false, 'stale');
  assert.equal(isUsableScanFix({ ...fix, accuracy: SCAN_FIX_MAX_ACCURACY_M + 1 }, NOW), false, 'coarse');
  assert.equal(isUsableScanFix({ ...fix, latitude: 0, longitude: 0 }, NOW), false, '(0,0)');
  assert.equal(isUsableScanFix({ ...fix, latitude: NaN }, NOW), false, 'NaN');
  assert.equal(isUsableScanFix({ ...fix, accuracy: 0 }, NOW), false, 'zero accuracy');
  assert.equal(isUsableScanFix({ ...fix, timestamp: NaN }, NOW), false, 'no timestamp');
  assert.equal(isUsableScanFix(null, NOW), false);
  assert.equal(isUsableScanFix(undefined, NOW), false);
});

test('A3. Scanner session switches the live watch to continuous high-frequency mode', () => {
  assert.match(ctx, /scanSessionActive\s*\?\s*\{ distanceFilter: 0, interval: 2000, fastestInterval: 1000, enableHighAccuracy: true/);
  assert.match(ctx, /\}, \[permissionStatus, scanSessionActive\]\);/, 'watch restarts when a scan session starts/ends');
  assert.match(ctx, /Geolocation\.clearWatch\(watchId\)/);
  assert.match(modal, /const stopScanSession = startScanSession \? startScanSession\(\) : undefined;/);
  assert.match(modal, /stopScanSession\?\.\(\);/, 'session ends on unmount');
});

test('A4. getScanFix: cached fix only when usable, otherwise a real lock, otherwise null', () => {
  const start = ctx.indexOf('const getScanFix = useCallback(');
  const body = ctx.slice(start, ctx.indexOf('}, []);', start));
  assert.match(body, /if \(isUsableScanFix\(cached\)\) return cached;/);
  assert.match(body, /pendingScanFixRef\.current = getCurrentPositionRef\s*\.current\(\)/);
  assert.match(body, /\.then\(\(fresh\) => \(isUsableScanFix\(fresh\) \? fresh : null\)\)/);
});

for (const [name, src] of Object.entries(screens)) {
  test(`A5. ${name}: scans use getScanFix (no unchecked snapshot, no per-can lock)`, () => {
    const h = handlerOf(src);
    assert.match(h, /const snapshotLoc = await getScanFix\(\);/);
    assert.ok(!/getLocationSnapshot\(\)/.test(h), 'unchecked snapshot (no age limit) must not be used');
    assert.ok(!/await getCurrentPosition\(\)/.test(h), 'no direct per-can GPS lock');
    // Real-GPS enforcement retained
    assert.match(h, /code: 'GPS_LOCATION_REQUIRED'/);
    assert.match(h, /snapshotLoc\.accuracy > 200/);
  });
}

// ── B. Frame de-duplication ───────────────────────────────────────────────────
test('B1. A burst of identical frames produces exactly one scan', () => {
  const gate = createScanFrameGate();
  let apiCalls = 0;
  const keys = ['CAN-123', 'https://offfline.in/q/CAN-123'];
  for (let t = 0; t < 1000; t += 33) {
    if (gate.canProcess(keys, NOW + t)) {
      gate.begin(keys, NOW + t);
      apiCalls++;
    }
  }
  assert.equal(apiCalls, 1);
});

test('B2. In-flight lock holds even past the cooldown; released on completion', () => {
  const gate = createScanFrameGate();
  const keys = ['CAN-9'];
  gate.begin(keys, NOW);
  assert.equal(gate.canProcess(keys, NOW + FRAME_COOLDOWN_MS + 5000), false, 'slow request still running');
  assert.equal(gate.hasInFlight(), true);
  gate.end(keys);
  assert.equal(gate.hasInFlight(), false);
  assert.equal(gate.canProcess(keys, NOW + FRAME_COOLDOWN_MS + 5000), true);
});

test(`B3. Cooldown is ${FRAME_COOLDOWN_MS} ms per code; other codes are not blocked`, () => {
  const gate = createScanFrameGate();
  gate.begin(['CAN-1'], NOW);
  gate.end(['CAN-1']);
  assert.equal(gate.canProcess(['CAN-1'], NOW + FRAME_COOLDOWN_MS - 1), false);
  assert.equal(gate.canProcess(['CAN-1'], NOW + FRAME_COOLDOWN_MS), true);
  assert.equal(gate.canProcess(['CAN-2'], NOW + 10), true, 'a different can scans immediately');
});

test('B4. Clean id and canonical URL share one cooldown', () => {
  const gate = createScanFrameGate();
  gate.begin(['CAN-5', 'https://offfline.in/q/CAN-5'], NOW);
  gate.end(['CAN-5', 'https://offfline.in/q/CAN-5']);
  assert.equal(gate.canProcess(['CAN-5', ''], NOW + 100), false);
  assert.equal(gate.canProcess(['x', 'https://offfline.in/q/CAN-5'], NOW + 100), false);
});

test('B5. Scanner: frame gate runs before the session-duplicate popup; lock check outside try', () => {
  const gateAt = processCodeBody.indexOf('if (!isManual && !frameGateRef.current.canProcess(frameKeys)) return;');
  const dupAt = processCodeBody.indexOf('showDuplicatePopup(cleanCode);');
  assert.ok(gateAt > 0 && dupAt > gateAt, 'repeat frames must be dropped before the duplicate check');
  const lockAt = processCodeBody.indexOf('if (!isManual && frameGateRef.current.activeCount() >= getMaxConcurrentScans()) return;');
  const tryAt = processCodeBody.indexOf('try {', lockAt);
  assert.ok(lockAt > 0 && tryAt > lockAt, 'a dropped frame must not run the finally that releases the lock');
  assert.match(processCodeBody, /finally \{\s*frameGateRef\.current\.end\(frameKeys\);/);
});

test('B6. Accepted can stays quiet while in view; an empty result is never counted as verified', () => {
  assert.match(processCodeBody, /suppressedCodesRef\.current\.set\(cleanCode, Date\.now\(\)\);\s*sessionVerifiedRef\.current\.add/);
  const elseAt = processCodeBody.indexOf('// No result means the scan was not processed');
  const elseBlock = processCodeBody.slice(elseAt, processCodeBody.indexOf('} catch', elseAt));
  assert.ok(elseAt > 0);
  assert.ok(!/verifiedCanIdsRef|sessionScannedCodesRef\.current\.add|triggerScanFeedback/.test(elseBlock));
});

// ── C. Close / unmount cleanup ────────────────────────────────────────────────
test('C1. Exiting deactivates the camera and ignores queued frames', () => {
  assert.match(modal, /isActive=\{cameraActive\}/);
  assert.ok(!/isActive=\{true\}/.test(modal));
  assert.match(modal, /onCodeScanned: \(codes, frame\) => \{\s*\/\/[^\n]*\n\s*if \(isClosingRef\.current \|\| !isMountedRef\.current\) return;/);
  assert.match(processCodeBody, /if \(isClosingRef\.current \|\| !isMountedRef\.current\) return;\s*\/\/ If modal dialog/);
});

test('C2. A result arriving after exit never updates the closed scanner', () => {
  assert.match(processCodeBody, /const res = await result;\s*\/\/[^\n]*\n\s*if \(isClosingRef\.current \|\| !isMountedRef\.current\) return;/);
  assert.match(processCodeBody, /\} catch \(err: any\) \{\s*if \(isClosingRef\.current \|\| !isMountedRef\.current\) return;/);
  assert.match(modal, /isMountedRef\.current = false;\s*isClosingRef\.current = true;\s*if \(hudTimerRef\.current\) clearTimeout/);
});

for (const [name, src] of Object.entries(screens)) {
  test(`C3. ${name}: error/duplicate toasts are dropped once the scanner is closed`, () => {
    assert.match(src, /scannerOpenRef\.current = showQrModal;/);
    const h = handlerOf(src);
    assert.match(h, /const scanToast: typeof triggerToast = \(\.\.\.args\) => \{\s*if \(scannerOpenRef\.current\) triggerToast\(\.\.\.args\);/);
    // Only success toasts may bypass the gate; warnings/errors carry an explicit tone.
    const direct = h.match(/triggerToast\([^;]*\);/g) || [];
    assert.ok(direct.length > 0, 'success toast is shown directly');
    for (const call of direct) assert.doesNotMatch(call, /tone: '(warning|error)'/, `ungated toast: ${call}`);
    assert.ok(/scanToast\(`\$\{errMsg\}`, undefined, \{ tone: 'error' \}\)/.test(h), 'server errors (e.g. QR_NOT_FOUND) go through the gate');
    assert.doesNotMatch(h, /[⚠❌🎉✓]/u, 'no emoji in scan toasts (the toast draws an SVG icon)');
  });
}

// ── D. Complete Scanning confirmation ─────────────────────────────────────────
test('D1. Complete / X / back / "Done Scanning" all finish through requestCompleteScanning', () => {
  assert.match(modal, /onPress=\{requestCompleteScanning\}\s*activeOpacity=\{0\.75\}/, 'dock Complete button');
  assert.match(modal, /onPress=\{requestCompleteScanning\}\s*hapticType="impactLight"/, 'header X');
  assert.match(modal, /onRequestClose=\{requestCompleteScanning\}/, 'Android back');
  assert.equal((modal.match(/^\s*requestCompleteScanning\(\);$/gm) || []).length, 2, 'both "Done Scanning" buttons');
});

test('D2. No "Complete Scanning?" popup: finishes directly, after the last in-flight scan', () => {
  assert.doesNotMatch(modal, /Complete Scanning\?|showCompleteConfirm|confirmCompleteScanning/);
  assert.match(modal, /if \(!completeRequested \|\| scanInFlight \|\| isClosingRef\.current\) return;\s*if \(sessionVerifiedRef\.current\.size === 0\) handleClose\(\);\s*else handleCompleteScanning\(\);/);
  assert.match(processCodeBody, /if \(completeRequested && !isManual\) return;/, 'camera takes no new cans once finishing');
});

test('D3. Live count increments once per distinct verified can', () => {
  assert.match(processCodeBody, /sessionVerifiedRef\.current\.add\(String\(canId\)\);\s*triggerScanFeedback\(canId, sessionVerifiedRef\.current\.size\);/);
});

test('E1. Speed: no lock hold-off before the next can', () => {
  assert.doesNotMatch(modal, /isProcessingRef/, 'single-flight modal lock removed');
  assert.doesNotMatch(processCodeBody, /setTimeout\(\(\) => \{[^}]*= false;/, 'no delayed lock release');
  for (const [name, src] of Object.entries(screens)) {
    assert.doesNotMatch(src, /isScanningRef/, `${name}: single-flight handler lock removed`);
  }
});

test('E2. Rapid scanning: different cans verify in parallel (capped), the same can never twice', () => {
  const g = createScanFrameGate(2500);
  const a = ['A', 'url/A'];
  const b = ['B', 'url/B'];
  const T = 1_000_000;
  g.begin(a, T);
  assert.equal(g.activeCount(), 1);
  assert.equal(g.canProcess(a, T + 10), false, 'same can blocked while in flight');
  assert.equal(g.canProcess(b, T + 10), true, 'a different can is not blocked by A');
  g.begin(b, T + 10);
  assert.equal(g.activeCount(), 2);
  g.end(a);
  g.end(a); // a second end for the same can does not under-count
  assert.equal(g.activeCount(), 1);
  g.end(b);
  assert.equal(g.activeCount(), 0);
  g.begin(a, T); g.reset();
  assert.equal(g.activeCount(), 0);
  assert.equal(MAX_CONCURRENT_SCANS, 3);
  assert.match(processCodeBody, /if \(!isManual && frameGateRef\.current\.activeCount\(\) >= (?:MAX_CONCURRENT_SCANS|getMaxConcurrentScans\(\))\) return;/);
  for (const [name, src] of Object.entries(screens)) {
    const h = handlerOf(src);
    assert.match(h, /if \(!scanLockKey \|\| inFlightScanCodesRef\.current\.has\(scanLockKey\)\) return;/, `${name}: per-can lock`);
    assert.match(h, /finally \{\s*inFlightScanCodesRef\.current\.delete\(scanLockKey\);\s*\}/, `${name}: lock released in finally`);
  }
});

test('E3. Camera decodes a 720p stream; cans waiting on a GPS lock share one request', () => {
  assert.match(modal, /useCameraFormat\(cameraDevice, \[\s*\{ videoResolution: \{ width: 1280, height: 720 \} \},\s*\{ fps: 30 \},?\s*\]\)/);
  assert.match(modal, /format=\{cameraFormat\}/);
  assert.match(ctx, /if \(!pendingScanFixRef\.current\) \{/);
  assert.match(ctx, /\.then\(\(fresh\) => \(isUsableScanFix\(fresh\) \? fresh : null\)\)/, 'shared lock still enforces the GPS rule');
});

test('E4. A blocked QR does not prevent the next eligible QR in the frame from starting', () => {
  const start = modal.indexOf('onCodeScanned: (codes, frame) => {');
  const end = modal.indexOf('\n    },', start);
  assert.ok(start > 0 && end > start);
  const callback = modal.slice(start + 'onCodeScanned: '.length, end) + '\n}';
  const attempts: string[] = [];
  const handleFrame = new Function('isClosingRef', 'isMountedRef', 'processCode', 'return (' + callback + ');')(
    { current: false },
    { current: true },
    (code: string) => {
      attempts.push(code);
      return code !== 'CAN-HELD';
    },
  );
  handleFrame([{ value: 'CAN-HELD' }, { value: 'CAN-NEXT' }, { value: 'CAN-OTHER' }], null);
  assert.deepEqual(attempts, ['CAN-HELD', 'CAN-NEXT']);
});
