import { SecureStorage } from '../utils/secureStorage';

/**
 * Session-isolated in-memory API Cache & Request Deduplication for Mobile.
 * Prevents duplicate concurrent HTTP requests and isolates cached responses by active session.
 */

interface CacheEntry<T = any> {
  data: T;
  timestamp: number;
  ttl: number;
  tags: Set<string>;
}

class ApiCacheService {
  private cache: Map<string, CacheEntry> = new Map();
  private inFlightRequests: Map<string, Promise<any>> = new Map();
  private sessionEpoch = 0;

  /**
   * Default TTL: 30 seconds for dashboard data
   */
  private defaultTTL = 30 * 1000;

  private scopeKey(key: string): string {
    const token = SecureStorage.getCachedToken();
    const scope = token ? token.slice(-12) : 'anon';
    return `${scope}::${key}`;
  }

  get<T = any>(key: string): T | null {
    const scoped = this.scopeKey(key);
    const entry = this.cache.get(scoped);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.cache.delete(scoped);
      return null;
    }
    return entry.data;
  }

  isFresh(key: string): boolean {
    const entry = this.cache.get(this.scopeKey(key));
    if (!entry) return false;
    return Date.now() - entry.timestamp <= entry.ttl;
  }

  set<T = any>(key: string, data: T, ttlMs?: number, tags: string[] = []): void {
    this.cache.set(this.scopeKey(key), {
      data,
      timestamp: Date.now(),
      ttl: ttlMs ?? this.defaultTTL,
      tags: new Set(tags),
    });
  }

  async deduplicate<T>(
    key: string,
    fetcher: () => Promise<T>,
    options?: { ttlMs?: number; tags?: string[] }
  ): Promise<T> {
    const scoped = this.scopeKey(key);
    const existing = this.inFlightRequests.get(scoped);
    if (existing) {
      return existing as Promise<T>;
    }

    const startEpoch = this.sessionEpoch;
    const promise = (async () => {
      try {
        const result = await fetcher();
        if (this.sessionEpoch !== startEpoch) {
          throw new Error('SESSION_CHANGED');
        }
        this.set(key, result, options?.ttlMs, options?.tags);
        return result;
      } finally {
        this.inFlightRequests.delete(scoped);
      }
    })();

    this.inFlightRequests.set(scoped, promise);
    return promise;
  }

  async fetchWithCache<T>(
    key: string,
    fetcher: () => Promise<T>,
    options?: { ttlMs?: number; forceRefresh?: boolean; tags?: string[] }
  ): Promise<T> {
    const { ttlMs, forceRefresh = false, tags = [] } = options || {};
    if (!forceRefresh && this.isFresh(key)) {
      const cached = this.get<T>(key);
      if (cached !== null && cached !== undefined) {
        return cached;
      }
    }
    return this.deduplicate(key, fetcher, { ttlMs, tags });
  }

  invalidate(pattern?: string | RegExp): void {
    if (!pattern) {
      this.cache.clear();
      return;
    }

    const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
    for (const scopedKey of this.cache.keys()) {
      const rawKey = scopedKey.includes('::') ? scopedKey.split('::').slice(1).join('::') : scopedKey;
      if (regex.test(rawKey)) {
        this.cache.delete(scopedKey);
      }
    }
  }

  invalidateTags(tags: string[]): void {
    if (!Array.isArray(tags) || tags.length === 0) return;
    if (tags.includes('*')) {
      this.cache.clear();
      return;
    }
    const target = new Set(tags);
    for (const [scopedKey, entry] of this.cache.entries()) {
      for (const tag of entry.tags) {
        if (target.has(tag)) {
          this.cache.delete(scopedKey);
          break;
        }
      }
    }
  }

  clear(): void {
    this.sessionEpoch += 1;
    this.cache.clear();
    this.inFlightRequests.clear();
  }
}

export const apiCache = new ApiCacheService();
export default apiCache;
