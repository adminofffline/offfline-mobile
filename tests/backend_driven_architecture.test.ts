import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.resolve(root, rel), 'utf8');

function walkTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkTsFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test('1. Hardcoded business data & polling loops removed from mobile src/', () => {
  const srcFiles = walkTsFiles(path.resolve(root, 'src'));
  const forbiddenPatterns: Array<{ name: string; re: RegExp }> = [
    { name: 'DISTRIBUTOR_RATE_PER_CAN', re: /DISTRIBUTOR_RATE_PER_CAN/ },
    { name: 'CHENNAI_LOCALITY_PROFILES', re: /CHENNAI_LOCALITY_PROFILES/ },
    { name: 'CHENNAI_ZONE_LABELS', re: /CHENNAI_ZONE_LABELS/ },
    { name: 'AquaPure Chennai Bottling', re: /AquaPure Chennai Bottling/ },
    { name: 'CM/L-8291024', re: /CM\/L-8291024/ },
    { name: '12/4, 2nd Avenue', re: /12\/4,\s*2nd Avenue/ },
    { name: '4s dashboard polling setInterval', re: /loadProductionData\([^)]*\)[\s\S]{0,40}4000/ },
  ];

  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(root, file);
    for (const p of forbiddenPatterns) {
      assert.equal(p.re.test(content), false, `Found forbidden ${p.name} in ${rel}`);
    }
  }
});

test('2. Centralized backend config, clock, and authenticated SSE services exist and are wired', () => {
  const appConfig = read('src/services/appConfig.ts');
  assert.equal(appConfig.includes("'/public/pricing'"), true);
  assert.equal(appConfig.includes("'/public/health'"), true);
  assert.equal(appConfig.includes("'/public/locations'"), true);
  assert.equal(appConfig.includes('apiCache.deduplicate'), true);

  const clockService = read('src/services/clockService.ts');
  assert.equal(clockService.includes("'/test/clock'"), true);
  assert.equal(clockService.includes("'/public/health'"), true);

  const realtimeClient = read('src/services/realtimeClient.ts');
  assert.equal(realtimeClient.includes('/realtime/events'), true);
  assert.equal(realtimeClient.includes('Authorization'), true);
  assert.equal(realtimeClient.includes('AppState.addEventListener'), true);
  assert.equal(realtimeClient.includes('pricing:updated'), true);
  assert.equal(realtimeClient.includes('clock:updated'), true);

  const authCtx = read('src/context/AuthContext.tsx');
  assert.equal(authCtx.includes('startRealtimeSync()'), true);
  assert.equal(authCtx.includes('stopRealtimeSync()'), true);
  assert.equal(authCtx.includes('refreshRuntimeConfig('), true);
  assert.equal(authCtx.includes('syncAuthoritativeClock()'), true);
});

test('3. SecureStorage does not persist user profile/role business records in AsyncStorage', () => {
  const secureStorage = read('src/utils/secureStorage.ts');
  assert.equal(secureStorage.includes('AsyncStorage.setItem(USER_KEY'), false);
  assert.equal(secureStorage.includes('AsyncStorage.setItem(ROLE_KEY'), false);
  assert.equal(secureStorage.includes('Keychain.setGenericPassword'), true);
});

test('4. Android build.gradle enforces release signing only for release tasks', () => {
  const gradle = read('android/app/build.gradle');
  assert.equal(gradle.includes('isReleaseTask'), true);
  assert.equal(gradle.includes('if (isReleaseTask)'), true);
  assert.equal(gradle.includes('Release signing credentials are missing'), true);
});
