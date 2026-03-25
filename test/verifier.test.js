import { createMandate, signMandate } from '../pact-sdk/dist/core.js';
import { tierFromScore, compareTiers, tierMeetsMinimum } from '../dist/tiers.js';
import { HelixaVerifier } from '../dist/verifier.js';
import assert from 'node:assert';
import { describe, it } from 'node:test';

// --- Tier tests ---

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

// --- Verifier tests ---

function makeMockVerifier(credMap, opts = {}) {
  const verifier = new HelixaVerifier({ minScore: 20, ...opts });
  verifier.client.lookupCred = async (agentId) => credMap[agentId] ?? null;
  return verifier;
}

function makeCred(agentId, score, soulBound = false) {
  return { agentId, score, tier: tierFromScore(score), scoredAt: new Date().toISOString(), soulBound };
}

const SECRET = 'test-secret-key';

describe('HelixaVerifier', () => {
  it('passes when both agents meet threshold', async () => {
    const v = makeMockVerifier({
      'did:test:alice': makeCred('did:test:alice', 45),
      'did:test:bob': makeCred('did:test:bob', 60),
    });
    const m = createMandate('did:test:alice', 'did:test:bob', {
      description: 'Test', actions: ['read'], resources: ['*'], maxPaymentUsdc: null,
    });
    const s = signMandate(m, SECRET);
    const r = await v.verifyMandate(s, SECRET);
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.grantorCred.tier, 'QUALIFIED');
    assert.strictEqual(r.granteeCred.tier, 'PRIME');
  });

  it('rejects when grantor is JUNK', async () => {
    const v = makeMockVerifier({
      'did:test:alice': makeCred('did:test:alice', 5),
      'did:test:bob': makeCred('did:test:bob', 60),
    });
    const m = createMandate('did:test:alice', 'did:test:bob', {
      description: 'Test', actions: ['read'], resources: ['*'], maxPaymentUsdc: null,
    });
    const r = await v.verifyMandate(signMandate(m, SECRET), SECRET);
    assert.strictEqual(r.valid, false);
    assert.ok(r.reason.includes('grantor'));
    assert.ok(r.reason.includes('score_too_low'));
  });

  it('rejects when grantee not found', async () => {
    const v = makeMockVerifier({ 'did:test:alice': makeCred('did:test:alice', 50) });
    const m = createMandate('did:test:alice', 'did:test:unknown', {
      description: 'Test', actions: ['read'], resources: ['*'], maxPaymentUsdc: null,
    });
    const r = await v.verifyMandate(signMandate(m, SECRET), SECRET);
    assert.strictEqual(r.valid, false);
    assert.ok(r.reason.includes('grantee:not_found'));
  });

  it('rejects invalid PACT signature before cred check', async () => {
    const v = makeMockVerifier({
      'did:test:alice': makeCred('did:test:alice', 80),
      'did:test:bob': makeCred('did:test:bob', 80),
    });
    const m = createMandate('did:test:alice', 'did:test:bob', {
      description: 'Test', actions: ['read'], resources: ['*'], maxPaymentUsdc: null,
    });
    const r = await v.verifyMandate(signMandate(m, SECRET), 'wrong-secret');
    assert.strictEqual(r.valid, false);
    assert.ok(r.reason.includes('pact:invalid_signature'));
  });

  it('enforces soulbound requirement', async () => {
    const v = makeMockVerifier({
      'did:test:alice': makeCred('did:test:alice', 80, false),
      'did:test:bob': makeCred('did:test:bob', 80, false),
    }, { requireSoulBound: true });
    const m = createMandate('did:test:alice', 'did:test:bob', {
      description: 'Test', actions: ['read'], resources: ['*'], maxPaymentUsdc: null,
    });
    const r = await v.verifyMandate(signMandate(m, SECRET), SECRET);
    assert.strictEqual(r.valid, false);
    assert.ok(r.reason.includes('not_soulbound'));
  });

  it('checkAgent works standalone', async () => {
    const v = makeMockVerifier({ 'did:test:alice': makeCred('did:test:alice', 80, true) });
    const r = await v.checkAgent('did:test:alice');
    assert.strictEqual(r.passed, true);
    assert.strictEqual(r.cred.tier, 'PREFERRED');
  });

  it('enforces minTier over minScore', async () => {
    const v = makeMockVerifier({
      'did:test:alice': makeCred('did:test:alice', 30), // MARGINAL
      'did:test:bob': makeCred('did:test:bob', 60),
    }, { minTier: 'QUALIFIED', minScore: 0 });
    const m = createMandate('did:test:alice', 'did:test:bob', {
      description: 'Test', actions: ['read'], resources: ['*'], maxPaymentUsdc: null,
    });
    const r = await v.verifyMandate(signMandate(m, SECRET), SECRET);
    assert.strictEqual(r.valid, false);
    assert.ok(r.reason.includes('tier_too_low'));
  });
});
