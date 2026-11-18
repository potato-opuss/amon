/**
 * Europe/Istanbul time helpers. Turkey stays on UTC+3 all year, so day and
 * month boundaries are plain offsets from UTC. Every value here is an epoch
 * millisecond; formatting is left to the caller.
 */
export const ISTANBUL_OFFSET_MS = 3 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

export function startOfIstanbulDay(at = Date.now()) {
  return Math.floor((at + ISTANBUL_OFFSET_MS) / DAY_MS) * DAY_MS - ISTANBUL_OFFSET_MS;
}

export function startOfIstanbulMonth(at = Date.now()) {
  const shifted = new Date(at + ISTANBUL_OFFSET_MS);
  return Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), 1) - ISTANBUL_OFFSET_MS;
}

/** Weeks start on Monday, matching Turkish calendars. */
export function startOfIstanbulWeek(at = Date.now()) {
  const day = startOfIstanbulDay(at);
  const weekday = new Date(day + ISTANBUL_OFFSET_MS).getUTCDay();
  const sinceMonday = (weekday + 6) % 7;
  return day - sinceMonday * DAY_MS;
}

export function istanbulDayKey(at) {
  return new Date(Number(at) + ISTANBUL_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(at, days) {
  return Number(at) + Math.trunc(days) * DAY_MS;
}

/**
 * Boundaries used by the live dashboard. `week` and `month` start on their
 * calendar boundary; `last30` is a rolling 30-day window ending now.
 */
export function liveRanges(at = Date.now()) {
  const today = startOfIstanbulDay(at);
  const month = startOfIstanbulMonth(at);
  const week = startOfIstanbulWeek(at);
  return {
    now: at,
    today: { from: today, to: at },
    yesterday: { from: addDays(today, -1), to: today },
    week: { from: week, to: at },
    month: { from: month, to: at },
    last30: { from: addDays(today, -29), to: at },
    dayStart: today,
  };
}
