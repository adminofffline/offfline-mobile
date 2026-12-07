/**
 * Dashboard scan log covers the whole day and survives closing the app.
 * Run: node --experimental-strip-types tests/dashboard_day_log.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const plantApi = fs.readFileSync('src/api/plant.ts', 'utf8');
const plant = fs.readFileSync('src/screens/plant/PlantDashboardScreen.tsx', 'utf8');
const dist = fs.readFileSync('src/screens/distributor/DistributorDashboardScreen.tsx', 'utf8');

test('plant log is loaded from the whole-day endpoint, public feed only as fallback', () => {
  assert.match(plantApi, /api\.get\('\/plant\/qr\/scans\/today'\)/);
  assert.match(plantApi, /plant_today_scans\|public_scan_audit/, 'a new scan refreshes the day log');
  assert.match(plant, /plantApi\.getTodayScans\(forceRefresh\)/);
  assert.match(plant, /const logScans = todayScans \?\? allScans;/);
  assert.match(plant, /const sortedScans = \[\.\.\.logScans\]/);
  assert.doesNotMatch(plant, /127\.0\.0\.1 \(Local Node\)'\),\s*settlementStatus: 'SETTLED',\s*\};\s*\}\);\s*realScanRecords/, 'no invented IP on server rows');
});

test('a just-scanned can uses the same key as the server log (no duplicate row)', () => {
  assert.match(plant, /const logKey = String\(serverRes\?\.data\?\.qr_id \|\| cleanQr\);/);
  assert.match(plant, /id: logKey,/);
});

test("distributor log = today's deliveries; masked public feed only as fallback", () => {
  assert.match(dist, /distributorApi\.getScans\(\{ today_only: true \}, forceRefresh\)/);
  assert.match(dist, /if \(!distRes\?\.data\?\.success && Array\.isArray\(auditScans\)/);
});

test('distributor delivery rows are not tappable and the delivery-details sheet is gone', () => {
  assert.doesNotMatch(dist, /DELIVERY LOGGED TO PRODUCTION|DELIVERY SPECIFICATIONS/);
  assert.doesNotMatch(dist, /setSelectedRecord|currentRecord/);
  assert.match(dist, /<DistributorScanCardItem key=\{scan\.id\} scan=\{scan\} \/>/);
});

test('distributor dashboard shows no Active Orders / Active Routes tiles', () => {
  assert.doesNotMatch(dist, /Active Orders|Active Routes|uniqueCampaignsCount|uniqueRoutesCount/);
  assert.doesNotMatch(dist, /Showing all \{filteredRecords\.length\} deliveries|deliveries loaded/);
  assert.match(dist, /label="Delivered Bottles"/);
  assert.match(dist, /label="Estimated Commission"/);
});
