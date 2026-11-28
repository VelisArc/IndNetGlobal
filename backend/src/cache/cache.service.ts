import { Injectable } from '@nestjs/common';

interface CacheEntry<T> {
  value: T;
  expiresAt: number | null;
}

/** Small process-local cache used for short-lived query results and translations. */
@Injectable()
export class CacheService {
  private readonly entries = new Map<string, CacheEntry<unknown>>();

  async get<T>(key: string): Promise<T | undefined> {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const ttl = Number(ttlSeconds);
    this.entries.set(key, {
      value,
      expiresAt: Number.isFinite(ttl) && ttl > 0 ? Date.now() + ttl * 1000 : null,
    });
  }

  async delete(key: string): Promise<void> {
    this.entries.delete(key);
  }

  async deletePattern(pattern: string): Promise<void> {
    const expression = new RegExp(
      `^${pattern.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`,
    );
    for (const key of this.entries.keys()) {
      if (expression.test(key)) this.entries.delete(key);
    }
  }

  async invalidateCache(): Promise<void> {
    this.entries.clear();
  }
}
