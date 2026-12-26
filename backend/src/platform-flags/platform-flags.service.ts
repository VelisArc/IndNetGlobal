import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { PlatformFeatureFlag } from './entities/platform-feature-flag.entity';

export interface FeatureFlagDefault {
  key: string;
  label: string;
  description: string;
  category: string;
  enabled: boolean;
  enforced: boolean;
}

/**
 * Canonical flag defaults. These are seeded into the database on first use;
 * the database becomes the source of truth afterwards.
 */
export const FEATURE_FLAG_DEFAULTS: FeatureFlagDefault[] = [
  {
    key: 'public_registration',
    label: 'Public Self-Registration',
    description:
      'Allow new buyers and suppliers to register through the public portal.',
    category: 'Access',
    enabled: true,
    enforced: true,
  },
  {
    key: 'require_email_verification',
    label: 'Mandatory Email OTP Verification',
    description:
      'When enabled, accounts must verify their email before they can sign in.',
    category: 'Security',
    enabled: false,
    enforced: true,
  },
  {
    key: 'chat_direct_messaging',
    label: 'B2B Partner Direct Messaging',
    description:
      'Enable encrypted direct conversations between verified ecosystem partners.',
    category: 'Communication',
    enabled: true,
    enforced: true,
  },
  {
    key: 'instant_po_generation',
    label: 'Automatic Purchase Order Generation',
    description:
      'Generate purchase orders after quote acceptance through the approval workflow.',
    category: 'Procurement',
    enabled: false,
    enforced: true,
  },
  {
    key: 'rfq_attachments',
    label: 'Inquiry & RFQ Document Attachments',
    description:
      'Permit technical blueprints and specification documents to be created for RFQs.',
    category: 'Procurement',
    enabled: true,
    enforced: true,
  },
  {
    key: 'geo_route_optimization',
    label: 'Geo Logistics & Route Optimization',
    description: 'Allow radius/route optimisation searches over geo listings.',
    category: 'Logistics',
    enabled: true,
    enforced: true,
  },
  {
    key: 'maintenance_mode',
    label: 'Scheduled Maintenance Mode',
    description:
      'Restrict public and workspace traffic during maintenance windows. Auth and admin routes stay reachable so operators can turn it off.',
    category: 'System',
    enabled: false,
    enforced: true,
  },
  {
    key: 'ai_assistant_auto_suggest',
    label: 'AI Sourcing & Market Insights',
    description:
      'Provide proactive AI-driven procurement advice and commodity price tracking.',
    category: 'Intelligence',
    enabled: true,
    enforced: true,
  },
];

@Injectable()
export class PlatformFlagsService {
  private readonly logger = new Logger(PlatformFlagsService.name);
  private readonly cache = new Map<
    string,
    { value: boolean; expiresAt: number }
  >();
  private readonly cacheTtlMs = 15_000;
  private seedPromise: Promise<void> | null = null;

  constructor(
    @InjectRepository(PlatformFeatureFlag)
    private readonly repo: Repository<PlatformFeatureFlag>,
  ) {}

  private defaultFor(key: string): FeatureFlagDefault | undefined {
    return FEATURE_FLAG_DEFAULTS.find((flag) => flag.key === key);
  }

  /** Insert any missing defaults without overwriting an operator's choice. */
  private ensureSeeded(): Promise<void> {
    if (this.seedPromise === undefined) {
      this.seedPromise = (async () => {
        try {
          const existing = await this.repo.find({ select: ['key'] });
          const present = new Set(existing.map((row) => row.key));
          const missing = FEATURE_FLAG_DEFAULTS.filter(
            (flag) => !present.has(flag.key),
          );
          if (missing.length) {
            await this.repo.save(
              missing.map((flag) =>
                this.repo.create({
                  ...flag,
                  updated_by: null,
                }),
              ),
            );
          }
        } catch (error) {
          this.logger.warn(
            `Feature flag seed skipped: ${(error as Error).message}`,
          );
        }
      })();
    }
    return this.seedPromise;
  }

  async isEnabled(key: string): Promise<boolean> {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    await this.ensureSeeded();
    let value = this.defaultFor(key)?.enabled ?? true;
    try {
      const row = await this.repo.findOne({ where: { key } });
      if (row) value = row.enabled;
    } catch (error) {
      // Never fail a request because the flag table is unavailable; fall back
      // to the default for this key.
      this.logger.warn(
        `Feature flag read failed for ${key}: ${(error as Error).message}`,
      );
    }
    this.cache.set(key, {
      value,
      expiresAt: Date.now() + this.cacheTtlMs,
    });
    return value;
  }

  /** Financial automation must be explicitly enabled in the persisted flag. */
  async isEnforcedEnabled(key: string, manager?: EntityManager): Promise<boolean> {
    try {
      const repo = manager ? manager.getRepository(PlatformFeatureFlag) : this.repo;
      const row = await repo.findOne({ where: { key }, select: ['enabled', 'enforced'] });
      return row?.enabled === true && row.enforced === true;
    } catch {
      this.logger.warn(`Could not verify enforced feature flag ` + key);
      throw new ServiceUnavailableException('Could not verify purchase order automation settings');
    }
  }

  async list(): Promise<PlatformFeatureFlag[]> {
    await this.ensureSeeded();
    return this.repo.find({ order: { category: 'ASC', key: 'ASC' } });
  }

  async setEnabled(
    key: string,
    enabled: boolean,
    actorId?: string,
  ): Promise<PlatformFeatureFlag> {
    if (typeof enabled !== 'boolean') {
      throw new BadRequestException('enabled must be a boolean');
    }
    await this.ensureSeeded();
    let row = await this.repo.findOne({ where: { key } });
    if (!row) {
      const fallback = this.defaultFor(key);
      if (!fallback) {
        throw new NotFoundException(`Feature flag '${key}' not found`);
      }
      row = this.repo.create({
        ...fallback,
        enabled: Boolean(enabled),
        updated_by: actorId ?? null,
      });
    } else {
      row.enabled = Boolean(enabled);
      row.updated_by = actorId ?? null;
    }
    const saved = await this.repo.save(row);
    this.cache.delete(key);
    return saved;
  }

  async reset(actorId?: string): Promise<PlatformFeatureFlag[]> {
    await this.ensureSeeded();
    const rows = await this.repo.find();
    const byKey = new Map(rows.map((row) => [row.key, row]));
    const updated: PlatformFeatureFlag[] = [];
    for (const flag of FEATURE_FLAG_DEFAULTS) {
      const row =
        byKey.get(flag.key) ??
        this.repo.create({
          ...flag,
          updated_by: null,
        });
      row.enabled = flag.enabled;
      row.enforced = flag.enforced;
      row.updated_by = actorId ?? null;
      updated.push(row);
    }
    // One round-trip for the whole flag set instead of a save per row.
    if (updated.length > 0) await this.repo.save(updated);
    this.cache.clear();
    return this.repo.find({ order: { category: 'ASC', key: 'ASC' } });
  }

  invalidate(key?: string): void {
    if (key) this.cache.delete(key);
    else this.cache.clear();
  }
}
