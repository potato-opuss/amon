const CURRENCY_MARKS = /[₺$€£]/g;

function validGrouping(text, groupingChar) {
  if (!text) return true;
  if (!groupingChar || !text.includes(groupingChar)) return /^\d+$/.test(text);
  const groups = text.split(groupingChar);
  return groups.every((group, index) =>
    index === 0 ? /^\d{1,3}$/.test(group) : /^\d{3}$/.test(group));
}

function looksGrouped(text, separator) {
  const groups = text.split(separator);
  return groups.length > 1
    && groups[0] !== '0'
    && groups.every((group, index) => (
      index === 0 ? /^\d{1,3}$/.test(group) : /^\d{3}$/.test(group)
    ));
}

/**
 * Parse a spreadsheet/user number. Accepts "12,5", "12.5", "1.234,56",
 * "1,234.56", currency marks and surrounding whitespace. Returns NaN for
 * anything else; callers decide whether NaN is acceptable.
 *
 * Pass the active language to disambiguate a single grouping separator:
 * "1.499" is 1499 in Turkish and 1.499 in English. Without a language the
 * parser keeps the neutral/source-data behaviour and treats one separator
 * as a decimal mark.
 */
export function parseDecimal(value, language = null) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (value === null || value === undefined) return NaN;

  let text = String(value).trim();
  if (!text) return NaN;
  text = text.replace(/\u00a0/g, '').replace(/\s+/g, '').replace(CURRENCY_MARKS, '');
  if (!text) return NaN;
  if (!/^[+-]?[.,]?\d[\d.,]*$/.test(text)) return NaN;

  let sign = 1;
  if (text[0] === '+' || text[0] === '-') {
    sign = text[0] === '-' ? -1 : 1;
    text = text.slice(1);
  }

  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  let decimalIndex = -1;
  let groupingChar = null;

  if (lastComma !== -1 && lastDot !== -1) {
    decimalIndex = Math.max(lastComma, lastDot);
    groupingChar = text[decimalIndex] === ',' ? '.' : ',';
  } else {
    const separator = lastComma !== -1 ? ',' : '.';
    const first = text.indexOf(separator);
    const last = text.lastIndexOf(separator);
    const decimalChar = language === 'tr' ? ',' : language === 'en' ? '.' : null;

    if (decimalChar && separator !== decimalChar && first === last && looksGrouped(text, separator)) {
      // A locale's grouping separator in a otherwise plain integer: 1.499 (tr).
      groupingChar = separator;
    } else if (first === last) {
      decimalIndex = last;
    } else {
      groupingChar = separator; // 1.234.567
    }
  }

  let integerPart = '';
  let fractionPart = '';
  if (decimalIndex === -1) {
    if (!validGrouping(text, groupingChar)) return NaN;
    integerPart = text.replace(/[.,]/g, '');
  } else {
    const rawInteger = text.slice(0, decimalIndex) || '0';
    fractionPart = text.slice(decimalIndex + 1);
    if (/[.,]/.test(fractionPart)) return NaN;
    if (!validGrouping(rawInteger, groupingChar)) return NaN;
    integerPart = rawInteger.replace(/[.,]/g, '') || '0';
  }

  const normalized = `${integerPart}${fractionPart ? `.${fractionPart}` : ''}`;
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return NaN;
  const result = sign * Number(normalized);
  return Number.isFinite(result) ? result : NaN;
}

/** Parse a percentage cell. "18" and "18%" become 0.18; "0.18" stays 0.18. */
export function parseRate(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return NaN;
    return Math.abs(value) > 1 ? value / 100 : value;
  }
  const text = String(value ?? '').trim();
  if (!text) return NaN;
  const hasPercent = text.endsWith('%');
  const parsed = parseDecimal(hasPercent ? text.slice(0, -1) : text);
  if (!Number.isFinite(parsed)) return NaN;
  return hasPercent || Math.abs(parsed) > 1 ? parsed / 100 : parsed;
}

/** Convert a UI percentage field such as "18,5" to the fraction 0.185. */
export function parsePercentField(value, language = null) {
  const parsed = parseDecimal(value, language);
  return Number.isFinite(parsed) ? parsed / 100 : NaN;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
