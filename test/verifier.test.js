import { createMandate, signMandate } from '../pact-sdk/dist/core.js';
import { tierFromScore, compareTiers, tierMeetsMinimum } from '../dist/tiers.js';
import { HelixaVerifier } from '../dist/verifier.js';
import assert from 'node:assert';
import { describe, it } from 'node:test';

function makeCredResult(agentId, score, soulBound = false) {
  return { agentId, score, tier: tierFromScore(score), scoredAt: new Date().toISOString(), soulBound };
}

function makeMockVerifier(credMap, opts = {}) {
  const verifier = new HelixaVerifier({ minScore: 20, ...opts });
  verifier.client.lookupCred = async (agentId) => credMap[agentId] ?? null;
  return verifier;
}

const SECRET = 'test-secret-key';
const SCOPE = { description: 'Test', actions: ['read'], resources: ['*'], maxPaymentUsdc: null };

describe('Tier utilities', () => {
  it('tierFromScore maps correctly', () => {
    assert.strictEqual(tierFromScore(0), 'JUNK');
    assert.strictEqual(tierFromScore(14), 'JUNK');
    assert.strictEqual(tierFromScore(15), 'MARGINAL');
    assert.strictEqual(tierFromScore(35), 'QUALIFIED');
    assert.strictEqual(tierFromScore(55), 'PRIME');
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

describe('HelixaVerifier', () => {
  it('passes when both agents meet threshold', async () => {
    const v = makeMockVerifier({
      'did:test:alice': makeCredResult('did:test:alice', 45),
      'did:test:bob': makeCredResult('did:test:bob', 60),
    });
    const m = signMandate(createMandate('did:test:alice', 'did:test:bob', SCOPE), SECRET);
    const r = await v.verifyMandate(m, SECRET);
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.grantorCred.tier, 'QUALIFIED');
    assert.strictEqual(r.granteeCred.tier, 'PRIME');
  });

  it('rejects when grantor is JUNK', async () => {
    const v = makeMockVerifier({
      'did:test:alice': makeCredResult('did:test:alice', 5),
      'did:test:bob': makeCredResult('did:test:bob', 60),
    });
    const m = signMandate(createMandate('did:test:alice', 'did:test:bob', SCOPE), SECRET);
    const r = await v.verifyMandate(m, SECRET);
    assert.strictEqual(r.valid, false);
    assert.ok(r.reason.includes('grantor'));
    assert.ok(r.reason.includes('score_too_low'));
  });

  it('rejects when grantee not found', async () => {
    const v = makeMockVerifier({ 'did:test:alice': makeCredResult('did:test:alice', 50) });
    const m = signMandate(createMandate('did:test:alice', 'did:test:unknown', SCOPE), SECRET);
    const r = await v.verifyMandate(m, SECRET);
    assert.strictEqual(r.valid, false);
    assert.ok(r.reason.includes('grantee:not_found'));
  });

  it('rejects invalid PACT signature before checking cred', async () => {
    const v = makeMockVerifier({
      'did:test:alice': makeCredResult('did:test:alice', 80),
      'did:test:bob': makeCredResult('did:test:bob', 80),
    });
    const m = signMandate(createMandate('did:test:alice', 'did:test:bob', SCOPE), SECRET);
    const r = await v.verifyMandate(m, 'wrong-secret');
    assert.strictEqual(r.valid, false);
    assert.ok(r.reason.includes('pact:invalid_signature'));
  });

  it('enforces soulbound requirement', async () => {
    const v = makeMockVerifier({
      'did:test:alice': makeCredResult('did:test:alice', 80, false),
      'did:test:bob': makeCredResult('did:test:bob', 80, false),
    }, { requireSoulBound: true });
    const m = signMandate(createMandate('did:test:alice', 'did:test:bob', SCOPE), SECRET);
    const r = await v.verifyMandate(m, SECRET);
    assert.strictEqual(r.valid, false);
    assert.ok(r.reason.includes('not_soulbound'));
  });

  it('enforces minTier', async () => {
    const v = makeMockVerifier({
      'did:test:alice': makeCredResult('did:test:alice', 25),
      'did:test:bob': makeCredResult('did:test:bob', 60),
    }, { minTier: 'QUALIFIED' });
    const m = signMandate(createMandate('did:test:alice', 'did:test:bob', SCOPE), SECRET);
    const r = await v.verifyMandate(m, SECRET);
    assert.strictEqual(r.valid, false);
    assert.ok(r.reason.includes('tier_too_low'));
  });

  it('checkAgent works standalone', async () => {
    const v = makeMockVerifier({ 'did:test:alice': makeCredResult('did:test:alice', 80, true) });
    const r = await v.checkAgent('did:test:alice');
    assert.strictEqual(r.passed, true);
    assert.strictEqual(r.cred.tier, 'PREFERRED');
  });
});
