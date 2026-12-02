import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  DataAsset,
  DataAssetType,
  DataClassification,
  DataAssetStatus,
} from './entities/data-asset.entity';
import {
  DataQualityRule,
  QualityDimension,
  RuleType,
  RuleSeverity,
} from './entities/data-quality-rule.entity';
import { DataQualityResult } from './entities/data-quality-result.entity';
import { DataLineage, LineageType } from './entities/data-lineage.entity';
import {
  DataClassificationRecord,
  ClassificationMethod,
} from './entities/data-classification.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

// Common PII detection patterns used by rule-based classification.
const PII_PATTERNS: Record<string, RegExp> = {
  email: /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/,
  phone: /^\+?[0-9]{10,15}$/,
  aadhaar: /^[0-9]{12}$/,
  pan: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/,
  credit_card: /^[0-9]{13,19}$/,
  ip_address: /^[0-9]{1,3}(\.[0-9]{1,3}){3}$/,
  ssn: /^[0-9]{3}-[0-9]{2}-[0-9]{4}$/,
};

const PII_KEYWORDS = [
  'email', 'phone', 'mobile', 'aadhaar', 'pan', 'ssn', 'password',
  'address', 'dob', 'birth', 'name', 'account', 'card', 'cvv', 'pin',
  'passport', 'license', 'salary', 'medical', 'health',
];

@Injectable()
export class DataGovernancePlatformService {
  constructor(
    @InjectRepository(DataAsset)
    private readonly assetRepository: Repository<DataAsset>,
    @InjectRepository(DataQualityRule)
    private readonly ruleRepository: Repository<DataQualityRule>,
    @InjectRepository(DataQualityResult)
    private readonly resultRepository: Repository<DataQualityResult>,
    @InjectRepository(DataLineage)
    private readonly lineageRepository: Repository<DataLineage>,
    @InjectRepository(DataClassificationRecord)
    private readonly classificationRepository: Repository<DataClassificationRecord>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ==================== DATA ASSETS ====================

  async registerAsset(
    organizationId: string,
    userId: string,
    data: {
      fqn: string;
      name: string;
      description?: string;
      type?: DataAssetType;
      classification?: DataClassification;
      domain?: string;
      subdomain?: string;
      location?: Partial<DataAsset['location']>;
      schema?: Partial<DataAsset['schema']>;
      tags?: string[];
      metadata?: Record<string, unknown>;
    },
  ): Promise<DataAsset> {
    const org = await this.organizationRepository.findOne({ where: { id: organizationId } });
    if (!org) throw new NotFoundException('Organization not found');

    const existing = await this.assetRepository.findOne({ where: { fqn: data.fqn } });
    if (existing) throw new ConflictException('An asset with this FQN already exists');

    const asset = this.assetRepository.create({
      organizationId,
      fqn: data.fqn,
      name: data.name,
      description: data.description,
      type: data.type ?? DataAssetType.TABLE,
      classification: data.classification ?? DataClassification.INTERNAL,
      status: DataAssetStatus.CATALOGUED,
      domain: data.domain,
      subdomain: data.subdomain,
      location: {
        source: data.location?.source ?? 'manual',
        connectionId: data.location?.connectionId ?? null,
        database: data.location?.database ?? null,
        schema: data.location?.schema ?? null,
        table: data.location?.table ?? null,
        path: data.location?.path ?? null,
        region: data.location?.region ?? null,
        account: data.location?.account ?? null,
      },
      schema: {
        columns: data.schema?.columns ?? [],
        primaryKeys: data.schema?.primaryKeys ?? [],
        foreignKeys: data.schema?.foreignKeys ?? [],
        indexes: data.schema?.indexes ?? [],
        partitions: data.schema?.partitions ?? [],
      },
      statistics: { rowCount: null, sizeBytes: null, columnCount: (data.schema?.columns ?? []).length, nullRate: null, freshnessMinutes: null, lastAnalyzedAt: null, growthRate: null, qualityScore: null },
      ownership: { ownerId: userId, stewardId: null, dataGovernanceTeam: null, businessOwner: null, technicalOwner: null },
      governance: {
        certified: false, certifiedAt: null, certifiedBy: null, certificationExpiry: null,
        retentionDays: null, retentionPolicy: null, legalHold: false,
        allowedPurposes: [], prohibitedPurposes: [], geographicRestrictions: [],
        crossBorderTransfer: false,
      },
      access: {
        visibility: 'internal', allowedRoles: [], allowedTeams: [], allowedUsers: [],
        deniedRoles: [], requireApproval: false, approvalWorkflow: null,
      },
      quality: {
        score: 0,
        dimensions: { completeness: 0, accuracy: 0, consistency: 0, timeliness: 0, validity: 0, uniqueness: 0 },
        issues: [], lastCheckedAt: null,
      },
      usage: { viewCount: 0, queryCount: 0, uniqueUsers: 0, lastAccessedAt: null, topQueries: [], popularityScore: 0, costAttribution: {} },
      tags: data.tags ?? [],
      glossaryTerms: [],
      metadata: data.metadata ?? {},
    });

    const saved = await this.assetRepository.save(asset);

    // Auto-classify on registration
    await this.autoClassify(saved.id, organizationId, userId);

    await this.auditService.log({
      action: 'data_asset.registered',
      resourceType: 'data_asset',
      resourceId: saved.id,
      userId,
      organizationId,
      metadata: { fqn: saved.fqn, type: saved.type },
    });
    this.eventEmitter.emit('data_asset.registered', { asset: saved, userId });
    return saved;
  }

  async getAsset(id: string, organizationId: string): Promise<DataAsset> {
    const asset = await this.assetRepository.findOne({
      where: { id, organizationId },
      relations: ['qualityRules'],
    });
    if (!asset) throw new NotFoundException('Data asset not found');
    return asset;
  }

  async listAssets(
    organizationId: string,
    options: {
      search?: string;
      type?: DataAssetType;
      classification?: DataClassification;
      domain?: string;
      status?: DataAssetStatus;
      tags?: string[];
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ assets: DataAsset[]; total: number }> {
    const qb = this.assetRepository.createQueryBuilder('asset')
      .where('asset.organizationId = :organizationId', { organizationId });

    if (options.search) {
      qb.andWhere('(asset.name ILIKE :search OR asset.fqn ILIKE :search OR asset.description ILIKE :search)', { search: `%${options.search}%` });
    }
    if (options.type) qb.andWhere('asset.type = :type', { type: options.type });
    if (options.classification) qb.andWhere('asset.classification = :classification', { classification: options.classification });
    if (options.domain) qb.andWhere('asset.domain = :domain', { domain: options.domain });
    if (options.status) qb.andWhere('asset.status = :status', { status: options.status });
    if (options.tags && options.tags.length) qb.andWhere('asset.tags && :tags', { tags: options.tags });

    qb.orderBy('asset.createdAt', 'DESC');
    const page = options.page ?? 1;
    const limit = options.limit ?? 20;
    qb.skip((page - 1) * limit).take(limit);
    const [assets, total] = await qb.getManyAndCount();
    return { assets, total };
  }

  async certifyAsset(id: string, organizationId: string, userId: string, notes?: string): Promise<DataAsset> {
    const asset = await this.getAsset(id, organizationId);
    asset.status = DataAssetStatus.CERTIFIED;
    asset.governance.certified = true;
    asset.governance.certifiedAt = new Date().toISOString();
    asset.governance.certifiedBy = userId;
    const saved = await this.assetRepository.save(asset);
    await this.auditService.log({
      action: 'data_asset.certified', resourceType: 'data_asset', resourceId: id,
      userId, organizationId, metadata: { fqn: asset.fqn, notes },
    });
    this.eventEmitter.emit('data_asset.certified', { asset: saved, userId });
    return saved;
  }

  // ==================== CLASSIFICATION ====================

  async autoClassify(assetId: string, organizationId: string, userId: string): Promise<DataClassificationRecord> {
    const asset = await this.getAsset(assetId, organizationId);
    const columns = asset.schema.columns;

    const detectedTypes: Array<{ type: string; field: string; confidence: number; count: number }> = [];
    let piiDetected = false;

    for (const col of columns) {
      const fieldLower = col.name.toLowerCase();
      if (PII_KEYWORDS.some((kw) => fieldLower.includes(kw))) {
        piiDetected = true;
        detectedTypes.push({ type: 'pii', field: col.name, confidence: 0.85, count: 1 });
      }
    }

    const level = piiDetected ? DataClassification.PII : asset.classification;
    const record = this.classificationRepository.create({
      organizationId,
      assetId,
      classifiedById: userId,
      level,
      method: ClassificationMethod.RULE_BASED,
      confidence: piiDetected ? 0.85 : 0.7,
      evidence: {
        patterns: PII_KEYWORDS.filter((kw) => columns.some((c) => c.name.toLowerCase().includes(kw))).map((kw) => ({ pattern: kw, field: '', matches: 1 })),
        keywords: PII_KEYWORDS.filter((kw) => columns.some((c) => c.name.toLowerCase().includes(kw))),
        mlModel: null,
        rules: ['pii_keyword_match', 'column_name_analysis'],
        reasoning: piiDetected ? 'PII-related column names detected' : 'No sensitive patterns detected',
      },
      pii: {
        detected: piiDetected,
        types: detectedTypes,
        handling: piiDetected ? 'mask_and_encrypt' : null,
        maskingRequired: piiDetected,
        encryptionRequired: piiDetected,
      },
      compliance: {
        regulations: piiDetected ? ['GDPR', 'DPDP'] : [],
        retentionDays: null,
        allowedPurposes: [],
        restrictions: piiDetected ? ['no_unrestricted_export'] : [],
        crossBorderTransfer: false,
      },
      review: { requiresReview: piiDetected, reviewedBy: null, reviewedAt: null, approved: false, notes: null },
    });

    const saved = await this.classificationRepository.save(record);
    if (piiDetected && level !== asset.classification) {
      asset.classification = level;
      await this.assetRepository.save(asset);
    }
    this.eventEmitter.emit('data_asset.classified', { record: saved, assetId });
    return saved;
  }

  async setClassification(
    assetId: string,
    organizationId: string,
    userId: string,
    level: DataClassification,
    reason: string,
  ): Promise<DataClassificationRecord> {
    const asset = await this.getAsset(assetId, organizationId);
    const record = this.classificationRepository.create({
      organizationId, assetId, classifiedById: userId, level,
      method: ClassificationMethod.MANUAL, confidence: 1,
      evidence: { patterns: [], keywords: [], mlModel: null, rules: [], reasoning: reason },
      pii: { detected: level === DataClassification.PII, types: [], handling: null, maskingRequired: level === DataClassification.PII, encryptionRequired: level === DataClassification.PII },
      compliance: { regulations: [], retentionDays: null, allowedPurposes: [], restrictions: [], crossBorderTransfer: false },
      review: { requiresReview: false, reviewedBy: userId, reviewedAt: new Date().toISOString(), approved: true, notes: reason },
    });
    const saved = await this.classificationRepository.save(record);
    asset.classification = level;
    await this.assetRepository.save(asset);
    await this.auditService.log({
      action: 'data_asset.reclassified', resourceType: 'data_asset', resourceId: assetId,
      userId, organizationId, metadata: { level, reason },
    });
    return saved;
  }

  async getClassificationHistory(assetId: string, organizationId: string): Promise<DataClassificationRecord[]> {
    return this.classificationRepository.find({
      where: { assetId, organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== QUALITY RULES ====================

  async createQualityRule(
    assetId: string,
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      dimension?: QualityDimension;
      type?: RuleType;
      severity?: RuleSeverity;
      definition: Partial<DataQualityRule['definition']>;
      schedule?: Partial<DataQualityRule['schedule']>;
    },
  ): Promise<DataQualityRule> {
    await this.getAsset(assetId, organizationId);
    const rule = this.ruleRepository.create({
      assetId, organizationId, createdById: userId,
      name: data.name, description: data.description,
      dimension: data.dimension ?? QualityDimension.COMPLETENESS,
      type: data.type ?? RuleType.NOT_NULL,
      severity: data.severity ?? RuleSeverity.WARNING,
      status: true,
      definition: {
        column: data.definition.column ?? null,
        columns: data.definition.columns ?? [],
        condition: data.definition.condition ?? '',
        expectedValue: data.definition.expectedValue ?? null,
        threshold: data.definition.threshold ?? 0.95,
        operator: data.definition.operator ?? 'gte',
        values: data.definition.values ?? [],
        customSql: data.definition.customSql ?? null,
        parameters: data.definition.parameters ?? {},
      },
      schedule: {
        enabled: data.schedule?.enabled ?? true,
        frequency: data.schedule?.frequency ?? 'daily',
        cronExpression: data.schedule?.cronExpression ?? null,
        timezone: data.schedule?.timezone ?? 'UTC',
      },
      alerting: { enabled: true, channels: ['email'], onFailure: true, onThreshold: false, cooldownMinutes: 60 },
      statistics: { totalRuns: 0, passedRuns: 0, failedRuns: 0, averageScore: 0, lastRunAt: null, lastResult: null },
    });
    const saved = await this.ruleRepository.save(rule);
    this.eventEmitter.emit('data_quality_rule.created', { rule: saved, userId });
    return saved;
  }

  async listQualityRules(assetId: string, organizationId: string): Promise<DataQualityRule[]> {
    await this.getAsset(assetId, organizationId);
    return this.ruleRepository.find({ where: { assetId }, order: { createdAt: 'DESC' } });
  }

  async executeQualityRule(
    ruleId: string,
    organizationId: string,
    result: {
      totalRecords: number;
      validRecords: number;
      invalidRecords: number;
      nullCount?: number;
      duplicateCount?: number;
      violations?: DataQualityResult['violations'];
      durationMs?: number;
    },
  ): Promise<DataQualityResult> {
    const rule = await this.ruleRepository.findOne({ where: { id: ruleId, organizationId } });
    if (!rule) throw new NotFoundException('Quality rule not found');

    const score = result.totalRecords > 0 ? result.validRecords / result.totalRecords : 0;
    const passed = score >= rule.definition.threshold;
    const outcome = passed ? 'pass' : (score >= rule.definition.threshold * 0.9 ? 'warning' : 'fail');

    const saved = await this.resultRepository.save(this.resultRepository.create({
      ruleId, assetId: rule.assetId, organizationId,
      executedAt: new Date(),
      result: outcome,
      score,
      metrics: {
        totalRecords: result.totalRecords,
        validRecords: result.validRecords,
        invalidRecords: result.invalidRecords,
        nullCount: result.nullCount ?? 0,
        duplicateCount: result.duplicateCount ?? 0,
        threshold: rule.definition.threshold,
        actualValue: score,
      },
      violations: result.violations ?? [],
      samples: { passing: [], failing: [] },
      durationMs: result.durationMs ?? 0,
    }));

    rule.statistics.totalRuns++;
    if (passed) rule.statistics.passedRuns++; else rule.statistics.failedRuns++;
    rule.statistics.averageScore = (rule.statistics.averageScore * (rule.statistics.totalRuns - 1) + score) / rule.statistics.totalRuns;
    rule.statistics.lastRunAt = new Date().toISOString();
    rule.statistics.lastResult = outcome;
    await this.ruleRepository.save(rule);

    // Update asset quality score
    const asset = await this.assetRepository.findOne({ where: { id: rule.assetId } });
    if (asset) {
      const allResults = await this.resultRepository.find({ where: { assetId: rule.assetId }, order: { executedAt: 'DESC' }, take: 50 });
      asset.quality.score = allResults.length ? allResults.reduce((s, r) => s + r.score, 0) / allResults.length : 0;
      asset.quality.dimensions[rule.dimension.toLowerCase() as keyof typeof asset.quality.dimensions] = asset.quality.score * 100;
      asset.quality.lastCheckedAt = new Date().toISOString();
      await this.assetRepository.save(asset);
    }

    if (!passed && rule.alerting.enabled && rule.alerting.onFailure) {
      this.eventEmitter.emit('data_quality_rule.failed', { rule, result: saved });
    }
    return saved;
  }

  async getQualityHistory(ruleId: string, organizationId: string, limit = 50): Promise<DataQualityResult[]> {
    return this.resultRepository.find({
      where: { ruleId, organizationId },
      order: { executedAt: 'DESC' },
      take: limit,
    });
  }

  // ==================== LINEAGE ====================

  async createLineage(
    organizationId: string,
    data: {
      sourceAssetId: string;
      targetAssetId: string;
      type?: LineageType;
      transformation?: Partial<DataLineage['transformation']>;
      columnMapping?: DataLineage['columnMapping'];
      process?: Partial<DataLineage['process']>;
      metadata?: Record<string, unknown>;
    },
  ): Promise<DataLineage> {
    if (data.sourceAssetId === data.targetAssetId) {
      throw new BadRequestException('Source and target assets must differ');
    }
    await this.getAsset(data.sourceAssetId, organizationId);
    await this.getAsset(data.targetAssetId, organizationId);

    const existing = await this.lineageRepository.findOne({
      where: { sourceAssetId: data.sourceAssetId, targetAssetId: data.targetAssetId },
    });
    if (existing) throw new ConflictException('Lineage already exists');

    const lineage = this.lineageRepository.create({
      sourceAssetId: data.sourceAssetId,
      targetAssetId: data.targetAssetId,
      organizationId,
      type: data.type ?? LineageType.TRANSFORM,
      transformation: {
        description: data.transformation?.description ?? '',
        logic: data.transformation?.logic ?? '',
        query: data.transformation?.query ?? null,
        language: data.transformation?.language ?? 'sql',
        codeUrl: data.transformation?.codeUrl ?? null,
      },
      columnMapping: data.columnMapping ?? [],
      process: {
        id: data.process?.id ?? null,
        name: data.process?.name ?? null,
        type: data.process?.type ?? null,
        schedule: data.process?.schedule ?? null,
        owner: data.process?.owner ?? null,
        lastRunAt: data.process?.lastRunAt ?? null,
        lastRunStatus: data.process?.lastRunStatus ?? null,
      },
      metadata: data.metadata ?? {},
    });
    const saved = await this.lineageRepository.save(lineage);
    this.eventEmitter.emit('data_lineage.created', { lineage: saved });
    return saved;
  }

  async getUpstreamLineage(assetId: string, organizationId: string): Promise<DataLineage[]> {
    return this.lineageRepository.find({
      where: { targetAssetId: assetId, organizationId },
      relations: ['sourceAsset'],
    });
  }

  async getDownstreamLineage(assetId: string, organizationId: string): Promise<DataLineage[]> {
    return this.lineageRepository.find({
      where: { sourceAssetId: assetId, organizationId },
      relations: ['targetAsset'],
    });
  }

  async getLineageGraph(assetId: string, organizationId: string, depth = 3): Promise<any> {
    await this.getAsset(assetId, organizationId);
    const nodes = new Map<string, { id: string; name: string; fqn: string; type: string }>();
    const edges: Array<{ source: string; target: string; type: string }> = [];
    const visited = new Set<string>();

    const traverse = async (id: string, currentDepth: number, direction: 'up' | 'down' | 'both') => {
      if (currentDepth > depth || visited.has(`${id}-${direction}`)) return;
      visited.add(`${id}-${direction}`);
      const asset = await this.assetRepository.findOne({ where: { id, organizationId } });
      if (asset && !nodes.has(id)) {
        nodes.set(id, { id: asset.id, name: asset.name, fqn: asset.fqn, type: asset.type });
      }
      if (direction === 'up' || direction === 'both') {
        const upstream = await this.getUpstreamLineage(id, organizationId);
        for (const l of upstream) {
          edges.push({ source: l.sourceAssetId, target: l.targetAssetId, type: l.type });
          await traverse(l.sourceAssetId, currentDepth + 1, 'up');
        }
      }
      if (direction === 'down' || direction === 'both') {
        const downstream = await this.getDownstreamLineage(id, organizationId);
        for (const l of downstream) {
          edges.push({ source: l.sourceAssetId, target: l.targetAssetId, type: l.type });
          await traverse(l.targetAssetId, currentDepth + 1, 'down');
        }
      }
    };

    await traverse(assetId, 0, 'both');
    return { nodes: [...nodes.values()], edges, rootAssetId: assetId, depth };
  }

  // ==================== ANALYTICS ====================

  async getGovernanceMetrics(organizationId: string): Promise<any> {
    const [assets, rules, classifications] = await Promise.all([
      this.assetRepository.find({ where: { organizationId } }),
      this.ruleRepository.find({ where: { organizationId } }),
      this.classificationRepository.find({ where: { organizationId } }),
    ]);

    const byClassification = Object.values(DataClassification).reduce((acc, c) => {
      acc[c] = assets.filter((a) => a.classification === c).length;
      return acc;
    }, {} as Record<string, number>);

    const byType = Object.values(DataAssetType).reduce((acc, t) => {
      acc[t] = assets.filter((a) => a.type === t).length;
      return acc;
    }, {} as Record<string, number>);

    const certified = assets.filter((a) => a.governance.certified).length;
    const avgQuality = assets.length ? assets.reduce((s, a) => s + a.quality.score, 0) / assets.length : 0;
    const piiAssets = classifications.filter((c) => c.pii.detected).length;

    return {
      totalAssets: assets.length,
      certifiedAssets: certified,
      certificationRate: assets.length ? (certified / assets.length) * 100 : 0,
      byClassification,
      byType,
      averageQualityScore: Math.round(avgQuality * 100) / 100,
      qualityRules: rules.length,
      activeQualityRules: rules.filter((r) => r.status).length,
      piiAssets,
      piiRate: classifications.length ? (piiAssets / classifications.length) * 100 : 0,
      lineageEdges: await this.lineageRepository.count({ where: { organizationId } }),
    };
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async refreshQualityScores(): Promise<void> {
    const assets = await this.assetRepository.find({ where: { status: DataAssetStatus.CERTIFIED } });
    for (const asset of assets) {
      const results = await this.resultRepository.find({
        where: { assetId: asset.id },
        order: { executedAt: 'DESC' },
        take: 100,
      });
      if (results.length) {
        asset.quality.score = results.reduce((s, r) => s + r.score, 0) / results.length;
        asset.quality.lastCheckedAt = new Date().toISOString();
        await this.assetRepository.save(asset);
      }
    }
    this.eventEmitter.emit('data_governance.quality_refreshed', { count: assets.length });
  }
}