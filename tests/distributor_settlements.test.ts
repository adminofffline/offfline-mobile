import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { formatSettlementAmount, readDistributorSettlements } from '../src/screens/distributor/distributorSettlements.ts';

test('Distributor payouts use the recorded net amount and format unavailable values safely', () => {
  assert.equal(formatSettlementAmount(null), 'Unavailable');
  assert.equal(formatSettlementAmount(70), '₹70');
  const [row] = readDistributorSettlements([{
    settlement_id: 'DIST-1',
    payee_role: 'DISTRIBUTOR',
    settlement_status: 'PAID',
    date_key: '2026-12-05',
    settled_at: '2026-12-05T18:30:00.000Z',
    quantity: 7,
    rate_per_unit: 10,
    gross_amount: 70,
    net_amount: 69.3,
  }]);
  assert.equal(row.settlementStatus, 'SETTLED');
  assert.equal(row.netAmount, 69.3);
  assert.equal(row.deliveryDate, '05 Dec 2026');
  assert.equal(row.paidDate, '06 Dec 2026');
  assert.match(row.deliveryTime ?? '', /12:00\s*am/i);
});

test('Unpaid rows and missing amounts never become fabricated paid commissions', () => {
  const result = readDistributorSettlements([
    { id: 'DIST-1', settlementStatus: 'PENDING_SETTLEMENT', netAmount: 0 },
    { id: 'DIST-2', settlement_status: 'ELIGIBLE' },
    { id: 'PLANT-1', payee_role: 'PLANT', settlement_status: 'PAID' },
    { id: 'DIST-1', settlement_status: 'PAID' },
  ]);
  assert.deepEqual(result.map(({ id, settlementStatus, netAmount, deliveryTime }) =>
    [id, settlementStatus, netAmount, deliveryTime]), [
    ['DIST-1', 'PENDING', 0, undefined],
    ['DIST-2', 'PENDING', null, undefined],
  ]);
});

test('Distributor settlement details show only their recorded date and time', () => {
  const dashboard = fs.readFileSync('src/screens/distributor/DistributorDashboardScreen.tsx', 'utf8');
  assert.doesNotMatch(dashboard, /SET_DIST_SCAN_|newLedgerItem|₹1\.50|View Full Statement/);
  const details = dashboard.slice(dashboard.indexOf('<View style={styles.settlementDateTime}>'), dashboard.indexOf('interface DateSettlementGroup'));
  assert.deepEqual([...details.matchAll(/style=\{styles\.settlementSpecLabel\}>([^<]+)</g)].map((match) => match[1]), ['Date', 'Time']);
  assert.match(details, /\{record\.paidDate \?\? record\.deliveryDate\}/);
  assert.match(details, /\{record\.deliveryTime \|\| '—'\}/);
});
