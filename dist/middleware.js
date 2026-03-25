/**
 * @helixa/pact-verifier — Express middleware
 */

import { HelixaVerifier } from './verifier.js';

export function helixaCredGate(config = {}) {
  const verifier = new HelixaVerifier(config);

  return async (req, res, next) => {
    const body = req.body ?? {};
    const grantor = body.grantor ?? body.mandate?.grantor;
    const grantee = body.grantee ?? body.mandate?.grantee;

    if (!grantor && !grantee) return next();

    const [grantorCheck, granteeCheck] = await Promise.all([
      grantor ? verifier.checkAgent(grantor) : { passed: true, cred: null },
      grantee ? verifier.checkAgent(grantee) : { passed: true, cred: null },
    ]);

    if (!grantorCheck.passed) {
      return res.status(403).json({ error: 'cred_gate_failed', detail: grantorCheck.reason, agent: grantor, cred: grantorCheck.cred });
    }
    if (!granteeCheck.passed) {
      return res.status(403).json({ error: 'cred_gate_failed', detail: granteeCheck.reason, agent: grantee, cred: granteeCheck.cred });
    }

    req.helixaCred = { grantor: grantorCheck.cred, grantee: granteeCheck.cred };
    next();
  };
}
