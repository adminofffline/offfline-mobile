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
