import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const login = read('src/screens/auth/UnifiedLoginScreen.tsx');
const distReg = read('src/screens/auth/DistributorRegisterScreen.tsx');
const modal = read('src/components/DashboardQRScannerModal.tsx');

test('sign-in: no auto-capitalisation / autocorrect on email and password', () => {
  const inputs = login.match(/<TextInput\s[\s\S]*?\/>/g) || [];
  assert.equal(inputs.length, 2);
  for (const i of inputs) {
    assert.match(i, /autoCapitalize="none"/);
    assert.match(i, /autoCorrect=\{false\}/);
  }
});

test('distributor registration: no area / pincode, every placeholder visible', () => {
  assert.doesNotMatch(distReg, /pincode|Area \/ Locality|Delivery Operating Zone|AreaAutocompleteInput/i);
  const inputs = distReg.match(/<TextInput[\s\S]*?\/>/g) || [];
  assert.ok(inputs.length >= 5);
  for (const i of inputs) assert.match(i, /placeholderTextColor=/, i.slice(0, 80));
});

test('no emoji characters anywhere in the app source', () => {
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true })
    .flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(tsx?|js)$/.test(e.name) ? [path.join(d, e.name)] : []);
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}]/u;
  const hits = walk('src').filter((f) => emoji.test(read(f)));
  assert.deepEqual(hits, []);
});

test('scanner fades out before the dashboard is shown (no overlap on close)', () => {
  assert.match(modal, /transparent\s*\n\s*onRequestClose=\{requestCompleteScanning\}/);
  assert.match(modal, /<Animated\.View style=\{\[styles\.scannerModalOverlay, \{ opacity: exitOpacity \}\]\}>/);
  assert.match(modal, /beginClose\(\);\s*fadeOutThen\(onClose\);/);
  assert.match(modal, /fadeOutThen\(\(\) => \{\s*if \(onComplete\) onComplete\(count\);\s*else onClose\(\);/);
});

test('distributor edit profile omits GSTIN and Partner License ID fields', () => {
  const dist = read('src/screens/distributor/DistributorDashboardScreen.tsx');
  assert.doesNotMatch(dist, /GSTIN NUMBER|PARTNER LICENSE ID|profileGstin|profileLicenseId/);
});
