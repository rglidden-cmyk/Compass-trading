import test from 'node:test';
import assert from 'node:assert/strict';
import { newInvestigation, makeItem, addItem, removeItem, conclude, reopen, upsert, toMarkdown, MAX_INVESTIGATIONS } from '../investigations.js';

const exp = { id: 'abc-def-1', kind: 'evidence', subject: 'momentum_v3', at: 1, version: '0.9.0', config: { trials: 12 }, data: { provider: 'file 1a2b3c4d', kind: 'user-supplied', from: '2019-01-02', to: '2024-12-31', bars: 1500 }, results: { evidence: 'Promising', oosExcessAnnual: 0.031, dsr: 0.62 } };

test('an investigation collects sources, notes and calculation snapshots, then concludes with cited evidence', () => {
  let inv = newInvestigation('  Does my momentum rule survive costs?  ', 1000);
  assert.equal(inv.question, 'Does my momentum rule survive costs?');
  const src = makeItem('source', { url: 'https://www.sec.gov/edgar', note: 'filings' }, 1001);
  const note = makeItem('note', { text: 'Tried 12 versions before this one.' }, 1002);
  const calc = makeItem('calculation', { experiment: exp, note: 'holdout declared' }, 1003);
  inv = addItem(addItem(addItem(inv, src, 1001), note, 1002), calc, 1003);
  assert.equal(inv.items.length, 3);
  assert.equal(calc.snapshot.results.evidence, 'Promising');
  assert.throws(() => conclude(inv, { text: 'Real edge', confidence: 'certain', evidence: [calc.id] }), /low, medium or high/);
  assert.throws(() => conclude(inv, { text: 'Real edge', confidence: 'low', evidence: ['nope'] }), /Cite at least one/);
  const done = conclude(inv, { text: 'Promising but needs more holdout.', confidence: 'medium', evidence: [calc.id, 'nope'] }, 2000);
  assert.equal(done.status, 'concluded');
  assert.deepEqual(done.conclusion.evidence, [calc.id]);
  assert.throws(() => addItem(done, note), /concluded/);
  assert.equal(reopen(done, 3000).status, 'open');
  const md = toMarkdown(done);
  assert.match(md, /# Does my momentum rule survive costs\?/);
  assert.match(md, /Confidence: medium\. Evidence: \[3\]/);
  assert.match(md, /experiment `abc-def-1`/);
  assert.match(md, /\[www\.sec\.gov\]\(https:\/\/www\.sec\.gov\/edgar\)/);
  assert.match(md, /Not investment advice/);
  assert.equal(removeItem(inv, note.id).items.length, 2);
});

test('validation: empty question, bad URLs and javascript: links are refused; list is capped and sorted', () => {
  assert.throws(() => newInvestigation('   '), /question/);
  assert.throws(() => makeItem('source', { url: 'not a url' }), /web address/);
  assert.throws(() => makeItem('source', { url: 'javascript:alert(1)' }), /http and https/);
  assert.throws(() => makeItem('note', { text: '' }), /text/);
  assert.throws(() => makeItem('calculation', {}), /experiment/);
  assert.throws(() => makeItem('opinion', {}), /Unknown/);
  let list = [];
  for (let i = 0; i < MAX_INVESTIGATIONS + 5; i++) list = upsert(list, { ...newInvestigation(`q${i}`, i), updatedAt: i });
  assert.equal(list.length, MAX_INVESTIGATIONS);
  assert.equal(list[0].question, `q${MAX_INVESTIGATIONS + 4}`);
});
