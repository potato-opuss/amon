import { batch, first, statement } from '../db.js';
import { assertSameOrigin, HttpError, json, readJson } from '../http.js';
import { clearSessionCookie as clearCookie } from '../auth.js';
import { publicUser, requireAccount } from '../user.js';

export const accountRoutes = [
  {
    method: 'GET',
    path: /^\/api\/account$/,
    async handler({ env, auth }) {
      const account = requireAccount(auth);
      const row = await first(env.DB, 'SELECT * FROM users WHERE id = ?', [account.id]);
      return json({ user: publicUser(row) });
    },
  },
  {
    method: 'PATCH',
    path: /^\/api\/account$/,
    async handler({ request, env, auth }) {
      assertSameOrigin(request);
      const account = requireAccount(auth);
      const body = await readJson(request, 4096);
      const patch = [];
      const params = [];
      if (body.locale !== undefined) {
        if (!['tr', 'en'].includes(body.locale)) throw new HttpError(400, 'locale_invalid');
        patch.push('locale = ?');
        params.push(body.locale);
      }
      for (const [key, field] of [['quietStart', 'quiet_start'], ['quietEnd', 'quiet_end']]) {
        if (body[key] === undefined) continue;
        const value = Number(body[key]);
        if (!Number.isInteger(value) || value < 0 || value > 23) {
          throw new HttpError(400, 'hour_invalid');
        }
        patch.push(`${field} = ?`);
        params.push(value);
      }
      if (body.alertsMuted !== undefined) {
        patch.push('alerts_muted = ?');
        params.push(body.alertsMuted ? 1 : 0);
      }
      if (!patch.length) throw new HttpError(400, 'nothing_to_update');
      patch.push('updated_at = ?');
      params.push(Date.now(), account.id);
      await statement(env.DB, `UPDATE users SET ${patch.join(', ')} WHERE id = ?`, params).run();
      const row = await first(env.DB, 'SELECT * FROM users WHERE id = ?', [account.id]);
      return json({ user: publicUser(row) });
    },
  },
  {
    method: 'DELETE',
    path: /^\/api\/account$/,
    async handler({ request, env, auth, url }) {
      assertSameOrigin(request);
      const account = requireAccount(auth);
      const body = await readJson(request, 2048);
      if (body.confirm !== true) throw new HttpError(400, 'confirm_required');
      const storeScope = 'SELECT id FROM stores WHERE user_id = ?';
      const orderScope = `SELECT id FROM orders WHERE store_id IN (${storeScope})`;
      const statements = [
        statement(env.DB, `DELETE FROM notifications WHERE user_id = ?
          OR store_id IN (${storeScope})`, [account.id, account.id]),
        statement(env.DB, `DELETE FROM order_lines WHERE order_id IN (${orderScope})`,
          [account.id]),
        statement(env.DB, `DELETE FROM orders WHERE store_id IN (${storeScope})`,
          [account.id]),
        statement(env.DB, `DELETE FROM products WHERE store_id IN (${storeScope})`,
          [account.id]),
        statement(env.DB, `DELETE FROM sync_state WHERE store_id IN (${storeScope})`,
          [account.id]),
        statement(env.DB, 'DELETE FROM stores WHERE user_id = ?', [account.id]),
        statement(env.DB, 'DELETE FROM rate_limits WHERE key = ? OR key = ?',
          [`connect:user:${account.id}`, `bot:${account.telegram_chat_id}`]),
        statement(env.DB, 'DELETE FROM sessions WHERE user_id = ?', [account.id]),
        statement(env.DB, 'DELETE FROM login_codes WHERE chat_id = ?', [account.telegram_chat_id]),
        statement(env.DB, 'DELETE FROM users WHERE id = ?', [account.id]),
      ];
      await batch(env.DB, statements);
      return json({ ok: true }, 200, { 'set-cookie': clearCookie(url) });
    },
  },
];
