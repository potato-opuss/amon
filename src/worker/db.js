export class DbConfigError extends Error {
  constructor(message = 'database not configured') {
    super(message);
    this.code = 'backend_not_configured';
  }
}

export function hasDb(env) {
  return Boolean(env && env.DB && typeof env.DB.prepare === 'function');
}

export function requireDb(env) {
  if (!hasDb(env)) throw new DbConfigError();
  return env.DB;
}

export function now() {
  return Date.now();
}

export async function first(db, sql, params = []) {
  return db.prepare(sql).bind(...params).first();
}

export async function all(db, sql, params = []) {
  const result = await db.prepare(sql).bind(...params).all();
  return result?.results || [];
}

export async function run(db, sql, params = []) {
  const result = await db.prepare(sql).bind(...params).run();
  return {
    success: result?.success !== false,
    changes: Number(result?.meta?.changes || 0),
    lastRowId: Number(result?.meta?.last_row_id || 0),
  };
}

export async function batch(db, statements) {
  if (!statements.length) return [];
  return db.batch(statements);
}

export function statement(db, sql, params = []) {
  return db.prepare(sql).bind(...params);
}

export function uuid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Small typed helpers so routes never interpolate user values into SQL. */
export function text(value, max = 200) {
  if (value === null || value === undefined) return null;
  return String(value).trim().slice(0, max);
}

export function integer(value, { min = 0, max = Number.MAX_SAFE_INTEGER, fallback = 0 } = {}) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(number)));
}

export function boolInt(value) {
  return value ? 1 : 0;
}
