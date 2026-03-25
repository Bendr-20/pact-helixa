/**
 * @helixa/pact-verifier — Unit tests
 * Tests the cred gating logic without hitting the live API
 */

import { createMandate, signMandate } from '../pact-sdk/src/core.ts';
import { tierFromScore, compareTiers, tierMeetsMinimum, TIER_ORDER } from '../src/tiers.ts';
import { HelixaVerifier } from '../src/verifier.ts';
import { HelixaClient } from '../src/client.ts';
import assert from 'node:assert';
import { describe, it, mock } from 'node:test';

// ---------------------------------------------------------------------------
// Tier utility tests
// ---------------------------------------------------------------------------

describe('Tier utilities', () => {
  it('tierFromScore maps correctly', () => {
    assert.strictEqual(tierFromScore(0), 'JUNK');
    assert.strictEqual(tierFromScore(14), 'JUNK');
    assert.strictEqual(tierFromScore(15), 'MARGINAL');
    assert.strictEqual(tierFromScore(34), 'MARGINAL');
    assert.strictEqual(tierFromScore(35), 'QUALIFIED');
    assert.strictEqual(tierFromScore(54), 'QUALIFIED');
    assert.strictEqual(tierFromScore(55), 'PRIME');
    assert.strictEqual(tierFromScore(74), 'PRIME');
    assert.strictEqual(tierFromScore(75), 'PREFERRED');
    assert.strictEqual(tierFromScore(100), 'PREFERRED');
  });

  it('compareTiers orders correctly', () => {
    assert.strictEqual(compareTiers('JUNK', 'PREFERRED'), -1);
    assert.strictEqual(compareTiers('PREFERRED', 'JUNK'), 1);
    assert.strictEqual(compareTiers('QUALIFIED', 'QUALIFIED'), 0);
  });

  it('tierMeetsMinimum works', () => {
    assert.strictEqual(tierMeetsMinimum('QUALIFIED', 'MARGINAL'), true);
    assert.strictEqual(tierMeetsMinimum('JUNK', 'MARGINAL'), false);
    assert.strictEqual(tierMeetsMinimum('PREFERRED', 'PREFERRED'), true);
  });
});

// ---------------------------------------------------------------------------
// Verifier tests with mocked client
// ---------------------------------------------------------------------------

describe('HelixaVerifier', () => {
  const SECRET = 'test-secret-key';

  function makeMockVerifier(credMap) {
    const verifier = new HelixaVerifier({ minScore: 20 });
    // Override the client's lookupCred
    verifier['client'].lookupCred = async (agentId) => {
      return credMap[agentId] ?? null;
    };
    return verifier;
  }

  function makeCredResult(agentId, score, soulBound = false) {
    return {
      agentId,
      score,
      tier: tierFromScore(score),
      scoredAt: new Date().toISOString(),
      soulBound,
    };
  }

  it('passes when both agents meet threshold', async () => {
    const verifier = makeMockVerifier({
      'did:test:alice': makeCredResult('did:test:alice', 45),
      'did:test:bob': makeCredResult('did:test:bob', 60),
    });

    const mandate = createMandate('did:test:alice', 'did:test:bob', {
      description: 'Test mandate',
      actions: ['read'],
      resources: ['*'],
      maxPaymentUsdc: null,
    });
    const signed = signMandate(mandate, SECRET);
    const result = await verifier.verifyMandate(signed, SECRET);

    assert.strictEqual(result.valid, true);
    if (result.valid) {
      assert.strictEqual(result.grantorCred.tier, 'QUALIFIED');
      assert.strictEqual(result.granteeCred.tier, 'PRIME');
    }
  });

  it('rejects when grantor is JUNK', async () => {
    const verifier = makeMockVerifier({
      'did:test:alice': makeCredResult('did:test:alice', 5),
      'did:test:bob': makeCredResult('did:test:bob', 60),
    });

    const mandate = createMandate('did:test:alice', 'did:test:bob', {
      description: 'Test',
      actions: ['read'],
      resources: ['*'],
      maxPaymentUsdc: null,
    });
    const signed = signMandate(mandate, SECRET);
    const result = await verifier.verifyMandate(signed, SECRET);

    assert.strictEqual(result.valid, false);
    if (!result.valid) {
      assert.ok(result.reason.includes('grantor'));
      assert.ok(result.reason.includes('score_too_low'));
    }
  });

  it('rejects when grantee is not found', async () => {
    const verifier = makeMockVerifier({
      'did:test:alice': makeCredResult('did:test:alice', 50),
    });

    const mandate = createMandate('did:test:alice', 'did:test:unknown', {
      description: 'Test',
      actions: ['read'],
      resources: ['*'],
      maxPaymentUsdc: null,
    });
    const signed = signMandate(mandate, SECRET);
    const result = await verifier.verifyMandate(signed, SECRET);

    assert.strictEqual(result.valid, false);
    if (!result.valid) {
      assert.ok(result.reason.includes('grantee:not_found'));
    }
  });

  it('rejects invalid PACT signature before checking cred', async () => {
    const verifier = makeMockVerifier({
      'did:test:alice': makeCredResult('did:test:alice', 80),
      'did:test:bob': makeCredResult('did:test:bob', 80),
    });

    const mandate = createMandate('did:test:alice', 'did:test:bob', {
      description: 'Test',
      actions: ['read'],
      resources: ['*'],
      maxPaymentUsdc: null,
    });
    const signed = signMandate(mandate, SECRET);
    const result = await verifier.verifyMandate(signed, 'wrong-secret');

    assert.strictEqual(result.valid, false);
    if (!result.valid) {
      assert.ok(result.reason.includes('pact:invalid_signature'));
    }
  });

  it('enforces soulbound requirement', async () => {
    const verifier = new HelixaVerifier({ minScore: 20, requireSoulBound: true });
    verifier['client'].lookupCred = async (agentId) => {
      return makeCredResult(agentId, 80, false); // high score but not soulbound
    };

    const mandate = createMandate('did:test:alice', 'did:test:bob', {
      description: 'Test',
      actions: ['read'],
      resources: ['*'],
      maxPaymentUsdc: null,
    });
    const signed = signMandate(mandate, SECRET);
    const result = await verifier.verifyMandate(signed, SECRET);

    assert.strictEqual(result.valid, false);
    if (!result.valid) {
      assert.ok(result.reason.includes('not_soulbound'));
    }
  });

  it('checkAgent works standalone', async () => {
    const verifier = makeMockVerifier({
      'did:test:alice': makeCredResult('did:test:alice', 80, true),
    });

    const result = await verifier.checkAgent('did:test:alice');
    assert.strictEqual(result.passed, true);
    if (result.passed) {
      assert.strictEqual(result.cred.tier, 'PREFERRED');
    }
  });
});

console.log('All tests defined. Run with: node --test test/verifier.test.js');
