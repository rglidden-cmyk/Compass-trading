import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';

const AskSchema = z.object({
  question: z.string().trim().min(1).max(500),
  symbol: z.string().optional(),
  context: z.string().optional(),
  account: z.union([z.number(), z.string().regex(/^\d+$/).transform(Number)]).optional(),
  riskPct: z.union([z.number(), z.string().regex(/^\d+(\.\d+)?$/).transform(Number)]).optional(),
});

test('ask API validation: rejects non-string or empty questions via Zod schema', async () => {
    const validate = (body) => AskSchema.safeParse(body).success;

    assert.equal(validate({ question: 123 }), false);
    assert.equal(validate({ question: '' }), false);
    assert.equal(validate({ question: '   ' }), false);
    assert.equal(validate({ question: 'Is this a valid question?' }), true);
});

test('ask API validation: enforces riskPct and account parsing via Zod schema', async () => {
    const parse = (body) => AskSchema.safeParse(body);

    const res1 = parse({ question: 'test', riskPct: 1 });
    assert.equal(res1.success, true);
    assert.equal(res1.data.riskPct, 1);

    const res2 = parse({ question: 'test', riskPct: '2.5', account: '50000' });
    assert.equal(res2.success, true);
    assert.equal(res2.data.riskPct, 2.5);
    assert.equal(res2.data.account, 50000);
});
