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

import { dashboardPieceAsResponse } from '../src/utils/bootstrapShape.ts';

test('dashboard pieces unwrap to the same shape as the matching GET (screens showed nothing before)', () => {
  const dashboard = {
    requests: [{ id: 'r1' }],
    today_scans: { total: 1, scans: [{ qr_id: 'a' }] },
    profile: { profile: { plant_name: 'P' } },
    campaigns: { count: 1, campaigns: [{ id: 'c1' }] },
    daily_outputs: { count: 0, daily_outputs: [] },
    settlements: { error: 'SECTION_UNAVAILABLE' },
  };
  assert.deepEqual(dashboardPieceAsResponse(dashboard, 'requests')?.data.requests, [{ id: 'r1' }]);
  assert.deepEqual(dashboardPieceAsResponse(dashboard, 'today_scans')?.data.scans, [{ qr_id: 'a' }]);
  assert.equal(dashboardPieceAsResponse(dashboard, 'profile')?.data.profile.plant_name, 'P');
  assert.deepEqual(dashboardPieceAsResponse(dashboard, 'campaigns')?.data.campaigns, [{ id: 'c1' }]);
  assert.deepEqual(dashboardPieceAsResponse(dashboard, 'daily_outputs')?.data.daily_outputs, []);
  assert.equal(dashboardPieceAsResponse(dashboard, 'settlements'), null, 'failed section falls back to the API');
  assert.equal(dashboardPieceAsResponse(dashboard, 'missing'), null);
  assert.equal(dashboardPieceAsResponse({ error: 'SECTION_UNAVAILABLE' }, 'requests'), null);
  assert.equal(dashboardPieceAsResponse(undefined, 'requests'), null);
});
