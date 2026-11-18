const ALLOWED_HOSTS = new Set(['apigw.trendyol.com', 'stageapigw.trendyol.com']);
const PATH_PATTERN = /^\/integration\/[A-Za-z0-9/_-]+$/;

export class MarketplaceError extends Error {
  constructor(code, status = 0, extra = {}) {
    super(code);
    this.code = code;
    this.status = status;
    this.extra = extra;
  }
}

function base64(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function assertGet(method) {
  const normalized = String(method || 'GET').toUpperCase();
  if (normalized !== 'GET') throw new MarketplaceError('method_not_allowed', 405);
  return normalized;
}

export function assertAllowedHost(host) {
  if (!ALLOWED_HOSTS.has(String(host || ''))) {
    throw new MarketplaceError('host_not_allowed', 400);
  }
  return host;
}

export function assertSafePath(path) {
  const value = String(path || '');
  if (!PATH_PATTERN.test(value) || value.includes('..') || value.includes('//')) {
    throw new MarketplaceError('path_not_allowed', 400);
  }
  return value;
}

export function buildUrl({ host, path, query = {} }) {
  const url = new URL(`https://${assertAllowedHost(host)}${assertSafePath(path)}`);
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === '') continue;
    url.searchParams.set(key, String(value));
  }
  return url;
}

export function backoffMs(attempt, { base = 400, cap = 15000, random = Math.random } = {}) {
  const ceiling = Math.min(cap, base * 2 ** Math.max(0, attempt));
  return Math.round(ceiling / 2 + random() * (ceiling / 2));
}

function retryAfterMs(headers) {
  const raw = headers?.get?.('retry-after');
  if (raw) {
    const seconds = Number(raw);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(15000, seconds * 1000);
    const date = Date.parse(raw);
    if (Number.isFinite(date)) return Math.min(15000, Math.max(0, date - Date.now()));
  }
  return 0;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The only outbound marketplace request path. GET-only, fixed host allowlist,
 * no user-supplied URL, no redirects followed, short timeout. Never log the
 * Authorization header or credential values.
 */
export async function marketplaceGet({
  host,
  path,
  query = {},
  sellerId,
  apiKey,
  apiSecret,
  fetchImpl = fetch,
  method = 'GET',
  timeoutMs = 10000,
  attempts = 2,
  wait = sleep,
  random = Math.random,
} = {}) {
  assertGet(method);
  if (!sellerId || !/^\d{1,20}$/.test(String(sellerId))) {
    throw new MarketplaceError('seller_id_invalid', 400);
  }
  if (!apiKey || !apiSecret) throw new MarketplaceError('credentials_missing', 400);
  const url = buildUrl({ host, path, query });
  const headers = {
    authorization: `Basic ${base64(`${apiKey}:${apiSecret}`)}`,
    'user-agent': `${sellerId} - SelfIntegration`,
    accept: 'application/json',
  };

  let lastError = null;
  for (let attempt = 0; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url.toString(), {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
      const status = Number(response.status);
      if (status === 429) {
        lastError = new MarketplaceError('rate_limited', 429);
        if (attempt < attempts) {
          await wait(retryAfterMs(response.headers) || backoffMs(attempt, { random }));
          continue;
        }
        return { status, ok: false, data: null, error: lastError };
      }
      let data = null;
      if (status >= 200 && status < 300) {
        try {
          data = await response.json();
        } catch {
          throw new MarketplaceError('invalid_response', status);
        }
      }
      return { status, ok: status >= 200 && status < 300, data, error: null };
    } catch (error) {
      lastError = error instanceof MarketplaceError
        ? error
        : new MarketplaceError('network_error', 0);
      if (attempt >= attempts) break;
      await wait(backoffMs(attempt, { random }));
    } finally {
      clearTimeout(timer);
    }
  }
  return { status: 0, ok: false, data: null, error: lastError };
}

export { ALLOWED_HOSTS };
