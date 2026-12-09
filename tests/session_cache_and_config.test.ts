import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import apiCache from '../src/api/cache.ts';

test('apiCache isolates entries by non-secret sessionGeneration and discards stale in-flight writes', async () => {
  apiCache.bumpSessionGeneration();
  const gen1 = apiCache.getSessionGeneration();
  apiCache.set('profile', { name: 'Plant A' }, 10000, ['auth']);
  assert.deepEqual(apiCache.get('profile'), { name: 'Plant A' });

  // Simulate an in-flight request started in gen1 that resolves after switching to gen2
  let resolveSlow!: (val: any) => void;
  const slowPromise = apiCache.deduplicate('slow_key', () => new Promise((res) => { resolveSlow = res; }));

  apiCache.bumpSessionGeneration();
  const gen2 = apiCache.getSessionGeneration();
  assert.equal(gen2, gen1 + 1);
  assert.equal(apiCache.get('profile'), null);

  resolveSlow({ stale: true });
  await assert.rejects(slowPromise, /SESSION_CHANGED/);
  assert.equal(apiCache.get('slow_key'), null, 'stale in-flight response from previous session must not populate new session cache');
});

test('apiCache never includes raw auth tokens in cache keys', () => {
  const cacheSource = fs.readFileSync('src/api/cache.ts', 'utf8');
  assert.doesNotMatch(cacheSource, /getCachedToken|Authorization|Bearer/);
  assert.match(cacheSource, /sessionGeneration/);
});

test('clockService and config use production-safe /health without routine /clock or /test/clock calls', () => {
  const clockSource = fs.readFileSync('src/services/clockService.ts', 'utf8');
  const configSource = fs.readFileSync('src/constants/config.ts', 'utf8');
  assert.match(clockSource, /'\/health'/);
  assert.doesNotMatch(clockSource, /api\.get\(['"]\/clock['"]\)/);
  assert.doesNotMatch(configSource, /['"]\/clock['"]/);
});

test('dashboards use SSE realtimeClient instead of 4s polling intervals', () => {
  const plantDash = fs.readFileSync('src/screens/water-plant/WaterPlantDashboardScreen.tsx', 'utf8');
  const distDash = fs.readFileSync('src/screens/distributor/DistributorDashboardScreen.tsx', 'utf8');
  assert.doesNotMatch(plantDash, /loadProductionData\([^)]*\)[\s\S]{0,40}4000/);
  assert.doesNotMatch(distDash, /loadProductionData\([^)]*\)[\s\S]{0,40}4000/);
});

test('android/app/build.gradle enforces release signing only on release tasks', () => {
  const gradle = fs.readFileSync('android/app/build.gradle', 'utf8');
  assert.match(gradle, /isReleaseTask/);
  assert.match(gradle, /if \(isReleaseTask\)/);
  assert.match(gradle, /Release signing credentials are missing/);
});

test('a flapping event stream cannot reload the dashboards in a loop', () => {
  const src = fs.readFileSync('src/services/realtimeClient.ts', 'utf8');
  // backoff is reset only for a stream that stayed open, never on connect alone
  assert.match(src, /STABLE_STREAM_MS/);
  assert.doesNotMatch(src, /status >= 200 && xhr\.status < 300\) \{\s*backoffMs = 1500;/);
  // a reconnect forces a full resync at most once per interval
  assert.match(src, /MIN_RESYNC_INTERVAL_MS/);
  assert.match(src, /Date\.now\(\) - lastResyncAt >= MIN_RESYNC_INTERVAL_MS/);
});
