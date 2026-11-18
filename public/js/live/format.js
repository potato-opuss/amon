/**
 * Live money is always an integer number of kuruş. Nothing here rounds,
 * converts or guesses a currency: the marketplace settles in TRY.
 */
const LOCALES = { tr: 'tr-TR', en: 'en-US' };

export function localeOf(language) {
  return LOCALES[language] || LOCALES.tr;
}

export function formatMinor(minor, language = 'tr', { sign = false } = {}) {
  const value = Number(minor);
  const amount = Number.isFinite(value) ? value / 100 : 0;
  try {
    return new Intl.NumberFormat(localeOf(language), {
      style: 'currency',
      currency: 'TRY',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      ...(sign ? { signDisplay: 'exceptZero' } : {}),
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ₺`;
  }
}

export function formatCount(value, language = 'tr') {
  return new Intl.NumberFormat(localeOf(language)).format(Number(value) || 0);
}

export function formatDay(value, language = 'tr', options = {}) {
  const date = new Date(Number(value));
  if (!Number.isFinite(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(localeOf(language), {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Europe/Istanbul',
      ...options,
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function formatIsoDay(value, language = 'tr') {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00+03:00`);
  if (!Number.isFinite(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(localeOf(language), {
      day: 'numeric', month: 'short', timeZone: 'Europe/Istanbul',
    }).format(date);
  } catch {
    return value;
  }
}

export function majorFromMinor(minor) {
  if (minor === null || minor === undefined) return '';
  const value = Number(minor);
  if (!Number.isFinite(value)) return '';
  return (value / 100).toFixed(2);
}

/** Parse a major-unit text field into integer minor units. */
export function toMinor(text, { allowEmpty = false } = {}) {
  const clean = String(text ?? '').trim().replace(',', '.');
  if (!clean) return allowEmpty ? null : 0;
  const value = Number(clean);
  if (!Number.isFinite(value) || value < 0) return undefined;
  return Math.round(value * 100);
}
