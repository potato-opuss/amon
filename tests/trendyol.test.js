import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createTrendyolAdapter, parseOrder, parseOrders, streamPath, streamQuery,
} from '../src/worker/marketplaces/trendyol.js';
import {
  assertAllowedHost, assertGet, assertSafePath, backoffMs, buildUrl, marketplaceGet,
} from '../src/worker/marketplaces/client.js';

const fixture = JSON.parse(readFileSync(join(process.cwd(), 'tests/fixtures/trendyol-orders.json'), 'utf8'));
const NOW = 1763000000000;

const FORBIDDEN = [
  'customerfirstname', 'customerlastname', 'customeremail', 'customerid',
  'taxnumber', 'identitynumber', 'shipmentaddress', 'invoiceaddress',
  'phone', 'fulladdress', 'firstname', 'lastname', 'email',
];

function collectKeys(value, keys = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, keys);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      keys.push(key.toLowerCase());
      collectKeys(child, keys);
    }
  }
  return keys;
}

test('parser keeps only profit fields and strips personal data', () => {
  const result = parseOrders(fixture);
  assert.equal(result.hasMore, true);
  assert.equal(result.nextCursor, 'cursor-invented-1');
  assert.equal(result.orders.length, 2);
  const keys = collectKeys(result.orders);
  for (const forbidden of FORBIDDEN) {
    assert.equal(keys.includes(forbidden), false, `leaked ${forbidden}`);
  }
  const first = result.orders[0];
  assert.equal(first.packageId, '9000000000001');
  assert.equal(first.orderNumber, '1000000000001');
  assert.equal(first.statusMapped, 'delivered');
  assert.equal(first.orderDate, 1762253333685);
  assert.equal(first.grossMinor, 70000);
  assert.equal(first.totalPriceMinor, 63000);
  assert.equal(first.lines[0].quantity, 2);
  assert.equal(first.lines[0].unitNetMinor, 31500);
  assert.equal(first.lines[0].sellerRevenueUnitMinor, 31500);
  assert.equal(first.lines[0].commissionRateBp, 1300);
  assert.equal(first.lines[0].status, 'Delivered');
});

test('Trendyol-funded discount does not reduce seller revenue', () => {
  const order = parseOrder(fixture.content[1]);
  assert.equal(order.lines[0].unitNetMinor, 42500);
  assert.equal(order.lines[0].unitTyDiscountMinor, 7500);
  assert.equal(order.lines[0].sellerRevenueUnitMinor, 50000);
  assert.equal(order.statusMapped, 'cancelled');
});

test('missing lines or package ids are skipped instead of invented', () => {
  assert.equal(parseOrder({ shipmentPackageId: 1, lines: [] }), null);
  assert.equal(parseOrder({ orderNumber: 'x', lines: [{ quantity: 1 }] }), null);
  assert.equal(parseOrder(null), null);
  const withMissingLineId = parseOrder({
    shipmentPackageId: 2,
    shipmentPackageStatus: 'Created',
    lines: [{ quantity: 1, barcode: 'b', lineGrossAmount: 10 }],
  });
  assert.equal(withMissingLineId.lines[0].lineId, 'line-0');
  assert.equal(withMissingLineId.lines[0].commissionRateBp, 0);
});

test('stream URL, path and query follow the documented shape', () => {
  assert.equal(streamPath('1234'), '/integration/order/sellers/1234/orders/stream');
  assert.throws(() => streamPath('12/../x'), /seller_id/);
  const query = streamQuery({ start: 1000.9, end: 2000.2, cursor: 'opaque', size: 999 });
  assert.deepEqual(query, {
    lastModifiedStartDate: 1000,
    lastModifiedEndDate: 2000,
    size: 200,
    nextCursor: 'opaque',
  });
  assert.equal(streamQuery({ start: 1, end: 2 }).nextCursor, undefined);
});

test('validation maps 200, 401, 429 and network errors to friendly reasons', async () => {
  const make = (status) => createTrendyolAdapter({
    fetchImpl: async () => new Response(status === 200 ? JSON.stringify(fixture) : '{}', { status }),
  });
  assert.equal((await make(200).validate({ sellerId: '1', apiKey: 'k', apiSecret: 's' })).reason, 'valid');
  assert.equal((await make(401).validate({ sellerId: '1', apiKey: 'k', apiSecret: 's' })).reason, 'invalid_credentials');
  assert.equal((await make(403).validate({ sellerId: '1', apiKey: 'k', apiSecret: 's' })).reason, 'invalid_credentials');
  assert.equal((await make(429).validate({ sellerId: '1', apiKey: 'k', apiSecret: 's' })).reason, 'rate_limited');
  assert.equal((await make(500).validate({ sellerId: '1', apiKey: 'k', apiSecret: 's' })).reason, 'service_error');

  const offline = createTrendyolAdapter({
    fetchImpl: async () => { throw new Error('offline'); },
  });
  const result = await offline.validate({ sellerId: '1', apiKey: 'k', apiSecret: 's' });
  assert.equal(result.reason, 'network_error');
});

test('sync page maps 401, 403 and 429 to stable retry reasons', async () => {
  const make = (status) => createTrendyolAdapter({
    fetchImpl: async () => new Response('{}', { status }),
  }).page({ sellerId: '1', apiKey: 'k', apiSecret: 's', environment: 'prod' },
    { start: NOW - 60_000, end: NOW, size: 1 });
  assert.equal((await make(401)).error, 'invalid_credentials');
  assert.equal((await make(403)).error, 'invalid_credentials');
  assert.equal((await make(429)).error, 'rate_limited');
  assert.equal((await make(500)).error, 'service_error');
});

test('adapter rejects non-GET methods and unknown hosts', async () => {
  assert.equal(assertGet('GET'), 'GET');
  assert.throws(() => assertGet('POST'), /method/);
  assert.throws(() => assertAllowedHost('evil.example'), /host/);
  assert.throws(() => assertSafePath('/integration/../x'), /path/);
  await assert.rejects(() => marketplaceGet({ host: 'evil.example', path: '/integration/x', sellerId: '1', apiKey: 'k', apiSecret: 's' }), /host/);
});

test('marketplace request sends Basic auth, User-Agent and no redirects', async () => {
  let seen = null;
  const result = await marketplaceGet({
    host: 'apigw.trendyol.com',
    path: '/integration/order/sellers/1234/orders/stream',
    query: { size: 1 },
    sellerId: '1234',
    apiKey: 'key',
    apiSecret: 'secret',
    fetchImpl: async (url, init) => {
      seen = { url, init };
      return new Response('{"hasMore":false,"content":[]}', { status: 200 });
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.init.method, 'GET');
  assert.equal(seen.init.redirect, 'manual');
  assert.equal(seen.init.headers['user-agent'], '1234 - SelfIntegration');
  assert.equal(seen.init.headers.authorization, `Basic ${btoa('key:secret')}`);
  assert.match(seen.url, /^https:\/\/apigw\.trendyol\.com\/integration\/order\/sellers\/1234\/orders\/stream\?size=1$/);
});

test('429 retries with backoff and then succeeds; 401 does not retry', async () => {
  const waits = [];
  let calls = 0;
  const response = await marketplaceGet({
    host: 'apigw.trendyol.com',
    path: '/integration/order/sellers/1234/orders/stream',
    sellerId: '1234',
    apiKey: 'k',
    apiSecret: 's',
    random: () => 0.5,
    wait: async (ms) => waits.push(ms),
    fetchImpl: async () => {
      calls += 1;
      return calls === 1 ? new Response('{}', { status: 429, headers: { 'retry-after': '1' } }) : new Response('{}', { status: 200 });
    },
  });
  assert.equal(response.ok, true);
  assert.equal(calls, 2);
  assert.equal(waits[0], 1000);

  let authCalls = 0;
  const denied = await marketplaceGet({
    host: 'stageapigw.trendyol.com',
    path: '/integration/order/sellers/1234/orders/stream',
    sellerId: '1234',
    apiKey: 'k',
    apiSecret: 's',
    wait: async () => {},
    fetchImpl: async () => { authCalls += 1; return new Response('{}', { status: 401 }); },
  });
  assert.equal(denied.status, 401);
  assert.equal(authCalls, 1);
});

test('backoff is bounded and jittered', () => {
  assert.equal(backoffMs(0, { base: 400, random: () => 0 }), 200);
  assert.equal(backoffMs(5, { base: 400, cap: 15000, random: () => 0.5 }), 9600);
  assert.ok(backoffMs(20, { cap: 15000, random: () => 1 }) <= 15000);
  assert.match(buildUrl({ host: 'apigw.trendyol.com', path: '/integration/x', query: { a: 1 } }).toString(), /a=1/);
});
