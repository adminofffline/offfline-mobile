/**
 * Session-isolated in-memory API Cache & Request Deduplication for Mobile.
 * Uses a non-secret monotonic sessionGeneration counter (never raw tokens)
 * to isolate cached responses and discard stale in-flight responses across logout/account switches.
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
  private sessionGeneration = 0;
  private defaultTTL = 30 * 1000;

  private scopeKey(key: string, gen = this.sessionGeneration): string {
    return `s${gen}::${key}`;
  }

  getSessionGeneration(): number {
    return this.sessionGeneration;
  }

  bumpSessionGeneration(): number {
    this.sessionGeneration += 1;
    this.cache.clear();
    this.inFlightRequests.clear();
    return this.sessionGeneration;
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
    options?: { ttlMs?: number; tags?: string[]; signal?: AbortSignal }
  ): Promise<T> {
    if (options?.signal?.aborted) {
      throw new Error('Request aborted');
    }

    const startGen = this.sessionGeneration;
    const scoped = this.scopeKey(key, startGen);
    const existing = this.inFlightRequests.get(scoped);
    if (existing) {
      return existing as Promise<T>;
    }

    const promise = (async () => {
      try {
        const result = await fetcher();
        if (this.sessionGeneration !== startGen) {
          throw new Error('SESSION_CHANGED');
        }
        if (!options?.signal?.aborted) {
          this.cache.set(scoped, {
            data: result,
            timestamp: Date.now(),
            ttl: options?.ttlMs ?? this.defaultTTL,
            tags: new Set(options?.tags || []),
          });
        }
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
    options?: { ttlMs?: number; forceRefresh?: boolean; tags?: string[]; signal?: AbortSignal }
  ): Promise<T> {
    const { ttlMs, forceRefresh = false, tags = [], signal } = options || {};
    if (!forceRefresh && this.isFresh(key)) {
      const cached = this.get<T>(key);
      if (cached !== null && cached !== undefined) {
        return cached;
      }
    }
    return this.deduplicate(key, fetcher, { ttlMs, tags, signal });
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
    this.bumpSessionGeneration();
  }
}

export const apiCache = new ApiCacheService();
export default apiCache;
