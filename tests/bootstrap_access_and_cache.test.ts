import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createAccess } from '../src/utils/access.ts';
import { scrubSecrets, splitForPersistence } from '../src/utils/bootstrapShape.ts';

const plant: any = {
  permissions: ['scan:create', 'daily-output:manage', 'work-order:accept'],
  route_access: ['GET /work-orders', 'POST /scans', 'POST /work-orders/:id/accept'],
  navigation: [{ key: 'dashboard', label: 'D' }, { key: 'notifications', label: 'N' }],
};

test('access reads permissions, route_access (with :param), navigation and the mobile surface', () => {
  const a = createAccess(plant);
  assert.equal(a.can('scan:create'), true);
  assert.equal(a.can('wallet:topup'), false);
  assert.equal(a.route('POST /work-orders/abc123/accept'), true);
  assert.equal(a.route('POST /work-orders/abc123/reject'), false);
  assert.equal(a.route('GET /scans'), false);
  assert.equal(a.nav('notifications'), true);
  assert.equal(a.surface, 'plant');
  assert.equal(createAccess({ permissions: ['scan:create', 'work-order:confirm'] } as any).surface, 'distributor');
  assert.equal(createAccess({ permissions: ['scan:create', 'admin:access', 'daily-output:manage'] } as any).surface, 'admin');
  assert.equal(createAccess(null).surface, null);
  assert.equal(createAccess({ permissions: { error: 'SECTION_UNAVAILABLE' } } as any).can('x'), false);
});

test('persisted bootstrap never carries dashboard data, tokens or secrets', () => {
  const { session, shared } = splitForPersistence({
    version: 'v1',
    session: { id: 'u1', name: 'A', access_token: 'zzz', has_payment_pin: true, payment_pin_hash: 'h' },
    dashboard: { requests: [1] },
    options: { pincodes: [{ pincode: '110001' }], refresh_token: 'r' },
    permissions: ['scan:create'],
  } as any);
  const text = JSON.stringify({ session, shared });
  assert.doesNotMatch(text, /zzz|payment_pin_hash|refresh_token|requests/);
  assert.equal((shared as any).dashboard, undefined);
  assert.equal((session as any).id, 'u1');
  assert.deepEqual(scrubSecrets({ a: [{ password: 'x', b: 1 }] }), { a: [{ b: 1 }] });
});

test('no hard-coded role checks remain in screens, navigators or context', () => {
  for (const f of ['src/navigation/RootNavigator.tsx', 'src/components/Header.tsx', 'src/components/UserMenuModal.tsx', 'src/context/AuthContext.tsx', 'src/screens/shared/QRScannerModal.tsx']) {
    assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /role\s*[!=]==\s*'(WATER_PLANT|DISTRIBUTOR)'|isSupportedMobileRole/, f);
  }
  assert.match(fs.readFileSync('src/store/bootstrapStore.ts', 'utf8'), /purgeBootstrap/);
});
