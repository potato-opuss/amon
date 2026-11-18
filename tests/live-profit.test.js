import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  commissionRateBp, computeLine, mapStatus, orderTotals, toMinor,
} from '../public/js/live/profit-engine.js';

const fixture = JSON.parse(readFileSync(join(process.cwd(), 'tests/fixtures/trendyol-orders.json'), 'utf8'));

test('money parsing is exact in minor units and rounds half up', () => {
  assert.equal(toMinor('498.90'), 49890);
  assert.equal(toMinor('0.1'), 10);
  assert.equal(toMinor('1,235'), 124);
  assert.equal(toMinor('10.005'), 1001);
  assert.equal(toMinor('-12.34'), -1234);
  assert.equal(toMinor(''), null);
  assert.equal(toMinor('abc'), null);
  assert.equal(toMinor('1e3'), null);
  assert.equal(toMinor(0), 0);
  assert.equal(toMinor(499.999), 50000);
});

test('commission rates convert to basis points and clamp', () => {
  assert.equal(commissionRateBp(13), 1300);
  assert.equal(commissionRateBp('8.5'), 850);
  assert.equal(commissionRateBp(-1), 0);
  assert.equal(commissionRateBp(300), 10000);
  assert.equal(commissionRateBp(null), 0);
});

test('documented status list maps to Amon states', () => {
  assert.equal(mapStatus('Created'), 'open');
  assert.equal(mapStatus('Picking'), 'open');
  assert.equal(mapStatus('Invoiced'), 'open');
  assert.equal(mapStatus('Shipped'), 'in_transit');
  assert.equal(mapStatus('AtCollectionPoint'), 'in_transit');
  assert.equal(mapStatus('UnDelivered'), 'in_transit');
  assert.equal(mapStatus('Delivered'), 'delivered');
  assert.equal(mapStatus('Returned'), 'returned');
  assert.equal(mapStatus('Cancelled'), 'cancelled');
  assert.equal(mapStatus('UnSupplied'), 'cancelled');
  assert.equal(mapStatus('UnPacked'), 'split');
  assert.equal(mapStatus('Awaiting'), 'pending');
  assert.equal(mapStatus('Verified'), 'pending');
  assert.equal(mapStatus('who-knows'), 'pending');
});

test('delivered line uses seller revenue, commission, cost and fees', () => {
  const raw = fixture.content[0].lines[0];
  const line = {
    quantity: raw.quantity,
    sellerRevenueUnitMinor: 31500,
    commissionRateBp: 1300,
    statusMapped: 'delivered',
    status: 'Delivered',
  };
  const result = computeLine({
    line,
    product: {
      costMinor: 20000, shippingMinor: 5000, adMinor: 2000, otherMinor: 1000, vatOn: false, vatRateBp: 2000, returnRateBp: 500,
    },
  });
  // 31500 - 4095 commission - 20000 cost - 5000 - 2000 - 1000 = -595
  assert.equal(result.commissionMinor, 8190);
  assert.equal(result.profitMinor, -1190);
  assert.equal(result.costMissing, false);
  assert.equal(result.excluded, false);
});

test('VAT makes revenue exclusive but commission stays on gross', () => {
  const result = computeLine({
    line: {
      quantity: 1, sellerRevenueUnitMinor: 49890, commissionRateBp: 1300, statusMapped: 'delivered',
    },
    product: {
      costMinor: 30000, shippingMinor: 0, adMinor: 0, otherMinor: 0, vatOn: true, vatRateBp: 2000, returnRateBp: 0,
    },
  });
  assert.equal(result.revenueMinor, 41575);
  assert.equal(result.commissionMinor, 6486);
  assert.equal(result.profitMinor, 5089);
});

test('open lines reserve the return rate and delivered lines do not', () => {
  const product = {
    costMinor: 10000, shippingMinor: 1000, adMinor: 500, otherMinor: 0, vatOn: false, vatRateBp: 0, returnRateBp: 2000,
  };
  const base = { quantity: 1, sellerRevenueUnitMinor: 20000, commissionRateBp: 1000 };
  const open = computeLine({ line: { ...base, statusMapped: 'open' }, product });
  // (1 - .2) * (20000 - 10000 - 2000) - 1000 - 500 = 4900
  assert.equal(open.profitMinor, 4900);
  const delivered = computeLine({ line: { ...base, statusMapped: 'delivered' }, product });
  // 20000 - 10000 - 2000 - 1000 - 500 = 6500
  assert.equal(delivered.profitMinor, 6500);
});

test('returned lines reverse revenue and cost but keep spent fees', () => {
  const result = computeLine({
    line: { quantity: 2, sellerRevenueUnitMinor: 20000, commissionRateBp: 1000, statusMapped: 'returned' },
    product: {
      costMinor: 10000, shippingMinor: 1500, adMinor: 500, otherMinor: 0, vatOn: false, vatRateBp: 0, returnRateBp: 0,
    },
  });
  assert.equal(result.revenueMinor, 0);
  assert.equal(result.costMinor, 0);
  assert.equal(result.profitMinor, -4000);
  assert.equal(result.excluded, false);
});

test('cancelled and split lines contribute nothing', () => {
  for (const statusMapped of ['cancelled', 'split', 'pending']) {
    const result = computeLine({
      line: { quantity: 1, sellerRevenueUnitMinor: 10000, commissionRateBp: 1000, statusMapped },
      product: { costMinor: 1000, shippingMinor: 0, adMinor: 0, otherMinor: 0 },
    });
    assert.equal(result.excluded, true);
    assert.equal(result.profitMinor, 0);
  }
});

test('missing cost is excluded and counted, never invented', () => {
  const result = computeLine({
    line: { quantity: 2, sellerRevenueUnitMinor: 10000, commissionRateBp: 1000, statusMapped: 'delivered' },
    product: null,
  });
  assert.equal(result.costMissing, true);
  assert.equal(result.excluded, true);
  assert.equal(result.profitMinor, 0);
  const totals = orderTotals([result]);
  assert.equal(totals.netProfitMinor, 0);
  assert.equal(totals.costMissingCount, 1);
  assert.equal(totals.includedCount, 0);
});

test('order totals sum only included lines and keep counts', () => {
  const results = [
    computeLine({
      line: { quantity: 1, sellerRevenueUnitMinor: 10000, commissionRateBp: 0, statusMapped: 'delivered' },
      product: { costMinor: 4000, shippingMinor: 0, adMinor: 0, otherMinor: 0 },
    }),
    computeLine({
      line: { quantity: 1, sellerRevenueUnitMinor: 10000, commissionRateBp: 0, statusMapped: 'cancelled' },
      product: null,
    }),
    computeLine({
      line: { quantity: 1, sellerRevenueUnitMinor: 10000, commissionRateBp: 0, statusMapped: 'delivered' },
      product: null,
    }),
  ];
  const totals = orderTotals(results);
  assert.equal(totals.netProfitMinor, 6000);
  assert.equal(totals.costMissingCount, 1);
  assert.equal(totals.cancelledCount, 1);
  assert.equal(totals.includedCount, 1);
});
