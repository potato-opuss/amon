export const PLANS = Object.freeze(['free', 'pro', 'business']);
export const TRIAL_DAYS = 14;

const RANK = { free: 0, pro: 1, business: 2 };

export function isTrialActive(user, at = Date.now()) {
  return user?.plan === 'pro'
    && Number.isFinite(Number(user.trial_ends_at))
    && Number(user.trial_ends_at) > at;
}

/** Collapse stored plan + trial into the plan the user can actually use now. */
export function effectivePlan(user, at = Date.now()) {
  if (!user) return 'free';
  if (user.plan === 'business') return 'business';
  if (user.plan === 'pro') return isTrialActive(user, at) ? 'pro' : 'free';
  return 'free';
}

export function entitlements(user, at = Date.now()) {
  const plan = effectivePlan(user, at);
  const rank = RANK[plan] ?? 0;
  return {
    plan,
    trial: isTrialActive(user, at),
    trialEndsAt: user?.trial_ends_at ?? null,
    liveSync: rank >= RANK.pro,
    telegramAlerts: rank >= RANK.pro,
    maxStores: rank >= RANK.business ? 10 : 1,
    canMultipleStores: rank >= RANK.business,
  };
}

export function requireEntitlement(user, key, at = Date.now()) {
  return Boolean(entitlements(user, at)[key]);
}
