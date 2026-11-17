import test from 'node:test';
import assert from 'node:assert/strict';
import { tr } from '../public/js/locales/tr.js';
import { en } from '../public/js/locales/en.js';
import { helpTr, helpUiTr } from '../public/js/locales/help.tr.js';
import { helpEn, helpUiEn } from '../public/js/locales/help.en.js';
import { glossaryTr } from '../public/js/locales/glossary.tr.js';
import { glossaryEn } from '../public/js/locales/glossary.en.js';

const HELP_IDS = [
  'name', 'category', 'note', 'price', 'cost', 'commission', 'shipping',
  'other', 'ad', 'returnRate', 'units', 'stock', 'lowStockAt',
  'settings.language', 'settings.currency', 'settings.theme',
  'settings.targetMargin', 'settings.monthlyGoal', 'settings.vatOn',
  'settings.vatRate',
];

const REQUIRED = ['title', 'what', 'where', 'example', 'mistake'];

function keys(object, prefix = '') {
  return Object.entries(object).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === 'object' && !Array.isArray(value)
      ? [path, ...keys(value, path)]
      : [path];
  });
}

test('Turkish and English dictionaries have identical keys', () => {
  assert.deepEqual(keys(tr).sort(), keys(en).sort());
});

test('every user-facing dictionary value is non-empty', () => {
  for (const [language, dictionary] of Object.entries({ tr, en })) {
    for (const [key, value] of Object.entries(dictionary)) {
      if (typeof value === 'string') assert.ok(value.trim(), `${language}:${key} is empty`);
    }
  }
});

test('help content exists for every product and settings input', () => {
  for (const id of HELP_IDS) {
    assert.ok(helpTr[id], `missing TR help: ${id}`);
    assert.ok(helpEn[id], `missing EN help: ${id}`);
  }
});

test('help entries are complete in both languages', () => {
  for (const [language, pack] of Object.entries({ tr: helpTr, en: helpEn })) {
    for (const [id, entry] of Object.entries(pack)) {
      for (const field of REQUIRED) {
        assert.ok(entry[field]?.trim(), `${language}:${id} is missing ${field}`);
      }
      if (entry.range) {
        assert.match(entry.range.toLocaleLowerCase(language), /(resmî|official)/,
          `${language}:${id} range must say it is not official`);
        assert.match(entry.range.toLocaleLowerCase(language), /(örnek|example)/,
          `${language}:${id} range must be labelled an example`);
      }
    }
  }
});

test('help UI labels are complete and mirrored', () => {
  assert.deepEqual(Object.keys(helpUiTr).sort(), Object.keys(helpUiEn).sort());
  for (const key of Object.keys(helpUiTr)) {
    assert.ok(helpUiTr[key].trim());
    assert.ok(helpUiEn[key].trim());
  }
});

test('glossary terms are complete, unique and mirrored', () => {
  const trIds = glossaryTr.map((entry) => entry.id);
  const enIds = glossaryEn.map((entry) => entry.id);
  assert.deepEqual(trIds, enIds);
  assert.equal(new Set(trIds).size, trIds.length);
  for (const entry of [...glossaryTr, ...glossaryEn]) {
    for (const field of ['id', 'term', 'short', 'body', 'example']) {
      assert.ok(entry[field]?.trim(), `${entry.id} is missing ${field}`);
    }
    assert.ok(Array.isArray(entry.keywords) && entry.keywords.length, `${entry.id} needs keywords`);
  }
});

test('every help glossary reference resolves to a term', () => {
  const ids = new Set(glossaryTr.map((entry) => entry.id));
  for (const entry of [...Object.values(helpTr), ...Object.values(helpEn)]) {
    if (entry.glossary) assert.ok(ids.has(entry.glossary), `missing glossary ${entry.glossary}`);
  }
});

test('required glossary concepts are present', () => {
  const ids = new Set(glossaryTr.map((entry) => entry.id));
  for (const id of ['netProfit', 'margin', 'breakEven', 'commission', 'vat', 'returnRate', 'adCost', 'roas', 'stockCover']) {
    assert.ok(ids.has(id), `missing glossary concept: ${id}`);
  }
});
