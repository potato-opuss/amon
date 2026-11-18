import { first, run } from './db.js';

/**
 * Fixed-window counter in D1. Keys are already scoped and never contain raw
 * addresses: callers hash IPs before they get here.
 */
export async function take(db, key, limit, windowMs, at = Date.now()) {
  const windowStart = Math.floor(at / windowMs) * windowMs;
  const row = await first(db, `INSERT INTO rate_limits (key, window_start, count)
    VALUES (?, ?, 1)
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.window_start = excluded.window_start
        THEN rate_limits.count + 1 ELSE 1 END,
      window_start = excluded.window_start
    RETURNING count, window_start`, [key, windowStart]);
  const count = Number(row?.count || 1);
  const start = Number(row?.window_start || windowStart);
  return {
    ok: count <= limit,
    remaining: Math.max(0, limit - count),
    resetAt: start + windowMs,
  };
}

export async function prune(db, before = Date.now() - 24 * 60 * 60 * 1000) {
  await run(db, 'DELETE FROM rate_limits WHERE window_start < ?', [before]);
}
