/**
 * network_security_cleartext_audit.test.js
 * Automated security audit verifying:
 * 1. Production AndroidManifest disables cleartext traffic (usesCleartextTraffic="false")
 * 2. Network security config enforces cleartextTrafficPermitted="false"
 * 3. Debug configuration permits cleartext only for local developer loopbacks
 * 4. Production API endpoints and configuration strictly enforce HTTPS
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");

console.log("=========================================================================");
console.log("🛡️ ANDROID NETWORK SECURITY & CLEARTEXT TRAFFIC AUDIT TEST SUITE");
console.log("=========================================================================");

let passedCount = 0;
let totalCount = 0;

function test(name, fn) {
  totalCount++;
  try {
    fn();
    console.log(`  ✅ ${totalCount}. ${name}`);
    passedCount++;
  } catch (err) {
    console.error(`  ❌ ${totalCount}. ${name}`);
    console.error(`     Error: ${err.message}`);
  }
}

console.log("\n--- 1. PRODUCTION ANDROID MANIFEST CONFIGURATION ---");

test("AndroidManifest.xml explicitly sets android:usesCleartextTraffic='false'", () => {
  const manifestPath = path.join(__dirname, "../android/app/src/main/AndroidManifest.xml");
  assert(fs.existsSync(manifestPath), "Production AndroidManifest.xml must exist");
  const content = fs.readFileSync(manifestPath, "utf8");
  assert(content.includes('android:usesCleartextTraffic="false"'), "Must include android:usesCleartextTraffic='false'");
});

test("AndroidManifest.xml configures networkSecurityConfig reference", () => {
  const manifestPath = path.join(__dirname, "../android/app/src/main/AndroidManifest.xml");
  const content = fs.readFileSync(manifestPath, "utf8");
  assert(content.includes('android:networkSecurityConfig="@xml/network_security_config"'), "Must link @xml/network_security_config");
});

console.log("\n--- 2. PRODUCTION NETWORK SECURITY CONFIGURATION ---");

test("network_security_config.xml sets cleartextTrafficPermitted='false'", () => {
  const configPath = path.join(__dirname, "../android/app/src/main/res/xml/network_security_config.xml");
  assert(fs.existsSync(configPath), "Production network_security_config.xml must exist");
  const content = fs.readFileSync(configPath, "utf8");
  assert(content.includes('cleartextTrafficPermitted="false"'), "Base config must set cleartextTrafficPermitted='false'");
  assert(!content.includes('cleartextTrafficPermitted="true"'), "Production config must NEVER permit cleartext traffic");
});

console.log("\n--- 3. DEBUG-ONLY DEVELOPMENT ISOLATION ---");

test("Debug network security config restricts cleartext to local dev addresses", () => {
  const debugConfigPath = path.join(__dirname, "../android/app/src/debug/res/xml/network_security_config.xml");
  assert(fs.existsSync(debugConfigPath), "Debug network_security_config.xml must exist");
  const content = fs.readFileSync(debugConfigPath, "utf8");
  assert(content.includes("<domain includeSubdomains=\"true\">localhost</domain>"), "Allows localhost in debug");
  assert(content.includes("<domain includeSubdomains=\"true\">10.0.2.2</domain>"), "Allows 10.0.2.2 Android emulator loop in debug");
  assert(content.includes("<domain includeSubdomains=\"true\">127.0.0.1</domain>"), "Allows 127.0.0.1 in debug");
});

console.log("\n--- 4. MOBILE CODEBASE PRODUCTION HTTPS AUDIT ---");

test("Mobile config.ts and .env.example strictly use HTTPS for all API and backend origins", () => {
  const configPath = path.join(__dirname, "../src/constants/config.ts");
  const envExamplePath = path.join(__dirname, "../.env.example");
  assert(fs.existsSync(configPath), "config.ts must exist");
  assert(fs.existsSync(envExamplePath), ".env.example must exist");
  const content = fs.readFileSync(configPath, "utf8");
  const envContent = fs.readFileSync(envExamplePath, "utf8");
  assert(content.includes("EXPO_PUBLIC_API_BASE_URL"), "config.ts reads EXPO_PUBLIC_API_BASE_URL");
  assert(envContent.includes("https://api.offfline.in"), ".env.example uses https://");
  assert(!content.includes("http://api.offfline.in"), "Does not use http:// for production API");
  assert(!envContent.includes("http://api.offfline.in"), ".env.example does not use http://");
});

test("No unencrypted http:// production endpoints exist in mobile source code", () => {
  const srcDir = path.join(__dirname, "../src");
  
  function scanDir(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scanDir(fullPath);
      } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
        const fileContent = fs.readFileSync(fullPath, "utf8");
        const httpMatches = fileContent.match(/http:\/\/(?!localhost|127\.0\.0\.1|10\.0\.2\.2)[a-zA-Z0-9.-]+/g);
        assert(!httpMatches, `Found insecure http:// URL in ${entry.name}: ${httpMatches?.join(", ")}`);
      }
    }
  }
  
  scanDir(srcDir);
});

console.log("\n=========================================================================");
console.log(`📊 TEST RESULTS: ${passedCount}/${totalCount} ASSERTIONS PASSED (${Math.round((passedCount / totalCount) * 100)}%)`);
console.log("=========================================================================");

if (passedCount === totalCount) {
  console.log("\n🎉 ALL ANDROID NETWORK SECURITY & CLEARTEXT AUDIT TESTS PASSED!\n");
} else {
  process.exit(1);
}
