import {
  commissionRateBp, mapStatus, toMinor,
} from '../../../public/js/live/profit-engine.js';
import {
  marketplaceGet, MarketplaceError,
} from './client.js';

export const TRENDYOL_HOSTS = Object.freeze({
  prod: 'apigw.trendyol.com',
  stage: 'stageapigw.trendyol.com',
});

export const PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;
export const STREAM_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

const ALLOWED_ENVIRONMENTS = new Set(['prod', 'stage']);

function hostFor(environment) {
  return TRENDYOL_HOSTS[environment === 'stage' ? 'stage' : 'prod'];
}

export function streamPath(sellerId) {
  const id = String(sellerId || '');
  if (!/^\d{1,20}$/.test(id)) throw new MarketplaceError('seller_id_invalid', 400);
  return `/integration/order/sellers/${id}/orders/stream`;
}

export function streamQuery({ start, end, cursor, size = PAGE_SIZE }) {
  const query = {
    lastModifiedStartDate: Math.trunc(start),
    lastModifiedEndDate: Math.trunc(end),
    size: Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(size))),
  };
  if (cursor) query.nextCursor = String(cursor).slice(0, 512);
  return query;
}

function validDate(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 && number < 4_102_444_800_000 ? number : null;
}

export function parseLine(raw, index, packageStatus) {
  if (!raw || typeof raw !== 'object') return null;
  const quantity = Math.max(1, Math.min(100000, Math.trunc(Number(raw.quantity) || 1)));
  const gross = toMinor(raw.lineGrossAmount) ?? 0;
  const sellerDiscount = toMinor(raw.lineSellerDiscount) ?? 0;
  const tyDiscount = toMinor(raw.lineTyDiscount) ?? 0;
  const net = toMinor(raw.lineUnitPrice)
    ?? Math.max(0, gross - sellerDiscount - tyDiscount);
  const sellerRevenueUnit = Math.max(0, net + tyDiscount);
  const lineId = raw.lineId !== undefined && raw.lineId !== null
    ? String(raw.lineId)
    : `line-${index}`;
  return {
    lineId,
    barcode: raw.barcode ? String(raw.barcode).slice(0, 64) : null,
    sku: raw.stockCode ? String(raw.stockCode).slice(0, 120) : null,
    name: String(raw.productName || raw.barcode || 'Product').slice(0, 200),
    quantity,
    unitGrossMinor: Math.max(0, gross),
    unitSellerDiscountMinor: Math.max(0, sellerDiscount),
    unitTyDiscountMinor: Math.max(0, tyDiscount),
    unitNetMinor: Math.max(0, net),
    sellerRevenueUnitMinor: sellerRevenueUnit,
    commissionRateBp: commissionRateBp(raw.commission),
    status: raw.orderLineItemStatusName || raw.status || packageStatus || null,
  };
}

/** Keep only the fields profit needs. Never copy customer or address data. */
export function parseOrder(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const packageId = raw.shipmentPackageId;
  if (packageId === undefined || packageId === null || packageId === '') return null;
  const status = raw.shipmentPackageStatus || raw.status || null;
  const lines = (Array.isArray(raw.lines) ? raw.lines : [])
    .map((line, index) => parseLine(line, index, status))
    .filter(Boolean);
  if (!lines.length) return null;
  return {
    packageId: String(packageId),
    orderNumber: raw.orderNumber ? String(raw.orderNumber).slice(0, 64) : null,
    status: status ? String(status).slice(0, 32) : null,
    statusMapped: mapStatus(status),
    orderDate: validDate(raw.orderDate) || validDate(raw.lastModifiedDate),
    lastModifiedAt: validDate(raw.lastModifiedDate) || validDate(raw.orderDate),
    grossMinor: Math.max(0, toMinor(raw.packageGrossAmount) ?? 0),
    sellerDiscountMinor: Math.max(0, toMinor(raw.packageSellerDiscount) ?? 0),
    tyDiscountMinor: Math.max(0, toMinor(raw.packageTyDiscount) ?? 0),
    totalPriceMinor: Math.max(0, toMinor(raw.packageTotalPrice) ?? 0),
    lines,
  };
}

export function parseOrders(payload) {
  const content = Array.isArray(payload?.content) ? payload.content : [];
  const orders = content.map(parseOrder).filter(Boolean);
  return {
    hasMore: Boolean(payload?.hasMore),
    nextCursor: payload?.nextCursor ? String(payload.nextCursor).slice(0, 512) : null,
    orders,
    received: content.length,
  };
}

export function createTrendyolAdapter({ fetchImpl = fetch, now = Date.now } = {}) {
  async function page(credentials, params) {
    const environment = ALLOWED_ENVIRONMENTS.has(credentials.environment)
      ? credentials.environment : 'prod';
    const response = await marketplaceGet({
      host: hostFor(environment),
      path: streamPath(credentials.sellerId),
      query: streamQuery(params),
      sellerId: credentials.sellerId,
      apiKey: credentials.apiKey,
      apiSecret: credentials.apiSecret,
      fetchImpl,
    });
    if (response.ok) return { ...parseOrders(response.data), status: 200 };
    return {
      hasMore: false,
      nextCursor: null,
      orders: [],
      received: 0,
      status: response.status,
      error: response.error?.code
        || (response.status === 401 || response.status === 403 ? 'invalid_credentials'
          : response.status === 429 ? 'rate_limited' : 'service_error'),
    };
  }

  async function validate(credentials) {
    const end = now();
    const result = await page(credentials, { start: end - 24 * 60 * 60 * 1000, end, size: 1 });
    if (result.status === 200) return { ok: true, reason: 'valid' };
    if (result.status === 401 || result.status === 403) {
      return { ok: false, reason: 'invalid_credentials' };
    }
    if (result.status === 429) return { ok: false, reason: 'rate_limited' };
    if (result.status === 0) return { ok: false, reason: 'network_error' };
    return { ok: false, reason: 'service_error', status: result.status };
  }

  return { page, validate };
}
