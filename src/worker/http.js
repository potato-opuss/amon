export class HttpError extends Error {
  constructor(status, code, message = code, extra = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const BASE_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
};

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...BASE_HEADERS, ...headers },
  });
}

export function errorResponse(error) {
  if (error instanceof HttpError) {
    return json({ error: error.code, ...(error.extra || {}) }, error.status);
  }
  return json({ error: 'server_error' }, 500);
}

export async function readJson(request, maxBytes = 16 * 1024) {
  const type = request.headers.get('content-type') || '';
  if (!type.toLowerCase().includes('application/json')) {
    throw new HttpError(415, 'json_required');
  }
  const length = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(length) && length > maxBytes) throw new HttpError(413, 'too_large');
  const text = await readCappedText(request, maxBytes);
  if (!text.trim()) throw new HttpError(400, 'invalid_json');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'invalid_json');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError(400, 'invalid_json');
  }
  return parsed;
}

/**
 * Read a request body with a hard byte cap. Content-Length is a hint, never a
 * guarantee, so the stream itself is counted. This prevents a chunked upload
 * from buffering an unbounded body in Worker memory.
 */
export async function readCappedText(request, maxBytes = 16 * 1024) {
  if (!request.body || typeof request.body.getReader !== 'function') {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      throw new HttpError(413, 'too_large');
    }
    return text;
  }
  const reader = request.body.getReader();
  const chunks = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new HttpError(413, 'too_large');
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The stream may already be closed or cancelled.
    }
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export function getCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      try {
        return decodeURIComponent(rest.join('='));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function isLocalHost(url) {
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
}

export function cookie(name, value, {
  url, maxAge = 0, httpOnly = true, sameSite = 'Strict', path = '/',
} = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, `SameSite=${sameSite}`];
  if (httpOnly) parts.push('HttpOnly');
  if (url && url.protocol === 'https:' && !isLocalHost(url)) parts.push('Secure');
  if (maxAge > 0) parts.push(`Max-Age=${Math.trunc(maxAge)}`);
  else parts.push('Max-Age=0');
  return parts.join('; ');
}

/**
 * CSRF defence: state-changing routes must come from the exact same origin.
 * SameSite=Strict cookies are the second layer. Webhooks use their own secret.
 */
export function assertSameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) throw new HttpError(403, 'origin_required');
  let expected;
  try {
    expected = new URL(request.url);
  } catch {
    throw new HttpError(403, 'origin_invalid');
  }
  if (origin !== `${expected.protocol}//${expected.host}`) {
    throw new HttpError(403, 'origin_invalid');
  }
}

export function clientIp(request) {
  return request.headers.get('cf-connecting-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || '0.0.0.0';
}

export function methodNotAllowed() {
  return new HttpError(405, 'method_not_allowed');
}
