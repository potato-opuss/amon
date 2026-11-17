import { LOCALES } from './config.js';

export function localeFor(language) {
  return LOCALES[language] || LOCALES.tr;
}

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function formatMoney(value, currency, language) {
  const amount = finite(value);
  try {
    return new Intl.NumberFormat(localeFor(language), {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(Object.is(amount, -0) ? 0 : amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export function formatNumber(value, language, maximumFractionDigits = 0) {
  const amount = finite(value);
  try {
    return new Intl.NumberFormat(localeFor(language), {
      maximumFractionDigits,
    }).format(Object.is(amount, -0) ? 0 : amount);
  } catch {
    return String(amount);
  }
}

/**
 * Formats an editable form value without group separators, so saving an
 * unchanged field never changes its meaning (for example 1.499 in Turkish).
 */
export function formatEditableNumber(value, language, maximumFractionDigits = 2) {
  const amount = finite(value);
  try {
    return new Intl.NumberFormat(localeFor(language), {
      useGrouping: false,
      maximumFractionDigits,
    }).format(Object.is(amount, -0) ? 0 : amount);
  } catch {
    return String(amount);
  }
}

export function formatPercent(value, language, maximumFractionDigits = 1) {
  const amount = finite(value);
  try {
    return new Intl.NumberFormat(localeFor(language), {
      style: 'percent',
      maximumFractionDigits,
    }).format(Object.is(amount, -0) ? 0 : amount);
  } catch {
    return `${(amount * 100).toFixed(maximumFractionDigits)}%`;
  }
}

export function formatPercentField(value, language) {
  return formatNumber(finite(value) * 100, language, 2);
}

export function formatDate(value, language, options = { dateStyle: 'medium' }) {
  const date = toDate(value);
  if (!date) return '';
  try {
    return new Intl.DateTimeFormat(localeFor(language), options).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatShortDate(value, language) {
  return formatDate(value, language, { day: 'numeric', month: 'short' });
}

export function formatWeekday(value, language) {
  return formatDate(value, language, { weekday: 'short' });
}

export function formatMonth(value, language) {
  return formatDate(value, language, { month: 'long', year: 'numeric' });
}

export function formatDateTime(value, language) {
  return formatDate(value, language, { dateStyle: 'medium', timeStyle: 'short' });
}

export function toDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function todayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(date, offset) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + offset);
  return next;
}

export function dateKeysBack(count, end = new Date()) {
  const keys = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    keys.push(todayKey(addDays(end, -offset)));
  }
  return keys;
}

export function currencyName(code, language) {
  try {
    return new Intl.DisplayNames([localeFor(language)], { type: 'currency' }).of(code) || code;
  } catch {
    return code;
  }
}

export function languageName(code, language) {
  try {
    return new Intl.DisplayNames([localeFor(language)], { type: 'language' }).of(code) || code;
  } catch {
    return code;
  }
}
