import {
  CURRENCIES, DEFAULT_LOW_STOCK, DEFAULT_SETTINGS, LANGUAGES, LIMITS, MODES,
  SCHEMA_VERSION, STORAGE_KEY, THEMES,
} from './config.js';
import { clamp, parseDecimal } from './numbers.js';

export class DataError extends Error {
  constructor(code, field = null) {
    super(`${code}${field ? `:${field}` : ''}`);
    this.name = 'DataError';
    this.code = code;
    this.field = field;
  }
}

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const now = () => new Date().toISOString();

export function createId() {
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // Fall through to the deterministic-enough local fallback.
  }
  const random = Math.random().toString(36).slice(2, 10);
  return `p_${Date.now().toString(36)}_${random}`;
}

export function createDefaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: {
      ...DEFAULT_SETTINGS,
      vat: { ...DEFAULT_SETTINGS.vat },
    },
    products: [],
    dailyLog: [],
  };
}

function numberOr(value, fallback = 0) {
  const parsed = parseDecimal(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function money(value) {
  return clamp(numberOr(value, 0), 0, LIMITS.maxNumeric);
}

function nonNegativeInteger(value, fallback = 0) {
  return Math.floor(clamp(numberOr(value, fallback), 0, LIMITS.maxNumeric));
}

function rate(value) {
  return clamp(numberOr(value, 0), 0, 1);
}

function cleanString(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function normalizeProduct(raw, usedIds) {
  if (!isObject(raw)) return null;
  const name = cleanString(raw.name, LIMITS.maxNameLength);
  if (!name) return null;

  let id = cleanString(raw.id, 100) || createId();
  if (usedIds.has(id)) {
    id = createId();
    while (usedIds.has(id)) id = createId();
  }
  usedIds.add(id);

  const stock = raw.stock === null || raw.stock === undefined || raw.stock === ''
    ? null
    : nonNegativeInteger(raw.stock);

  return {
    id,
    name,
    category: cleanString(raw.category, 80),
    price: money(raw.price),
    cost: money(raw.cost),
    commission: rate(raw.commission),
    shipping: money(raw.shipping),
    other: money(raw.other),
    ad: money(raw.ad),
    returnRate: rate(raw.returnRate),
    units: nonNegativeInteger(raw.units),
    stock,
    lowStockAt: nonNegativeInteger(raw.lowStockAt, DEFAULT_LOW_STOCK),
    note: cleanString(raw.note, LIMITS.maxNoteLength),
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt
      ? raw.createdAt.slice(0, 40)
      : now(),
  };
}

function normalizeSettings(raw) {
  const settings = isObject(raw) ? raw : {};
  const vat = isObject(settings.vat) ? settings.vat : {};
  return {
    language: LANGUAGES.includes(settings.language) ? settings.language : DEFAULT_SETTINGS.language,
    currency: CURRENCIES.includes(settings.currency) ? settings.currency : DEFAULT_SETTINGS.currency,
    theme: THEMES.includes(settings.theme) ? settings.theme : DEFAULT_SETTINGS.theme,
    targetMargin: clamp(numberOr(settings.targetMargin, DEFAULT_SETTINGS.targetMargin), 0, 1),
    monthlyGoal: mathMax(settings.monthlyGoal),
    vat: {
      on: settings.vat && vat.on === true,
      rate: clamp(numberOr(vat.rate, DEFAULT_SETTINGS.vat.rate), 0, 1),
    },
    onboardingComplete: settings.onboardingComplete === true,
    mode: MODES.includes(settings.mode) ? settings.mode : DEFAULT_SETTINGS.mode,
    liveImported: settings.liveImported === true,
  };
}

function mathMax(value) {
  return Math.max(0, numberOr(value, 0));
}

function validDate(value) {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(`${value}T00:00:00Z`));
}

function normalizeLog(rawLog, productIds) {
  if (!Array.isArray(rawLog)) return [];
  const merged = new Map();

  for (const entry of rawLog) {
    if (!isObject(entry)) continue;
    const units = nonNegativeInteger(entry.units);
    if (!validDate(entry.date) || units < 1 || !productIds.has(entry.productId)) continue;
    const key = `${entry.date}|${entry.productId}`;
    const existing = merged.get(key);
    merged.set(key, {
      date: entry.date,
      productId: entry.productId,
      units: (existing?.units || 0) + units,
    });
  }

  return [...merged.values()]
    .sort((a, b) => (a.date === b.date ? a.productId.localeCompare(b.productId) : a.date.localeCompare(b.date)))
    .slice(-LIMITS.maxDailyLogEntries);
}

function normalizeState(raw) {
  const usedIds = new Set();
  const products = (Array.isArray(raw.products) ? raw.products : [])
    .slice(0, LIMITS.maxProducts)
    .map((product) => normalizeProduct(product, usedIds))
    .filter(Boolean);
  const productIds = new Set(products.map((product) => product.id));
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: normalizeSettings(raw.settings),
    products,
    dailyLog: normalizeLog(raw.dailyLog, productIds),
  };
}

function migrate0to1(raw) {
  const products = Array.isArray(raw.products)
    ? raw.products.map((product) => {
      if (!isObject(product)) return product;
      const next = { ...product };
      if (next.commission === undefined && Number.isFinite(numberOr(next.commissionPercent, NaN))) {
        next.commission = numberOr(next.commissionPercent) / 100;
      }
      if (next.returnRate === undefined && Number.isFinite(numberOr(next.returnPercent, NaN))) {
        next.returnRate = numberOr(next.returnPercent) / 100;
      }
      return next;
    })
    : [];
  const settings = isObject(raw.settings) ? { ...raw.settings } : {};
  if (settings.onboardingComplete === undefined) settings.onboardingComplete = products.length > 0;
  return { ...raw, schemaVersion: 1, products, settings, dailyLog: raw.dailyLog || [] };
}

function migrate1to2(raw) {
  const settings = isObject(raw.settings) ? { ...raw.settings } : {};
  if (!MODES.includes(settings.mode)) settings.mode = 'local';
  if (settings.liveImported === undefined) settings.liveImported = false;
  return { ...raw, schemaVersion: 2, settings };
}

const MIGRATIONS = {
  0: migrate0to1,
  1: migrate1to2,
};

export function migrateState(raw) {
  if (!isObject(raw)) throw new DataError('invalidData');
  let version = Number.isInteger(raw.schemaVersion) && raw.schemaVersion >= 0
    ? raw.schemaVersion
    : 0;
  let working = { ...raw };
  while (version < SCHEMA_VERSION) {
    const migration = MIGRATIONS[version];
    working = migration ? migration(working) : { ...working, schemaVersion: version + 1 };
    version += 1;
  }
  return normalizeState(working);
}

function storageOrNull(storage) {
  if (storage) return storage;
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function loadState(storage = null) {
  const target = storageOrNull(storage);
  if (!target) {
    return { state: createDefaultState(), warning: 'storageUnavailable', persisted: false };
  }
  let serialized;
  try {
    serialized = target.getItem(STORAGE_KEY);
  } catch {
    return { state: createDefaultState(), warning: 'storageUnavailable', persisted: false };
  }
  if (!serialized) {
    return { state: createDefaultState(), warning: null, persisted: true };
  }
  try {
    const parsed = JSON.parse(serialized);
    const originalVersion = Number.isInteger(parsed?.schemaVersion) ? parsed.schemaVersion : 0;
    return {
      state: migrateState(parsed),
      warning: null,
      persisted: true,
      migrated: originalVersion < SCHEMA_VERSION,
    };
  } catch {
    return { state: createDefaultState(), warning: 'corruptStorage', persisted: true };
  }
}

export function saveState(state, storage = null) {
  const target = storageOrNull(storage);
  if (!target) return false;
  try {
    target.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function resetState(storage = null) {
  const target = storageOrNull(storage);
  if (!target) return false;
  try {
    target.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function serializeState(state) {
  return `${JSON.stringify(normalizeState(state), null, 2)}\n`;
}

function validateNumberField(product, field, { rateField = false } = {}) {
  if (!(field in product)) throw new DataError('missingField', field);
  const value = parseDecimal(product[field]);
  if (!Number.isFinite(value) || value < 0) throw new DataError('invalidNumber', field);
  if (rateField && value > 1) throw new DataError('invalidNumber', field);
}

export function parseStateJSON(text) {
  let raw;
  try {
    raw = JSON.parse(String(text));
  } catch {
    throw new DataError('invalidJson');
  }
  if (!isObject(raw) || !Array.isArray(raw.products)) throw new DataError('invalidData');
  if (raw.products.length > LIMITS.maxProducts) throw new DataError('tooManyProducts');
  if (raw.dailyLog !== undefined && !Array.isArray(raw.dailyLog)) throw new DataError('invalidData');

  const ids = new Set();
  for (const product of raw.products) {
    if (!isObject(product) || typeof product.name !== 'string' || !product.name.trim()) {
      throw new DataError('invalidData', 'name');
    }
    if (product.name.length > LIMITS.maxNameLength) throw new DataError('invalidNumber', 'name');
    if (product.id !== undefined) {
      if (typeof product.id !== 'string' || !product.id) throw new DataError('invalidData', 'id');
      if (ids.has(product.id)) throw new DataError('invalidData', 'id');
      ids.add(product.id);
    }
    for (const field of ['price', 'cost', 'shipping', 'other', 'ad', 'units']) {
      validateNumberField(product, field);
    }
    for (const field of ['commission', 'returnRate']) {
      validateNumberField(product, field, { rateField: true });
    }
    if (product.dailyLog !== undefined) throw new DataError('invalidData');
  }

  for (const entry of raw.dailyLog || []) {
    if (!isObject(entry) || !validDate(entry.date) || !Number.isInteger(Number(entry.units))
      || Number(entry.units) < 1 || typeof entry.productId !== 'string') {
      throw new DataError('invalidData', 'dailyLog');
    }
    if (ids.size && !ids.has(entry.productId)) throw new DataError('invalidData', 'dailyLog');
  }

  const state = migrateState(raw);
  if (state.products.length !== raw.products.length) throw new DataError('invalidData');
  return state;
}
