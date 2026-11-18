import { clientIp, assertSameOrigin, HttpError, json, readJson } from '../http.js';
import { hmacHex } from '../crypto.js';
import { take } from '../ratelimit.js';
import { connectStore, disconnectStore } from '../store-connect.js';
import { ownedStore, publicStore } from '../stores.js';
import { requireAccount } from '../user.js';

export const storeRoutes = [
  {
    method: 'POST',
    path: /^\/api\/stores\/connect$/,
    async handler({ request, env, auth }) {
      assertSameOrigin(request);
      const account = requireAccount(auth);
      const now = Date.now();
      const body = await readJson(request, 16 * 1024);
      const perUser = await take(env.DB, `connect:user:${account.id}`, 5, 10 * 60 * 1000, now);
      if (!perUser.ok) throw new HttpError(429, 'too_many_attempts');
      if (env.ENCRYPTION_KEY) {
        const ipHash = (await hmacHex(env.ENCRYPTION_KEY, `connect:${clientIp(request)}`)).slice(0, 24);
        const perIp = await take(env.DB, `connect:ip:${ipHash}`, 10, 10 * 60 * 1000, now);
        if (!perIp.ok) throw new HttpError(429, 'too_many_attempts');
      }
      const store = await connectStore(env, account, body, { now });
      return json({ store: publicStore(store) }, 201);
    },
  },
  {
    method: 'POST',
    path: /^\/api\/stores\/([0-9a-zA-Z-]+)\/disconnect$/,
    async handler({ request, env, auth, params }) {
      assertSameOrigin(request);
      const account = requireAccount(auth);
      const store = await ownedStore(env, account.id, params[0]);
      await disconnectStore(env, store.id);
      return json({ ok: true });
    },
  },
];
