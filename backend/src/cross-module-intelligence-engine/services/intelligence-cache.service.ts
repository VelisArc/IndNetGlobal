import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

interface CacheEntry<T> {
  key: string;
  value: T;
  expiresAt: Date;
  tags: string[];
  tenantId: string;
  accessCount: number;
  lastAccessed: Date;
  size: number;
}

interface CacheConfig {
  maxSize: number;
  defaultTTL: number;
  evictionPolicy: 'lru' | 'lfu' | 'fifo' | 'ttl';
  enableCompression: boolean;
}

@Injectable()
export class IntelligenceCacheService {
  private readonly logger = new Logger(IntelligenceCacheService.name);
  private readonly cache: Map<string, CacheEntry<any>> = new Map();
  private readonly tagIndex: Map<string, Set<string>> = new Map();
  private readonly tenantIndex: Map<string, Set<string>> = new Map();
  private readonly config: CacheConfig;
  private currentSize = 0;

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.config = {
      maxSize: configService.get('INTELLIGENCE_CACHE_MAX_SIZE') || 1000 * 1024 * 1024,
      defaultTTL: configService.get('INTELLIGENCE_CACHE_DEFAULT_TTL') || 3600000,
      evictionPolicy: (configService.get('INTELLIGENCE_CACHE_EVICTION') as any) || 'lru',
      enableCompression: configService.get('INTELLIGENCE_CACHE_COMPRESSION') === 'true',
    };
  }

  async get<T>(key: string, tenantId: string): Promise<T | null> {
    const entry = this.cache.get(key);
    if (!entry) return null;

    if (entry.tenantId !== tenantId) {
      this.logger.warn(`Tenant mismatch for key ${key}`);
      return null;
    }

    if (entry.expiresAt < new Date()) {
      await this.delete(key);
      return null;
    }

    entry.accessCount++;
    entry.lastAccessed = new Date();
    return entry.value;
  }

  async set<T>(key: string, value: T, tenantId: string, options: { ttl?: number; tags?: string[] } = {}): Promise<void> {
    const ttl = options.ttl || this.config.defaultTTL;
    const tags = options.tags || [];
    const size = this.estimateSize(value);

    await this.ensureCapacity(size);

    const entry: CacheEntry<T> = {
      key,
      value,
      expiresAt: new Date(Date.now() + ttl),
      tags,
      tenantId,
      accessCount: 0,
      lastAccessed: new Date(),
      size,
    };

    this.cache.set(key, entry);
    this.currentSize += size;

    for (const tag of tags) {
      if (!this.tagIndex.has(tag)) this.tagIndex.set(tag, new Set());
      this.tagIndex.get(tag)!.add(key);
    }

    if (!this.tenantIndex.has(tenantId)) this.tenantIndex.set(tenantId, new Set());
    this.tenantIndex.get(tenantId)!.add(key);
  }

  async delete(key: string): Promise<boolean> {
    const entry = this.cache.get(key);
    if (!entry) return false;

    this.currentSize -= entry.size;
    this.cache.delete(key);

    for (const tag of entry.tags) {
      const tagKeys = this.tagIndex.get(tag);
      if (tagKeys) {
        tagKeys.delete(key);
        if (tagKeys.size === 0) this.tagIndex.delete(tag);
      }
    }

    const tenantKeys = this.tenantIndex.get(entry.tenantId);
    if (tenantKeys) {
      tenantKeys.delete(key);
      if (tenantKeys.size === 0) this.tenantIndex.delete(entry.tenantId);
    }

    return true;
  }

  async invalidateByTag(tag: string): Promise<number> {
    const keys = this.tagIndex.get(tag);
    if (!keys) return 0;

    let count = 0;
    for (const key of keys) {
      await this.delete(key);
      count++;
    }
    return count;
  }

  async invalidateByTenant(tenantId: string): Promise<number> {
    const keys = this.tenantIndex.get(tenantId);
    if (!keys) return 0;

    let count = 0;
    for (const key of keys) {
      await this.delete(key);
      count++;
    }
    return count;
  }

  async invalidateByPattern(pattern: string): Promise<number> {
    const regex = new RegExp(pattern);
    const keysToDelete: string[] = [];

    for (const key of this.cache.keys()) {
      if (regex.test(key)) {
        keysToDelete.push(key);
      }
    }

    for (const key of keysToDelete) {
      await this.delete(key);
    }

    return keysToDelete.length;
  }

  async getOrSet<T>(key: string, tenantId: string, factory: () => Promise<T>, options: { ttl?: number; tags?: string[] } = {}): Promise<T> {
    const cached = await this.get<T>(key, tenantId);
    if (cached !== null) return cached;

    const value = await factory();
    await this.set(key, value, tenantId, options);
    return value;
  }

  async exists(key: string, tenantId: string): Promise<boolean> {
    const entry = this.cache.get(key);
    if (!entry) return false;
    if (entry.tenantId !== tenantId) return false;
    if (entry.expiresAt < new Date()) {
      await this.delete(key);
      return false;
    }
    return true;
  }

  async getKeysByTag(tag: string): Promise<string[]> {
    return Array.from(this.tagIndex.get(tag) || []);
  }

  async getKeysByTenant(tenantId: string): Promise<string[]> {
    return Array.from(this.tenantIndex.get(tenantId) || []);
  }

  async getStats(): Promise<any> {
    const now = new Date();
    let expired = 0;
    let totalAccess = 0;

    for (const entry of this.cache.values()) {
      if (entry.expiresAt < now) expired++;
      totalAccess += entry.accessCount;
    }

    return {
      entries: this.cache.size,
      currentSizeBytes: this.currentSize,
      maxSizeBytes: this.config.maxSize,
      utilizationPercent: (this.currentSize / this.config.maxSize) * 100,
      expiredEntries: expired,
      totalAccessCount: totalAccess,
      averageAccessCount: this.cache.size > 0 ? totalAccess / this.cache.size : 0,
      uniqueTags: this.tagIndex.size,
      uniqueTenants: this.tenantIndex.size,
      evictionPolicy: this.config.evictionPolicy,
    };
  }

  async clear(): Promise<void> {
    this.cache.clear();
    this.tagIndex.clear();
    this.tenantIndex.clear();
    this.currentSize = 0;
  }

  private async ensureCapacity(requiredSize: number): Promise<void> {
    while (this.currentSize + requiredSize > this.config.maxSize && this.cache.size > 0) {
      await this.evictOne();
    }
  }

  private async evictOne(): Promise<void> {
    let keyToEvict: string | null = null;

    switch (this.config.evictionPolicy) {
      case 'lru':
        let oldestAccess = Date.now();
        for (const [key, entry] of this.cache.entries()) {
          if (entry.lastAccessed.getTime() < oldestAccess) {
            oldestAccess = entry.lastAccessed.getTime();
            keyToEvict = key;
          }
        }
        break;
      case 'lfu':
        let minAccess = Infinity;
        for (const [key, entry] of this.cache.entries()) {
          if (entry.accessCount < minAccess) {
            minAccess = entry.accessCount;
            keyToEvict = key;
          }
        }
        break;
      case 'fifo':
        let oldestEntry = Date.now();
        for (const [key, entry] of this.cache.entries()) {
          if (entry.expiresAt.getTime() < oldestEntry) {
            oldestEntry = entry.expiresAt.getTime();
            keyToEvict = key;
          }
        }
        break;
      case 'ttl':
        let soonestExpiry = Date.now();
        for (const [key, entry] of this.cache.entries()) {
          if (entry.expiresAt.getTime() < soonestExpiry) {
            soonestExpiry = entry.expiresAt.getTime();
            keyToEvict = key;
          }
        }
        break;
    }

    if (keyToEvict) {
      await this.delete(keyToEvict);
    }
  }

  private estimateSize(value: any): number {
    try {
      const str = JSON.stringify(value);
      return str.length * 2;
    } catch {
      return 1024;
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async cleanupExpired(): Promise<void> {
    const now = new Date();
    const expiredKeys: string[] = [];

    for (const [key, entry] of this.cache.entries()) {
      if (entry.expiresAt < now) {
        expiredKeys.push(key);
      }
    }

    for (const key of expiredKeys) {
      await this.delete(key);
    }

    if (expiredKeys.length > 0) {
      this.logger.debug(`Cleaned up ${expiredKeys.length} expired cache entries`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async logCacheStats(): Promise<void> {
    const stats = await this.getStats();
    this.logger.log(`Cache stats: ${stats.entries} entries, ${(stats.utilizationPercent).toFixed(1)}% utilization, ${stats.totalAccessCount} total accesses`);
  }
}