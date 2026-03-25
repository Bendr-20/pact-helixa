/**
 * @helixa/pact-verifier — Express/Connect middleware
 * 
 * Drop-in middleware that gates PACT mandate endpoints with Helixa cred checks.
 * Attach to any route that accepts mandates.
 */

import type { HelixaVerifierConfig } from './types.ts';
import { HelixaVerifier } from './verifier.ts';

interface MiddlewareRequest {
  body?: {
    grantor?: string;
    grantee?: string;
    mandate?: { grantor?: string; grantee?: string };
  };
  helixaCred?: {
    grantor: any;
    grantee: any;
  };
}

interface MiddlewareResponse {
  status(code: number): MiddlewareResponse;
  json(body: any): void;
}

/**
 * Express middleware that checks cred for grantor/grantee before proceeding.
 * Attaches cred data to req.helixaCred for downstream use.
 * 
 * Usage:
 *   app.post('/mandates', helixaCredGate({ minTier: 'QUALIFIED' }), handler);
 */
export function helixaCredGate(config: HelixaVerifierConfig = {}) {
  const verifier = new HelixaVerifier(config);

  return async (req: MiddlewareRequest, res: MiddlewareResponse, next: () => void) => {
    const body = req.body ?? {};
    const grantor = body.grantor ?? body.mandate?.grantor;
    const grantee = body.grantee ?? body.mandate?.grantee;

    if (!grantor && !grantee) {
      return next(); // No agents to check, pass through
    }

    const checks = await Promise.all([
      grantor ? verifier.checkAgent(grantor) : Promise.resolve({ passed: true as const, cred: null }),
      grantee ? verifier.checkAgent(grantee) : Promise.resolve({ passed: true as const, cred: null }),
    ]);

    const [grantorCheck, granteeCheck] = checks;

    if (!grantorCheck.passed) {
      return res.status(403).json({
        error: 'cred_gate_failed',
        detail: grantorCheck.reason,
        agent: grantor,
        cred: grantorCheck.cred,
      });
    }

    if (!granteeCheck.passed) {
      return res.status(403).json({
        error: 'cred_gate_failed',
        detail: granteeCheck.reason,
        agent: grantee,
        cred: granteeCheck.cred,
      });
    }

    // Attach cred data for downstream
    req.helixaCred = {
      grantor: grantorCheck.cred,
      grantee: granteeCheck.cred,
    };

    next();
  };
}
