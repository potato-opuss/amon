import { DEFAULT_LOW_STOCK, LIMITS } from './config.js';
import { parseDecimal } from './numbers.js';

export const BULK_FIELDS = Object.freeze([
  { key: 'name', labelKey: 'field.name', kind: 'text', required: true },
  { key: 'category', labelKey: 'field.category', kind: 'text' },
  { key: 'price', labelKey: 'field.price', kind: 'money', required: true },
  { key: 'cost', labelKey: 'field.cost', kind: 'money', required: true },
  { key: 'commission', labelKey: 'field.commission', kind: 'percent' },
  { key: 'shipping', labelKey: 'field.shipping', kind: 'money' },
  { key: 'other', labelKey: 'field.other', kind: 'money' },
  { key: 'ad', labelKey: 'field.ad', kind: 'money' },
  { key: 'returnRate', labelKey: 'field.returnRate', kind: 'percent' },
  { key: 'units', labelKey: 'field.units', kind: 'integer' },
  { key: 'stock', labelKey: 'field.stock', kind: 'stock' },
  { key: 'lowStockAt', labelKey: 'field.lowStockAt', kind: 'integer' },
  { key: 'note', labelKey: 'field.note', kind: 'text' },
]);

const ALIASES = {
  name: ['name', 'product', 'productname', 'urun', 'urunadi', 'ürün', 'ürünadı', 'title', 'baslik', 'başlık'],
  category: ['category', 'kategori', 'group', 'grup'],
  price: ['price', 'saleprice', 'fiyat', 'satis', 'satış', 'satis fiyati', 'satış fiyatı'],
  cost: ['cost', 'maliyet', 'urunmaliyeti', 'ürünmaliyeti', 'unitcost'],
  commission: ['commission', 'commissionpercent', 'commission percent', 'commission_percent', 'komisyon', 'komisyon orani', 'komisyon oranı'],
  shipping: ['shipping', 'kargo', 'shippingcost', 'kargoucreti', 'kargo ücreti'],
  other: ['other', 'diger', 'diğer', 'othercost', 'diger giderler', 'diğer giderler'],
  ad: ['ad', 'ads', 'adspend', 'reklam', 'reklam gideri'],
  returnRate: ['return', 'returns', 'returnrate', 'return rate', 'return_percent', 'returnpercent', 'iade', 'iadeorani', 'iade oranı'],
  units: ['units', 'unitssold', 'adet', 'satisadedi', 'satış adedi', 'satilan', 'satılan'],
  stock: ['stock', 'stok', 'stokadedi', 'stok adedi', 'inventory'],
  lowStockAt: ['lowstock', 'lowstockat', 'low stock at', 'low_stock_at', 'azstok', 'az stok', 'stokesigi', 'stok eşiği'],
  note: ['note', 'notes', 'not', 'aciklama', 'açıklama'],
};

function normalizeHeader(value) {
  return String(value ?? '')
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const HEADER_LOOKUP = new Map();
for (const field of BULK_FIELDS) {
  for (const alias of ALIASES[field.key] || []) {
    HEADER_LOOKUP.set(normalizeHeader(alias), field.key);
  }
}

export function looksLikeHeader(rows) {
  const first = rows[0] || [];
  const matches = first.filter((cell) => HEADER_LOOKUP.has(normalizeHeader(cell))).length;
  return matches >= 2;
}

export function autoMapping(rows, hasHeader) {
  const width = Math.max(0, ...rows.map((row) => row.length));
  const mapping = Array(width).fill(null);
  if (hasHeader) {
    (rows[0] || []).forEach((cell, index) => {
      const key = HEADER_LOOKUP.get(normalizeHeader(cell));
      if (key && !mapping.includes(key)) mapping[index] = key;
    });
    return mapping;
  }
  const positional = ['name', 'price', 'cost', 'commission', 'shipping', 'units'];
  positional.forEach((key, index) => {
    if (index < width) mapping[index] = key;
  });
  return mapping;
}

function percentFromCell(value, language = null) {
  let text = String(value ?? '').trim().replace(/\s/g, '');
  if (!text) return 0;
  const hasPercent = text.endsWith('%');
  if (hasPercent) text = text.slice(0, -1);
  const parsed = parseDecimal(text, language);
  if (!Number.isFinite(parsed)) return NaN;
  // Accept both spreadsheet percent points (18) and fractional rates (0.18).
  return hasPercent || Math.abs(parsed) > 1 ? parsed / 100 : parsed;
}

function integerFromCell(value, fallback = 0, language = null) {
  const text = String(value ?? '').trim();
  if (!text) return fallback;
  const parsed = parseDecimal(text, language);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return NaN;
  return parsed;
}

function textFromCell(value, maxLength) {
  return String(value ?? '').trim().slice(0, maxLength);
}

function parseRow(cells, mapping, language = null) {
  const values = Object.fromEntries(BULK_FIELDS.map((field) => [field.key, '']));
  mapping.forEach((key, index) => {
    if (key) values[key] = cells[index] ?? '';
  });

  const errors = [];
  const name = textFromCell(values.name, LIMITS.maxNameLength);
  if (!name) errors.push('bulk.reason.nameRequired');

  const category = textFromCell(values.category, 80);
  const note = textFromCell(values.note, LIMITS.maxNoteLength);

  const price = parseDecimal(String(values.price ?? '').trim(), language);
  if (!Number.isFinite(price)) errors.push('bulk.reason.invalidNumber');
  else if (price <= 0) errors.push('bulk.reason.notPositive');

  const cost = parseDecimal(String(values.cost ?? '').trim(), language);
  if (!Number.isFinite(cost)) errors.push('bulk.reason.invalidNumber');
  else if (cost < 0) errors.push('bulk.reason.negativeNumber');

  const moneyFields = ['shipping', 'other', 'ad'];
  const money = {};
  for (const key of moneyFields) {
    const raw = String(values[key] ?? '').trim();
    const parsed = raw ? parseDecimal(raw, language) : 0;
    if (!Number.isFinite(parsed)) errors.push('bulk.reason.invalidNumber');
    else if (parsed < 0) errors.push('bulk.reason.negativeNumber');
    else money[key] = parsed;
  }

  const commission = percentFromCell(values.commission, language);
  if (!Number.isFinite(commission) || commission < 0 || commission > 1) {
    errors.push('bulk.reason.outOfRange');
  }
  const returnRate = percentFromCell(values.returnRate, language);
  if (!Number.isFinite(returnRate) || returnRate < 0 || returnRate > 1) {
    errors.push('bulk.reason.outOfRange');
  }

  const units = integerFromCell(values.units, 0, language);
  if (!Number.isFinite(units) || units < 0) errors.push('bulk.reason.notInteger');
  const lowStockRaw = String(values.lowStockAt ?? '').trim();
  const lowStockAt = lowStockRaw ? integerFromCell(lowStockRaw, DEFAULT_LOW_STOCK, language) : DEFAULT_LOW_STOCK;
  if (!Number.isFinite(lowStockAt) || lowStockAt < 0) errors.push('bulk.reason.notInteger');
  const stockRaw = String(values.stock ?? '').trim();
  const stock = stockRaw ? integerFromCell(stockRaw, null, language) : null;
  if (stockRaw && (!Number.isFinite(stock) || stock < 0)) errors.push('bulk.reason.notInteger');

  return {
    errors: [...new Set(errors)],
    payload: {
      name,
      category,
      price: Number.isFinite(price) ? price : 0,
      cost: Number.isFinite(cost) ? cost : 0,
      commission: Number.isFinite(commission) ? commission : 0,
      shipping: money.shipping ?? 0,
      other: money.other ?? 0,
      ad: money.ad ?? 0,
      returnRate: Number.isFinite(returnRate) ? returnRate : 0,
      units: Number.isFinite(units) ? units : 0,
      stock: Number.isFinite(stock) ? stock : null,
      lowStockAt: Number.isFinite(lowStockAt) ? lowStockAt : DEFAULT_LOW_STOCK,
      note,
    },
  };
}

export function mapRows(rows, mapping, { hasHeader = true, language = null } = {}) {
  const used = mapping.filter(Boolean);
  if (new Set(used).size !== used.length) return { ok: false, error: 'bulk.duplicateMapping' };
  for (const field of BULK_FIELDS.filter((item) => item.required)) {
    if (!mapping.includes(field.key)) return { ok: false, error: 'bulk.mappingRequired' };
  }

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const mapped = dataRows.slice(0, 1000).map((cells, index) => {
    const parsed = parseRow(cells, mapping, language);
    return {
      number: index + (hasHeader ? 2 : 1),
      ...parsed,
      valid: parsed.errors.length === 0,
    };
  });
  const valid = mapped.filter((row) => row.valid);
  const invalid = mapped.filter((row) => !row.valid);
  return { ok: true, rows: mapped, valid, invalid };
}
