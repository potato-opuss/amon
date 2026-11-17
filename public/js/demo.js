import { LIMITS } from './config.js';
import { createId } from './storage.js';
import { dateKeysBack } from './format.js';

const DEMO_SPECS = [
  {
    key: 'product1',
    price: 649.9,
    cost: 185,
    commission: 0.18,
    shipping: 45,
    other: 8,
    ad: 25,
    returnRate: 0.05,
    units: 42,
    stock: 18,
    lowStockAt: 5,
  },
  {
    key: 'product2',
    price: 1499,
    cost: 720,
    commission: 0.08,
    shipping: 35,
    other: 10,
    ad: 40,
    returnRate: 0.03,
    units: 18,
    stock: 3,
    lowStockAt: 8,
  },
  {
    key: 'product3',
    price: 349.9,
    cost: 95,
    commission: 0.15,
    shipping: 30,
    other: 6,
    ad: 8,
    returnRate: 0.02,
    units: 65,
    stock: 120,
    lowStockAt: 10,
  },
  {
    key: 'product4',
    price: 899,
    cost: 510,
    commission: 0.18,
    shipping: 40,
    other: 9,
    ad: 180,
    returnRate: 0.08,
    units: 12,
    stock: 2,
    lowStockAt: 6,
  },
  {
    key: 'product5',
    price: 749,
    cost: 260,
    commission: 0.15,
    shipping: 50,
    other: 7,
    ad: 30,
    returnRate: 0.02,
    units: 28,
    stock: 0,
    lowStockAt: 6,
  },
];

function dailyUnits(monthlyUnits, dayIndex, productIndex) {
  const base = monthlyUnits / 30;
  const bump = (dayIndex * 7 + productIndex * 3) % 5 === 0 ? 1 : 0;
  const dip = dayIndex % 11 === 0 ? 0.4 : 0;
  return Math.max(0, Math.round(base + bump - dip));
}

/**
 * Adds a small, deterministic sample catalogue and 30 days of sales. Existing
 * products are kept; demo entries are appended within the normal limits.
 */
export function applyDemoData(state, t, now = new Date()) {
  const room = Math.max(0, LIMITS.maxProducts - state.products.length);
  const specs = DEMO_SPECS.slice(0, room);
  const days = dateKeysBack(30, now);
  const products = [];
  const entries = [];

  specs.forEach((spec, index) => {
    const product = {
      id: createId(),
      name: t(`demo.${spec.key}.name`),
      category: t(`demo.${spec.key}.category`),
      price: spec.price,
      cost: spec.cost,
      commission: spec.commission,
      shipping: spec.shipping,
      other: spec.other,
      ad: spec.ad,
      returnRate: spec.returnRate,
      units: spec.units,
      stock: spec.stock,
      lowStockAt: spec.lowStockAt,
      note: '',
      createdAt: new Date(now).toISOString(),
    };
    products.push(product);
    for (let dayIndex = 0; dayIndex < days.length; dayIndex += 1) {
      const units = dailyUnits(spec.units, dayIndex, index);
      if (units > 0) {
        entries.push({ date: days[dayIndex], productId: product.id, units });
      }
    }
  });

  state.products.push(...products);
  state.dailyLog.push(...entries);
  state.dailyLog.sort((a, b) => (
    a.date === b.date
      ? a.productId.localeCompare(b.productId)
      : a.date.localeCompare(b.date)
  ));
  if (state.dailyLog.length > LIMITS.maxDailyLogEntries) {
    state.dailyLog.splice(0, state.dailyLog.length - LIMITS.maxDailyLogEntries);
  }
  state.settings.onboardingComplete = true;
  return { products, entries };
}
