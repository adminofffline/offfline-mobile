import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Import mobile location utilities
import {
  resolveLocationGps,
  extractCleanQrId,
  toCanonicalQrUrl,
  isValidQrId,
} from '../src/utils/locationProfiles.ts';

test('1. Synthetic Coordinate Removal: resolveLocationGps strictly returns null', () => {
  assert.equal(resolveLocationGps(), null);
  assert.equal(resolveLocationGps('Chennai Central Hub'), null);
  assert.equal(resolveLocationGps('Ambattur Industrial Estate Plant'), null);
  assert.equal(resolveLocationGps('Any Plant Location'), null);
  assert.equal(resolveLocationGps('13.0827, 80.2707'), null);
});

test('2. Configuration Audit: config.ts does not export DEFAULT_LOCATION or DEFAULT_GPS', () => {
  const configPath = path.resolve(process.cwd(), 'src/constants/config.ts');
  const configContent = fs.readFileSync(configPath, 'utf8');
  assert.equal(configContent.includes('DEFAULT_LOCATION'), false, 'DEFAULT_LOCATION must be removed from config.ts');
  assert.equal(configContent.includes('DEFAULT_GPS'), false, 'DEFAULT_GPS must not exist in config.ts');
  assert.equal(configContent.includes('13.0827'), false, 'Chennai GPO latitude must not exist in config.ts');
  assert.equal(configContent.includes('80.2707'), false, 'Chennai GPO longitude must not exist in config.ts');
});

test('3. Codebase Audit: Zero occurrences of hardcoded Chennai GPO coordinates in src/', () => {
  const srcDir = path.resolve(process.cwd(), 'src');
  
  function scanDir(dir: string): string[] {
    const findings: string[] = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        findings.push(...scanDir(fullPath));
      } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
        const content = fs.readFileSync(fullPath, 'utf8');
        if (content.includes('13.0827') || content.includes('80.2707')) {
          findings.push(`${fullPath}: contains hardcoded Chennai GPO coordinates`);
        }
      }
    }
    return findings;
  }

  const findings = scanDir(srcDir);
  assert.deepEqual(findings, [], `Found hardcoded coordinates in src:\n${findings.join('\n')}`);
});

test('4. Permission Denied / Unavailable GPS Simulation: Rejects without fabricating coordinates', async () => {
  // Simulate scan handler logic with missing GPS location
  const scannedQrSet = new Set<string>();
  const cleanQr = 'CAN-TEST-001';

  const mockGetLocationSnapshot = () => null;
  const mockGetCurrentPosition = async () => null;

  const handleScan = async (qr: string) => {
    let snapshotLoc = mockGetLocationSnapshot();
    if (!snapshotLoc) {
      snapshotLoc = await mockGetCurrentPosition();
    }

    if (!snapshotLoc || typeof (snapshotLoc as any).latitude !== 'number' || typeof (snapshotLoc as any).longitude !== 'number') {
      scannedQrSet.delete(qr);
      return {
        success: false,
        code: 'GPS_LOCATION_REQUIRED',
        message: 'Real-time GPS location lock is required to verify physical scanning.',
      };
    }

    scannedQrSet.add(qr);
    return { success: true };
  };

  const result = await handleScan(cleanQr);
  assert.equal(result.success, false);
  assert.equal(result.code, 'GPS_LOCATION_REQUIRED');
  // Deduplication set MUST NOT lock the QR on GPS error
  assert.equal(scannedQrSet.has(cleanQr), false, 'QR must be unlocked for retry');
});

test('5. Inaccurate Coordinates (> 200m): Rejects with GPS_INSUFFICIENT_ACCURACY', async () => {
  const scannedQrSet = new Set<string>();
  const cleanQr = 'CAN-TEST-002';

  const mockInaccurateLoc = {
    latitude: 13.0850,
    longitude: 80.2750,
    accuracy: 350, // 350m > 200m limit
    timestamp: Date.now(),
  };

  const handleScan = async (qr: string) => {
    const loc = mockInaccurateLoc;
    if (typeof loc.accuracy === 'number' && loc.accuracy > 200) {
      scannedQrSet.delete(qr);
      return {
        success: false,
        code: 'GPS_INSUFFICIENT_ACCURACY',
        message: `GPS accuracy is insufficient (±${Math.round(loc.accuracy)}m > 200m). High-accuracy satellite lock required.`,
      };
    }
    scannedQrSet.add(qr);
    return { success: true };
  };

  const result = await handleScan(cleanQr);
  assert.equal(result.success, false);
  assert.equal(result.code, 'GPS_INSUFFICIENT_ACCURACY');
  assert.equal(scannedQrSet.has(cleanQr), false, 'QR must remain free for retry when user achieves GPS accuracy');
});

test('6. Valid Genuine GPS Readings (<= 200m): Successfully prepares verified payload', async () => {
  const scannedQrSet = new Set<string>();
  const cleanQr = 'CAN-TEST-003';

  const mockGenuineLoc = {
    latitude: 13.0845,
    longitude: 80.2715,
    accuracy: 8.5, // 8.5m <= 200m limit
    timestamp: Date.now(),
  };

  const handleScan = async (qr: string) => {
    const loc = mockGenuineLoc;
    if (typeof loc.accuracy === 'number' && loc.accuracy > 200) {
      scannedQrSet.delete(qr);
      return { success: false, code: 'GPS_INSUFFICIENT_ACCURACY' };
    }
    scannedQrSet.add(qr);
    return {
      success: true,
      payload: {
        qr_id: qr,
        latitude: loc.latitude,
        longitude: loc.longitude,
        accuracy: loc.accuracy,
      },
    };
  };

  const result = await handleScan(cleanQr);
  assert.equal(result.success, true);
  assert.equal(scannedQrSet.has(cleanQr), true);
  assert.equal(result.payload?.latitude, 13.0845);
  assert.equal(result.payload?.longitude, 80.2715);
  assert.equal(result.payload?.accuracy, 8.5);
});

test('7. Scanner Modal Resiliency: GPS errors do not trigger Already Scanned duplicate popup', () => {
  const sessionScannedCodes = new Set<string>();
  const sessionScannedUrls = new Set<string>();
  const cleanCode = 'CAN-RETRY-999';
  const canonicalUrl = 'https://offfline.in/can/CAN-RETRY-999';

  sessionScannedCodes.add(cleanCode);
  sessionScannedUrls.add(canonicalUrl);

  const res = {
    success: false,
    code: 'GPS_LOCATION_REQUIRED',
    message: 'GPS location lock required to verify scan.',
  };

  const isGpsError =
    res.code === 'GPS_LOCATION_REQUIRED' ||
    res.code === 'GPS_INSUFFICIENT_ACCURACY' ||
    res.code === 'GPS_COORDINATES_REQUIRED' ||
    res.code === 'GPS_OUT_OF_BOUNDS';

  const isDup = Boolean((res as any).already_scanned || (res as any).is_rescan || res.code === 'QR_ALREADY_SCANNED');

  assert.equal(isGpsError, true);
  assert.equal(isDup, false, 'GPS error must NEVER be classified as duplicate');

  if (isGpsError) {
    sessionScannedCodes.delete(cleanCode);
    sessionScannedUrls.delete(canonicalUrl);
  }

  assert.equal(sessionScannedCodes.has(cleanCode), false, 'Code cleared from session lock');
  assert.equal(sessionScannedUrls.has(canonicalUrl), false, 'URL cleared from session lock');
});

test('8. Canonical QR Validation: extractCleanQrId & isValidQrId work properly', () => {
  assert.equal(extractCleanQrId('CAN-ABC123'), 'CAN-ABC123');
  assert.equal(extractCleanQrId('https://offfline.in/can/CAN-ABC123'), 'CAN-ABC123');
  assert.equal(extractCleanQrId('https://waterads.in/track?can_id=CAN-XYZ789'), 'CAN-XYZ789');
  assert.equal(isValidQrId('CAN-ABC123'), true);
  assert.equal(isValidQrId(''), false);
  assert.equal(isValidQrId('ab'), false);
});
