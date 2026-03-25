# @helixa/pact-verifier

**Helixa Cred gate for PACT Protocol** — Chamber 2 integration

Gate PACT mandate issuance and acceptance by agent credibility score. Agents must meet a minimum cred threshold before they can participate in coordination frames.

## Why

PACT handles *authorization* — who can do what. Helixa handles *credibility* — who is worth trusting. Together, they ensure mandates only flow between verified, credible agents.

An agent with a `JUNK` cred score (0-14) has no name, no identity verification, no on-chain activity. You probably don't want them in your coordination frame.

## Install

```bash
npm install @helixa/pact-verifier @godman-protocols/pact
```

## Quickstart

```typescript
import { HelixaVerifier } from '@helixa/pact-verifier';
import { createMandate, signMandate } from '@godman-protocols/pact';

// Create a cred-gated verifier
const verifier = new HelixaVerifier({
  minTier: 'QUALIFIED',        // Require QUALIFIED (35+) or above
  requireSoulBound: false,      // Soulbound identity optional
  apiUrl: 'https://api.helixa.xyz',
});

// Pre-flight: check if an agent is credible enough
const check = await verifier.checkAgent('did:erc8004:base:42');
if (!check.passed) {
  console.log(`Rejected: ${check.reason}`);
  // → "agent:tier_too_low:JUNK<QUALIFIED"
}

// Full mandate verification with cred gating
const mandate = createMandate(grantor, grantee, scope);
const signed = signMandate(mandate, secret);

const result = await verifier.verifyMandate(signed, secret);
if (result.valid) {
  console.log(`Grantor cred: ${result.grantorCred.score} (${result.grantorCred.tier})`);
  console.log(`Grantee cred: ${result.granteeCred.score} (${result.granteeCred.tier})`);
} else {
  console.log(`Rejected: ${result.reason}`);
}
```

## Express Middleware

```typescript
import { helixaCredGate } from '@helixa/pact-verifier';

// Gate mandate creation with cred checks
app.post('/mandates',
  helixaCredGate({ minTier: 'MARGINAL' }),
  (req, res) => {
    // req.helixaCred.grantor and req.helixaCred.grantee available
    // Both agents verified as credible
  }
);
```

## Configuration

| Option | Default | Description |
|--------|---------|-------------|
| `apiUrl` | `https://api.helixa.xyz` | Helixa API base URL |
| `apiKey` | — | API key (optional, uses x402 if omitted) |
| `minScore` | `20` | Minimum cred score (0-100) |
| `minTier` | — | Minimum tier (overrides minScore) |
| `requireSoulBound` | `false` | Require soulbound identity |
| `cacheTtlMs` | `300000` | Cache TTL (5 min) |

## The Five Tiers

| Tier | Score | Description |
|------|-------|-------------|
| JUNK | 0-14 | No identity, no activity, no trust |
| MARGINAL | 15-34 | Minimal presence, unverified |
| QUALIFIED | 35-54 | Named, active, some verification |
| PRIME | 55-74 | Strong identity, proven track record |
| PREFERRED | 75-100 | Full verification, soulbound, exemplary |

## How It Works

1. **Standard PACT verification** runs first (signature, expiry, revocation)
2. **Grantor cred lookup** — is the delegating agent credible?
3. **Grantee cred lookup** — is the receiving agent credible?
4. **Threshold enforcement** — both must meet minimum score/tier
5. **Optional soulbound check** — require on-chain identity binding

Cred scores are fetched from the Helixa API and cached locally. The API resolves agents by ERC-8004 token ID, wallet address, DID, or `.agent` name.

## Integration with PACT Chambers

This module implements **Chamber 2: The Cred Gate** from the Helixa x PACT integration spec.

- **Chamber 1**: ERC-8004 Identity (agents must have on-chain identity)
- **Chamber 2**: Cred Gate (agents must meet credibility threshold) ← *this module*
- **Chamber 3**: Outcome Weighting (mandate outcomes feed back into cred scores)

## License

Apache-2.0 — same as PACT Protocol
