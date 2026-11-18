import { authenticate, loginWithCode, logout, sessionCookie, clearSessionCookie } from '../auth.js';
import { assertSameOrigin, clientIp, HttpError, json, readJson } from '../http.js';
import { entitlements } from '../plans.js';

function publicUser(user) {
  return {
    id: user.id,
    username: user.telegram_username || null,
    locale: user.locale,
    plan: user.plan,
    trialEndsAt: user.trial_ends_at,
    quietStart: user.quiet_start,
    quietEnd: user.quiet_end,
    alertsMuted: Boolean(user.alerts_muted),
    createdAt: user.created_at,
    entitlements: entitlements(user),
  };
}

export const authRoutes = [
  {
    method: 'POST',
    path: /^\/api\/auth\/login$/,
    public: true,
    async handler({ request, env, url }) {
      assertSameOrigin(request);
      const body = await readJson(request, 2048);
      const result = await loginWithCode(env, {
        code: body.code,
        ip: clientIp(request),
      });
      return json({ authenticated: true, user: publicUser(result.user) }, 200, {
        'set-cookie': sessionCookie(result.token, url),
      });
    },
  },
  {
    method: 'GET',
    path: /^\/api\/auth\/session$/,
    public: true,
    async handler({ env, request }) {
      const auth = await authenticate(env, request);
      if (!auth) return json({ authenticated: false });
      return json({ authenticated: true, user: publicUser(auth.user) });
    },
  },
  {
    method: 'POST',
    path: /^\/api\/auth\/logout$/,
    public: false,
    async handler({ request, env, url, auth }) {
      assertSameOrigin(request);
      if (!auth) throw new HttpError(401, 'login_required');
      await logout(env, auth.sessionHash);
      return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie(url) });
    },
  },
];
