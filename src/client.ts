/**
 * @helixa/pact-verifier — Helixa API client
 * Fetches cred scores from the Helixa API with caching
 */

import type { CredResult, HelixaVerifierConfig } from './types.ts';
import { tierFromScore } from './tiers.ts';

const DEFAULT_API_URL = 'https://api.helixa.xyz';
const DEFAULT_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

interface CacheEntry {
  result: CredResult;
  cachedAt: number;
}

export class HelixaClient {
  private readonly apiUrl: string;
  private readonly apiKey?: string;
  private readonly cacheTtlMs: number;
  private cache = new Map<string, CacheEntry>();

  constructor(config: HelixaVerifierConfig = {}) {
    this.apiUrl = (config.apiUrl ?? DEFAULT_API_URL).replace(/\/$/, '');
    this.apiKey = config.apiKey;
    this.cacheTtlMs = config.cacheTtlMs ?? DEFAULT_CACHE_TTL;
  }

  /**
   * Resolve an agent ID to a Helixa cred score.
   * Accepts: ERC-8004 token ID, wallet address, DID, or .agent name
   */
  async lookupCred(agentId: string): Promise<CredResult | null> {
    // Check cache
    const cached = this.cache.get(agentId);
    if (cached && Date.now() - cached.cachedAt < this.cacheTtlMs) {
      return cached.result;
    }

    try {
      const url = this.resolveEndpoint(agentId);
      const headers: Record<string, string> = {
        'Accept': 'application/json',
        'User-Agent': '@helixa/pact-verifier/0.1.0',
      };
      if (this.apiKey) {
        headers['Authorization'] = `Bearer ${this.apiKey}`;
      }

      const res = await fetch(url, { headers });
      if (!res.ok) {
        if (res.status === 404) return null;
        throw new Error(`Helixa API ${res.status}: ${res.statusText}`);
      }

      const data = await res.json() as any;
      const result: CredResult = {
        agentId,
        score: data.cred ?? data.credScore ?? 0,
        tier: data.tier ?? tierFromScore(data.cred ?? data.credScore ?? 0),
        scoredAt: data.scoredAt ?? data.updatedAt ?? new Date().toISOString(),
        soulBound: data.soulBound ?? data.soulLocked ?? false,
      };

      // Cache it
      this.cache.set(agentId, { result, cachedAt: Date.now() });
      return result;
    } catch (err) {
      // On network error, return cached if available (stale-while-error)
      if (cached) return cached.result;
      throw err;
    }
  }

  /** Clear the cache */
  clearCache(): void {
    this.cache.clear();
  }

  private resolveEndpoint(agentId: string): string {
    // Wallet address
    if (agentId.startsWith('0x') && agentId.length === 42) {
      return `${this.apiUrl}/api/v2/agent/wallet/${agentId}`;
    }
    // DID
    if (agentId.startsWith('did:')) {
      const parts = agentId.split(':');
      const id = parts[parts.length - 1];
      return `${this.apiUrl}/api/v2/agent/${id}`;
    }
    // Numeric token ID
    if (/^\d+$/.test(agentId)) {
      return `${this.apiUrl}/api/v2/agent/${agentId}`;
    }
    // .agent name
    if (agentId.endsWith('.agent')) {
      return `${this.apiUrl}/api/v2/agent/name/${agentId}`;
    }
    // Fallback: try as ID
    return `${this.apiUrl}/api/v2/agent/${agentId}`;
  }
}
