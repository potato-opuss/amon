import { tr } from './locales/tr.js';
import { en } from './locales/en.js';
import { LANGUAGES } from './config.js';

export const dictionaries = Object.freeze({ tr, en });

function interpolate(template, variables) {
  return template.replace(/\{(\w+)\}/g, (match, key) => (
    variables[key] === undefined ? match : String(variables[key])
  ));
}

export function translate(language, key, variables = {}) {
  const dictionary = dictionaries[language] || dictionaries.tr;
  let entry = dictionary[key];
  if (entry === undefined) entry = dictionaries.tr[key];
  if (entry === undefined) return key;

  if (entry && typeof entry === 'object') {
    const count = Number(variables.count ?? 0);
    let form = 'other';
    try {
      form = new Intl.PluralRules(LANGUAGES.includes(language) ? language : 'tr').select(count);
    } catch {
      form = count === 1 ? 'one' : 'other';
    }
    entry = entry[form] ?? entry.other ?? entry.one;
  }

  return interpolate(String(entry), variables);
}

export function createTranslator(language) {
  const active = LANGUAGES.includes(language) ? language : 'tr';
  return (key, variables) => translate(active, key, variables);
}

export function hasKey(key, language = 'tr') {
  return Object.prototype.hasOwnProperty.call(dictionaries[language] || {}, key);
}
