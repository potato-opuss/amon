import test from 'node:test';
import assert from 'node:assert/strict';
import { dictionaries, hasKey, translate } from '../public/js/i18n.js';

test('Turkish and English dictionaries have identical keys', () => {
  const trKeys = Object.keys(dictionaries.tr).sort();
  const enKeys = Object.keys(dictionaries.en).sort();
  assert.deepEqual(enKeys, trKeys);
});

test('plural entries have matching forms', () => {
  for (const [key, value] of Object.entries(dictionaries.tr)) {
    const english = dictionaries.en[key];
    if (value && typeof value === 'object') {
      assert.deepEqual(Object.keys(english).sort(), Object.keys(value).sort(), key);
    } else {
      assert.equal(typeof english, 'string', key);
    }
  }
});

test('missing keys are visible rather than throwing', () => {
  assert.equal(translate('tr', 'does.not.exist'), 'does.not.exist');
  assert.equal(hasKey('common.save'), true);
  assert.equal(hasKey('common.save', 'en'), true);
});

test('interpolation and plural selection work', () => {
  assert.equal(translate('en', 'nav.productCount', { count: 1 }), '1 product');
  assert.equal(translate('en', 'nav.productCount', { count: 3 }), '3 products');
  assert.equal(translate('tr', 'dashboard.goal.left', { amount: '₺10' }), 'Hedefe ₺10 kaldı');
});

test('unknown language falls back to Turkish', () => {
  assert.equal(translate('de', 'common.save'), 'Kaydet');
});
