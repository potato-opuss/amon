import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCount, formatMinor, majorFromMinor, toMinor,
} from '../public/js/live/format.js';

test('live money is formatted from integer minor units', () => {
  assert.match(formatMinor(12345, 'tr'), /123,45/);
  assert.match(formatMinor(-12345, 'en'), /123\.45/);
  assert.match(formatMinor(0, 'tr'), /0,00/);
});

test('live money never leaks the local currency', () => {
  // formatMinor takes no currency argument: the marketplace settles in TRY.
  assert.match(formatMinor(100000, 'en'), /₺|TRY/);
  assert.match(formatMinor(100000, 'tr'), /₺|TRY/);
});

test('major and minor conversions round to whole kuruş', () => {
  assert.equal(toMinor('12,34'), 1234);
  assert.equal(toMinor('12.345'), 1235);
  assert.equal(toMinor(' 7 '), 700);
  assert.equal(toMinor(''), 0);
  assert.equal(toMinor('', { allowEmpty: true }), null);
  assert.equal(toMinor('-1'), undefined);
  assert.equal(toMinor('abc'), undefined);
  assert.equal(majorFromMinor(12345), '123.45');
  assert.equal(majorFromMinor(0), '0.00');
  assert.equal(majorFromMinor(null), '');
  assert.equal(majorFromMinor(undefined), '');
});

test('counts use locale grouping', () => {
  assert.equal(formatCount(1234, 'en'), '1,234');
  assert.equal(formatCount(null, 'en'), '0');
});
