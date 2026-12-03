import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAsk } from '../api/ask.js';

test('ask validation: rejects non-string, empty and over-long questions', () => {
  assert.equal(validateAsk({ question: 123 }).success, false);
  assert.equal(validateAsk({ question: '' }).success, false);
  assert.equal(validateAsk({ question: '   ' }).success, false);
  assert.equal(validateAsk({ question: 'x'.repeat(501) }).success, false);
  assert.equal(validateAsk(null).success, false);
  const ok = validateAsk({ question: '  Is this a valid question?  ' });
  assert.equal(ok.success, true);
  assert.equal(ok.data.question, 'Is this a valid question?');
});

test('ask validation: parses account and riskPct from numbers or numeric strings', () => {
  const a = validateAsk({ question: 'test', riskPct: 1 });
  assert.equal(a.data.riskPct, 1);
  const b = validateAsk({ question: 'test', riskPct: '2.5', account: '50000' });
  assert.equal(b.data.riskPct, 2.5);
  assert.equal(b.data.account, 50000);
  assert.equal(validateAsk({ question: 'test', account: '5e4' }).success, false);
  assert.equal(validateAsk({ question: 'test', riskPct: 'lots' }).success, false);
  assert.equal(validateAsk({ question: 'test', symbol: 5 }).success, false);
});
