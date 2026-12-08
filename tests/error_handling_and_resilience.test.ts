import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  normalizeApiError,
  getRetryAfterMs,
  sanitizeForLog,
} from '../src/utils/apiError.ts';
import apiCache from '../src/api/cache.ts';

function makeAxiosResponseError(
  status: number,
  data: Record<string, unknown> = {},
  headers: Record<string, unknown> = {}
) {
  return {
    isAxiosError: true,
    message: `Request failed with status code ${status}`,
    response: {
      status,
      data,
      headers,
    },
  };
}

test('1. normalizeApiError maps all standard HTTP error statuses (400-504)', () => {
  const cases: Array<{ status: number; category: string; retryable: boolean }> = [
    { status: 400, category: 'VALIDATION', retryable: false },
    { status: 401, category: 'AUTH', retryable: false },
    { status: 403, category: 'PERMISSION', retryable: false },
    { status: 404, category: 'NOT_FOUND', retryable: false },
    { status: 408, category: 'TIMEOUT', retryable: true },
    { status: 409, category: 'CONFLICT', retryable: false },
    { status: 413, category: 'PAYLOAD_TOO_LARGE', retryable: false },
    { status: 422, category: 'VALIDATION', retryable: false },
    { status: 429, category: 'RATE_LIMIT', retryable: true },
    { status: 500, category: 'SERVER', retryable: true },
    { status: 502, category: 'SERVER', retryable: true },
    { status: 503, category: 'SERVER', retryable: true },
    { status: 504, category: 'TIMEOUT', retryable: true },
  ];

  for (const c of cases) {
    const res = normalizeApiError(makeAxiosResponseError(c.status));
    assert.equal(res.status, c.status, `Expected status ${c.status}`);
    assert.equal(res.category, c.category, `Expected category ${c.category} for ${c.status}`);
    assert.equal(res.retryable, c.retryable, `Expected retryable=${c.retryable} for ${c.status}`);
    assert.ok(res.message.length > 0, `Expected non-empty user message for ${c.status}`);
  }
});

test('2. normalizeApiError detects timeouts and network unavailability', () => {
  const timeoutErr = normalizeApiError({
    isAxiosError: true,
    code: 'ECONNABORTED',
    message: 'timeout of 15000ms exceeded',
  });
  assert.equal(timeoutErr.status, 408);
  assert.equal(timeoutErr.category, 'TIMEOUT');
  assert.equal(timeoutErr.retryable, true);

  const networkErr = normalizeApiError({
    isAxiosError: true,
    message: 'Network Error',
  });
  assert.equal(networkErr.status, null);
  assert.equal(networkErr.category, 'NETWORK');
  assert.equal(networkErr.code, 'NETWORK_UNAVAILABLE');
  assert.equal(networkErr.retryable, true);
});

test('3. normalizeApiError extracts Retry-After, fieldErrors, and correlationId', () => {
  assert.equal(getRetryAfterMs({ 'retry-after': '5' }), 5000);
  assert.equal(getRetryAfterMs({ 'Retry-After': '120' }), 60000);

  const err429 = normalizeApiError(
    makeAxiosResponseError(
      429,
      { message: 'Too many login attempts', requestId: 'req_abc123' },
      { 'retry-after': '12' }
    )
  );
  assert.equal(err429.retryAfterMs, 12000);
  assert.equal(err429.correlationId, 'req_abc123');
  assert.equal(err429.message, 'Too many login attempts');

  const err422 = normalizeApiError(
    makeAxiosResponseError(422, {
      message: 'Validation failed',
      fieldErrors: { cans_filled: 'Must be greater than zero' },
    })
  );
  assert.equal(err422.fieldErrors.cans_filled, 'Must be greater than zero');
});

test('4. normalizeApiError strips internal stack traces, Mongo/SQL errors, and raw TypeErrors', () => {
  const mongoLeak = normalizeApiError(
    makeAxiosResponseError(500, {
      message: 'MongoServerError: E11000 duplicate key error collection: users at /app/node_modules/mongodb/lib/index.js:42',
    })
  );
  assert.equal(mongoLeak.message.includes('MongoServerError'), false);
  assert.equal(mongoLeak.message.includes('/app/node_modules'), false);

  const typeLeak = normalizeApiError(
    makeAxiosResponseError(500, {
      error: "TypeError: Cannot read properties of undefined (reading 'id')",
    })
  );
  assert.equal(typeLeak.message.includes('TypeError'), false);
});

test('5. sanitizeForLog redacts sensitive keys and Bearer tokens', () => {
  const sanitized = sanitizeForLog({
    email: 'plant@offfline.in',
    password: 'super-secret-password',
    otp: '123456',
    authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
    nested: {
      refreshToken: 'rt_secret_value',
      note: 'Authorization Bearer abcdef12345 failed',
    },
  }) as Record<string, any>;

  assert.equal(sanitized.email, 'plant@offfline.in');
  assert.equal(sanitized.password, '[REDACTED]');
  assert.equal(sanitized.otp, '[REDACTED]');
  assert.equal(sanitized.authorization, '[REDACTED]');
  assert.equal(sanitized.nested.refreshToken, '[REDACTED]');
  assert.equal(sanitized.nested.note.includes('abcdef12345'), false);
  assert.equal(sanitized.nested.note.includes('[REDACTED]'), true);
});

test('6. apiCache.clear() increments session epoch and rejects stale in-flight requests', async () => {
  apiCache.clear();
  let resolveFetch!: (value: string) => void;
  const stalePromise = apiCache.deduplicate('stale_key', () => {
    return new Promise<string>((resolve) => {
      resolveFetch = resolve;
    });
  });

  // Simulate signOut clearing cache while request is in flight
  apiCache.clear();
  resolveFetch('stale_session_data');

  await assert.rejects(stalePromise, (err: Error) => err.message === 'SESSION_CHANGED');
  assert.equal(apiCache.get('stale_key'), null);
});

test('7. Architecture verification: error boundaries, ErrorScreen statuses, 404 routes, and screen integrations exist', () => {
  const root = process.cwd();
  const read = (rel: string) => fs.readFileSync(path.resolve(root, rel), 'utf8');

  const appTsx = read('App.tsx');
  assert.equal(appTsx.includes('AppErrorBoundary'), true);

  const rootNav = read('src/navigation/RootNavigator.tsx');
  assert.equal(rootNav.includes('AppErrorBoundary'), true);
  assert.equal(rootNav.includes('status={403}'), true);

  for (const nav of [
    'src/navigation/AuthNavigator.tsx',
    'src/navigation/WaterPlantNavigator.tsx',
    'src/navigation/DistributorNavigator.tsx',
  ]) {
    const content = read(nav);
    assert.equal(content.includes('NotFound'), true, `${nav} must register a NotFound fallback route`);
    assert.equal(content.includes('status={404}'), true, `${nav} NotFound route must render ErrorScreen(404)`);
  }

  const authCtx = read('src/context/AuthContext.tsx');
  assert.equal(authCtx.includes('apiCache.clear()'), true, 'signOut must clear apiCache');

  const errorScreen = read('src/components/common/ErrorScreen.tsx');
  for (const kind of ['400', '401', '403', '404', '408', '409', '413', '422', '429', '500', '502', '503', '504', "'NETWORK'", "'CRASH'"]) {
    assert.equal(errorScreen.includes(kind), true, `ErrorScreen must handle ${kind}`);
  }

  const plantDash = read('src/screens/water-plant/WaterPlantDashboardScreen.tsx');
  assert.equal(plantDash.includes('TabErrorBoundary'), true);
  assert.equal(plantDash.includes('MetricState'), true);

  const distDash = read('src/screens/distributor/DistributorDashboardScreen.tsx');
  assert.equal(distDash.includes('TabErrorBoundary'), true);
  assert.equal(distDash.includes('InlineError'), true);

  const plantOut = read('src/screens/water-plant/WaterPlantOutputScreen.tsx');
  assert.equal(plantOut.includes('saveError'), true);
  assert.equal(plantOut.includes('.catch(() => {})'), false, 'PlantOutputScreen must not swallow saveOutput errors');
});
