import { entitlements } from './plans.js';
import { HttpError } from './http.js';

/** The only user shape that may be returned to the browser. */
export function publicUser(user) {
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

export function requireAccount(auth) {
  if (!auth?.user) throw new HttpError(401, 'login_required');
  return auth.user;
}
