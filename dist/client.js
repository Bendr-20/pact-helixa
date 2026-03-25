import { tierFromScore } from './tiers.js';

const DEFAULT_API_URL = 'https://api.helixa.xyz';
const DEFAULT_CACHE_TTL = 5 * 60 * 1000;

export class HelixaClient {
  constructor(config = {}) {
    this.apiUrl = (config.apiUrl ?? DEFAULT_API_URL).replace(/\/$/, '');
    this.apiKey = config.apiKey;
    this.cacheTtlMs = config.cacheTtlMs ?? DEFAULT_CACHE_TTL;
    this.cache = new Map();
  }

  async lookupCred(agentId) {
    const cached = this.cache.get(agentId);
    if (cached && Date.now() - cached.cachedAt < this.cacheTtlMs) {
      return cached.result;
    }
    try {
      const url = this._resolveEndpoint(agentId);
      const headers = { 'Accept': 'application/json', 'User-Agent': '@helixa/pact-verifier/0.1.0' };
      if (this.apiKey) headers['Authorization'] = `Bearer ${this.apiKey}`;

      const res = await fetch(url, { headers });
      if (!res.ok) {
        if (res.status === 404) return null;
        throw new Error(`Helixa API ${res.status}: ${res.statusText}`);
      }
      const data = await res.json();
      const result = {
        agentId,
        score: data.cred ?? data.credScore ?? 0,
        tier: data.tier ?? tierFromScore(data.cred ?? data.credScore ?? 0),
        scoredAt: data.scoredAt ?? data.updatedAt ?? new Date().toISOString(),
        soulBound: data.soulBound ?? data.soulLocked ?? false,
      };
      this.cache.set(agentId, { result, cachedAt: Date.now() });
      return result;
    } catch (err) {
      if (cached) return cached.result;
      throw err;
    }
  }

  clearCache() { this.cache.clear(); }

  _resolveEndpoint(agentId) {
    if (agentId.startsWith('0x') && agentId.length === 42)
      return `${this.apiUrl}/api/v2/agent/wallet/${agentId}`;
    if (agentId.startsWith('did:'))
      return `${this.apiUrl}/api/v2/agent/${agentId.split(':').pop()}`;
    if (/^\d+$/.test(agentId))
      return `${this.apiUrl}/api/v2/agent/${agentId}`;
    if (agentId.endsWith('.agent'))
      return `${this.apiUrl}/api/v2/agent/name/${agentId}`;
    return `${this.apiUrl}/api/v2/agent/${agentId}`;
  }
}
