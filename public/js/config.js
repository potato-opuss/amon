export const BRAND = Object.freeze({
  name: 'Amon',
  tagline: {
    tr: 'Gerçek kârını bil.',
    en: 'Know your real profit.',
  },
});

export function getTagline(language) {
  return BRAND.tagline[language] || BRAND.tagline.tr;
}

export const STORAGE_KEY = 'amon.state';
export const SCHEMA_VERSION = 2;

export const LANGUAGES = Object.freeze(['tr', 'en']);
export const CURRENCIES = Object.freeze(['TRY', 'USD', 'EUR']);
export const THEMES = Object.freeze(['dark', 'light']);

export const LOCALES = Object.freeze({
  tr: 'tr-TR',
  en: 'en-US',
});

export const DEFAULT_SETTINGS = Object.freeze({
  language: 'tr',
  currency: 'TRY',
  theme: 'dark',
  targetMargin: 0.25,
  monthlyGoal: 0,
  vat: Object.freeze({ on: false, rate: 0.2 }),
  onboardingComplete: false,
  mode: 'local',
  liveImported: false,
});

export const MODES = Object.freeze(['local', 'live']);

export const LIMITS = Object.freeze({
  maxNameLength: 200,
  maxNoteLength: 500,
  maxProducts: 500,
  maxDailyLogEntries: 5000,
  maxNumeric: 1e12,
});

// Examples only. These are deliberately editable hints, not official rates.
export const COMMISSION_PRESETS = Object.freeze([
  { categoryKey: 'fashion', rate: 0.2 },
  { categoryKey: 'electronics', rate: 0.08 },
  { categoryKey: 'home', rate: 0.15 },
  { categoryKey: 'beauty', rate: 0.18 },
]);

export const DEFAULT_LOW_STOCK = 5;

export const CHART_COLORS = Object.freeze([
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
  'chart-6',
]);

export const APP_VERSION = '1.0.0';
