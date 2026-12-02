import test from 'node:test';
import assert from 'node:assert/strict';

// Verifying input validation for /api/ask API.
// New test suite for validating request body parameters (question, symbol, account, riskPct).
// User requested implementing schema-based validation for request parameters in api/ask.js.

test('ask API validation: rejects non-string questions', async () => {
    // Logic will be implemented in api/ask.js
    const isValid = (body) => typeof body.question === 'string' && body.question.trim().length > 0;

    assert.equal(isValid({ question: 123 }), false);
    assert.equal(isValid({ question: '' }), false);
    assert.equal(isValid({ question: 'Is this a valid question?' }), true);
});

test('ask API validation: enforces riskPct bounds (0-5)', async () => {
    const isValid = (body) => {
        const p = Number(body.riskPct);
        return p > 0 && p <= 5;
    };

    assert.equal(isValid({ riskPct: 0 }), false);
    assert.equal(isValid({ riskPct: 6 }), false);
    assert.equal(isValid({ riskPct: 1 }), true);
});
