/**
 * Every live request goes to this same origin. `connect-src 'self'` stays
 * true, and credentials are carried only by the HttpOnly session cookie.
 */
export class ApiError extends Error {
  constructor(status, code) {
    super(code || `http_${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = code || 'generic';
  }
}

export async function api(path, { method = 'GET', body = null, signal = null } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === null ? {} : { 'content-type': 'application/json' },
      body: body === null ? undefined : JSON.stringify(body),
      signal,
    });
  } catch {
    throw new ApiError(0, 'network');
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw new ApiError(response.status, data?.error || 'generic');
  }
  return data;
}

export function query(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params || {})) {
    if (value !== null && value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
