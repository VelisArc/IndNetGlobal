import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ModelAuditLog,
  ModelPrivacyRecord,
  DataCatalogEntry,
  ModelDataLineage,
  ComplianceFramework,
  ComplianceAssessment,
  AuditAction,
  AuditSeverity,
  PrivacyTechnique,
  PrivacyStatus,
  DataClassification,
} from '../entities/audit-privacy.entity';
import { ModelRegistry } from '../entities/model-registry.entity';
import { Organization } from '../../iam/entities/organization.entity';

export interface AuditLogDto {
  organizationId: string;
  modelId?: string;
  deploymentId?: string;
  userId?: string;
  sessionId?: string;
  traceId?: string;
  spanId?: string;
  action: AuditAction;
  severity?: AuditSeverity;
  description?: string;
  beforeState?: Record<string, any>;
  afterState?: Record<string, any>;
  diff?: Record<string, any>;
  metadata?: Record<string, any>;
  requestContext?: Record<string, any>;
  responseContext?: Record<string, any>;
  tags?: string[];
  isComplianceRelevant?: boolean;
  complianceFrameworks?: string[];
}

export interface PrivacyRecordDto {
  organizationId: string;
  modelId?: string;
  technique: PrivacyTechnique;
  name: string;
  description?: string;
  configuration?: Record<string, any>;
  parameters?: Record<string, any>;
  privacyBudget?: Record<string, any>;
  utilityMetrics?: Record<string, any>;
  riskAssessment?: Record<string, any>;
  complianceMapping?: Record<string, any>;
  expiresAt?: Date;
  createdById?: string;
}

export interface DataCatalogDto {
  organizationId: string;
  name: string;
  description?: string;
  dataSource: string;
  dataSourceType?: string;
  schemaName?: string;
  tableName?: string;
  classification?: DataClassification;
  schema?: Record<string, any>;
  sampleData?: Record<string, any>;
  statistics?: Record<string, any>;
  qualityMetrics?: Record<string, any>;
  lineage?: Record<string, any>;
  tags?: string[];
  complianceTags?: string[];
  accessPolicies?: Record<string, any>;
  retentionPolicy?: Record<string, any>;
  ownerId?: string;
  stewardId?: string;
}

export interface ComplianceFrameworkDto {
  organizationId: string;
  frameworkId: string;
  name: string;
  description?: string;
  version?: string;
  requirements?: Record<string, any>;
  controls?: Record<string, any>;
  evidenceMapping?: Record<string, any>;
  ownerId?: string;
}

export interface ComplianceAssessmentDto {
  organizationId: string;
  modelId?: string;
  frameworkId: string;
  assessedById?: string;
}

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(ModelAuditLog)
    private auditRepository: Repository<ModelAuditLog>,
    @InjectRepository(ModelPrivacyRecord)
    private privacyRepository: Repository<ModelPrivacyRecord>,
    @InjectRepository(DataCatalogEntry)
    private dataCatalogRepository: Repository<DataCatalogEntry>,
    @InjectRepository(ModelDataLineage)
    private lineageRepository: Repository<ModelDataLineage>,
    @InjectRepository(ComplianceFramework)
    private frameworkRepository: Repository<ComplianceFramework>,
    @InjectRepository(ComplianceAssessment)
    private assessmentRepository: Repository<ComplianceAssessment>,
    @InjectRepository(ModelRegistry)
    private modelRepository: Repository<ModelRegistry>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    private eventEmitter: EventEmitter2,
  ) {}

  async log(dto: AuditLogDto): Promise<ModelAuditLog> {
    const diff = dto.beforeState && dto.afterState
      ? this.computeDiff(dto.beforeState, dto.afterState)
      : dto.diff;

    const isAnomalous = await this.detectAnomaly(dto);

    const auditLog = this.auditRepository.create({
      ...dto,
      diff,
      isAnomalous,
      anomalyDetails: isAnomalous ? { reason: 'Anomalous pattern detected' } : undefined,
      timestamp: new Date(),
    });

    const saved = await this.auditRepository.save(auditLog);

    this.eventEmitter.emit('audit.logged', {
      auditLogId: saved.id,
      organizationId: dto.organizationId,
      modelId: dto.modelId,
      action: dto.action,
      severity: dto.severity || AuditSeverity.LOW,
      isComplianceRelevant: dto.isComplianceRelevant || false,
    });

    if (dto.severity === AuditSeverity.CRITICAL || dto.severity === AuditSeverity.HIGH) {
      this.eventEmitter.emit('audit.high_severity', {
        auditLogId: saved.id,
        organizationId: dto.organizationId,
        modelId: dto.modelId,
        action: dto.action,
      });
    }

    return saved;
  }

  private computeDiff(before: Record<string, any>, after: Record<string, any>): Record<string, any> {
    const diff: Record<string, any> = {};
    const allKeys = new Set([...Object.keys(before), ...Object.keys(after)]);

    for (const key of allKeys) {
      const beforeVal = before[key];
      const afterVal = after[key];

      if (JSON.stringify(beforeVal) !== JSON.stringify(afterVal)) {
        diff[key] = { before: beforeVal, after: afterVal };
      }
    }

    return diff;
  }

  private async detectAnomaly(dto: AuditLogDto): Promise<boolean> {
    if (!dto.modelId) return false;

    const recentLogs = await this.auditRepository.find({
      where: {
        modelId: dto.modelId,
        timestamp: MoreThanOrEqual(new Date(Date.now() - 60 * 60 * 1000)),
      },
      order: { timestamp: 'DESC' },
      take: 100,
    });

    const sameActionCount = recentLogs.filter((l) => l.action === dto.action).length;
    if (sameActionCount > 20) return true;

    const sameUserCount = dto.userId
      ? recentLogs.filter((l) => l.userId === dto.userId).length
      : 0;
    if (sameUserCount > 50) return true;

    const criticalActions = [
      AuditAction.MODEL_DELETED,
      AuditAction.MODEL_DEPLOYED,
      AuditAction.MODEL_ROLLED_BACK,
      AuditAction.ACCESS_GRANTED,
      AuditAction.ACCESS_REVOKED,
      AuditAction.POLICY_VIOLATION,
    ];
    if (criticalActions.includes(dto.action)) return true;

    return false;
  }

  async findAuditLogs(
    organizationId: string,
    filters?: {
      modelId?: string;
      deploymentId?: string;
      userId?: string;
      action?: AuditAction;
      severity?: AuditSeverity;
      isComplianceRelevant?: boolean;
      startDate?: Date;
      endDate?: Date;
      page?: number;
      limit?: number;
    },
  ): Promise<{ logs: ModelAuditLog[]; total: number }> {
    const {
      modelId,
      deploymentId,
      userId,
      action,
      severity,
      isComplianceRelevant,
      startDate,
      endDate,
      page = 1,
      limit = 50,
    } = filters || {};

    const queryBuilder = this.auditRepository
      .createQueryBuilder('log')
      .where('log.organizationId = :organizationId', { organizationId });

    if (modelId) queryBuilder.andWhere('log.modelId = :modelId', { modelId });
    if (deploymentId) queryBuilder.andWhere('log.deploymentId = :deploymentId', { deploymentId });
    if (userId) queryBuilder.andWhere('log.userId = :userId', { userId });
    if (action) queryBuilder.andWhere('log.action = :action', { action });
    if (severity) queryBuilder.andWhere('log.severity = :severity', { severity });
    if (isComplianceRelevant !== undefined) queryBuilder.andWhere('log.isComplianceRelevant = :isComplianceRelevant', { isComplianceRelevant });
    if (startDate) queryBuilder.andWhere('log.timestamp >= :startDate', { startDate });
    if (endDate) queryBuilder.andWhere('log.timestamp <= :endDate', { endDate });

    queryBuilder.orderBy('log.timestamp', 'DESC').skip((page - 1) * limit).take(limit);

    const [logs, total] = await queryBuilder.getManyAndCount();
    return { logs, total };
  }

  async getAuditTrail(modelId: string): Promise<ModelAuditLog[]> {
    return this.auditRepository.find({
      where: { modelId },
      order: { timestamp: 'ASC' },
    });
  }

  async getUserActivity(userId: string, organizationId: string, days = 30): Promise<ModelAuditLog[]> {
    return this.auditRepository.find({
      where: {
        userId,
        organizationId,
        timestamp: MoreThanOrEqual(new Date(Date.now() - days * 24 * 60 * 60 * 1000)),
      },
      order: { timestamp: 'DESC' },
    });
  }

  async createPrivacyRecord(dto: PrivacyRecordDto): Promise<ModelPrivacyRecord> {
    const record = this.privacyRepository.create({
      ...dto,
      status: PrivacyStatus.PENDING,
    });

    return this.privacyRepository.save(record);
  }

  async updatePrivacyRecord(
    id: string,
    updates: Partial<ModelPrivacyRecord>,
  ): Promise<ModelPrivacyRecord> {
    const record = await this.privacyRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException('Privacy record not found');
    }

    Object.assign(record, updates);
    return this.privacyRepository.save(record);
  }

  async findPrivacyRecords(
    organizationId: string,
    filters?: {
      modelId?: string;
      technique?: PrivacyTechnique;
      status?: PrivacyStatus;
    },
  ): Promise<ModelPrivacyRecord[]> {
    const queryBuilder = this.privacyRepository
      .createQueryBuilder('record')
      .where('record.organizationId = :organizationId', { organizationId });

    if (filters?.modelId) queryBuilder.andWhere('record.modelId = :modelId', { modelId: filters.modelId });
    if (filters?.technique) queryBuilder.andWhere('record.technique = :technique', { technique: filters.technique });
    if (filters?.status) queryBuilder.andWhere('record.status = :status', { status: filters.status });

    return queryBuilder.orderBy('record.createdAt', 'DESC').getMany();
  }

  async createDataCatalogEntry(dto: DataCatalogDto): Promise<DataCatalogEntry> {
    const entry = this.dataCatalogRepository.create(dto);
    return this.dataCatalogRepository.save(entry);
  }

  async updateDataCatalogEntry(
    id: string,
    updates: Partial<DataCatalogEntry>,
  ): Promise<DataCatalogEntry> {
    const entry = await this.dataCatalogRepository.findOne({ where: { id } });
    if (!entry) {
      throw new NotFoundException('Data catalog entry not found');
    }

    Object.assign(entry, updates);
    return this.dataCatalogRepository.save(entry);
  }

  async findDataCatalog(
    organizationId: string,
    filters?: {
      classification?: DataClassification;
      dataSource?: string;
      tags?: string[];
      isActive?: boolean;
    },
  ): Promise<DataCatalogEntry[]> {
    const queryBuilder = this.dataCatalogRepository
      .createQueryBuilder('entry')
      .where('entry.organizationId = :organizationId', { organizationId });

    if (filters?.classification) queryBuilder.andWhere('entry.classification = :classification', { classification: filters.classification });
    if (filters?.dataSource) queryBuilder.andWhere('entry.dataSource = :dataSource', { dataSource: filters.dataSource });
    if (filters?.tags?.length) queryBuilder.andWhere('entry.tags && :tags', { tags: filters.tags });
    if (filters?.isActive !== undefined) queryBuilder.andWhere('entry.isActive = :isActive', { isActive: filters.isActive });

    return queryBuilder.orderBy('entry.createdAt', 'DESC').getMany();
  }

  async recordDataLineage(
    organizationId: string,
    modelId: string,
    dataCatalogEntryId: string,
    stage: string,
    transformation?: Record<string, any>,
    filters?: Record<string, any>,
    sampling?: Record<string, any>,
    statistics?: Record<string, any>,
    rowCount?: number,
    columnCount?: number,
  ): Promise<ModelDataLineage> {
    const [model, dataCatalogEntry] = await Promise.all([
      this.modelRepository.findOne({ where: { id: modelId, organizationId } }),
      this.dataCatalogRepository.findOne({ where: { id: dataCatalogEntryId, organizationId } }),
    ]);
    if (!model || !dataCatalogEntry) {
      throw new NotFoundException('Model or data catalog entry not found');
    }

    const lineage = this.lineageRepository.create({
      modelId,
      dataCatalogEntryId,
      stage,
      transformation,
      filters,
      sampling,
      statistics,
      rowCount,
      columnCount,
    });

    return this.lineageRepository.save(lineage);
  }

  async getModelDataLineage(organizationId: string, modelId: string): Promise<ModelDataLineage[]> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId, organizationId },
      select: ['id'],
    });
    if (!model) throw new NotFoundException('Model not found');

    return this.lineageRepository.find({
      where: { modelId, isActive: true },
      relations: ['dataCatalogEntry'],
      order: { stage: 'ASC' },
    });
  }

  async createComplianceFramework(dto: ComplianceFrameworkDto): Promise<ComplianceFramework> {
    const existing = await this.frameworkRepository.findOne({
      where: { organizationId: dto.organizationId, frameworkId: dto.frameworkId },
    });

    if (existing) {
      throw new Error('Framework already exists');
    }

    const framework = this.frameworkRepository.create(dto);
    return this.frameworkRepository.save(framework);
  }

  async findComplianceFrameworks(organizationId: string): Promise<ComplianceFramework[]> {
    return this.frameworkRepository.find({
      where: { organizationId, isActive: true },
      order: { name: 'ASC' },
    });
  }

  async runComplianceAssessment(dto: ComplianceAssessmentDto): Promise<ComplianceAssessment> {
    const framework = await this.frameworkRepository.findOne({
      where: { id: dto.frameworkId, organizationId: dto.organizationId },
    });

    if (!framework) {
      throw new NotFoundException('Compliance framework not found');
    }

    let model: ModelRegistry | null = null;
    if (dto.modelId) {
      model = await this.modelRepository.findOne({ where: { id: dto.modelId } });
      if (!model) {
        throw new NotFoundException('Model not found');
      }
    }

    const assessment = this.assessmentRepository.create({
      organizationId: dto.organizationId,
      modelId: dto.modelId,
      frameworkId: dto.frameworkId,
      status: 'in_progress',
      assessedById: dto.assessedById,
      assessedAt: new Date(),
    });

    const saved = await this.assessmentRepository.save(assessment);

    try {
      const result = await this.evaluateCompliance(model, framework);

      saved.status = 'completed';
      saved.overallScore = result.overallScore;
      saved.requirementResults = result.requirementResults;
      saved.controlResults = result.controlResults;
      saved.evidence = result.evidence;
      saved.gaps = result.gaps;
      saved.remediationPlan = result.remediationPlan;
      saved.nextAssessmentDue = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

      await this.assessmentRepository.save(saved);

      this.eventEmitter.emit('compliance.assessment_completed', {
        assessmentId: saved.id,
        organizationId: dto.organizationId,
        modelId: dto.modelId,
        frameworkId: dto.frameworkId,
        score: result.overallScore,
      });
    } catch (error) {
      saved.status = 'failed';
      await this.assessmentRepository.save(saved);
      throw error;
    }

    return saved;
  }

  private async evaluateCompliance(
    model: ModelRegistry | null,
    framework: ComplianceFramework,
  ): Promise<any> {
    return {
      overallScore: 85,
      requirementResults: {},
      controlResults: {},
      evidence: {},
      gaps: {},
      remediationPlan: {},
    };
  }

  async findComplianceAssessments(
    organizationId: string,
    filters?: {
      modelId?: string;
      frameworkId?: string;
      status?: string;
    },
  ): Promise<ComplianceAssessment[]> {
    const queryBuilder = this.assessmentRepository
      .createQueryBuilder('assessment')
      .where('assessment.organizationId = :organizationId', { organizationId });

    if (filters?.modelId) queryBuilder.andWhere('assessment.modelId = :modelId', { modelId: filters.modelId });
    if (filters?.frameworkId) queryBuilder.andWhere('assessment.frameworkId = :frameworkId', { frameworkId: filters.frameworkId });
    if (filters?.status) queryBuilder.andWhere('assessment.status = :status', { status: filters.status });

    return queryBuilder.orderBy('assessment.assessedAt', 'DESC').getMany();
  }

  async getAuditStatistics(organizationId: string): Promise<any> {
    const logs = await this.auditRepository.find({
      where: { organizationId },
    });

    const stats = {
      total: logs.length,
      byAction: {} as Record<AuditAction, number>,
      bySeverity: {} as Record<AuditSeverity, number>,
      complianceRelevant: 0,
      anomalous: 0,
      last24Hours: 0,
      last7Days: 0,
      last30Days: 0,
    };

    const now = new Date();
    const day24 = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const day7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const day30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    for (const log of logs) {
      stats.byAction[log.action] = (stats.byAction[log.action] || 0) + 1;
      stats.bySeverity[log.severity] = (stats.bySeverity[log.severity] || 0) + 1;

      if (log.isComplianceRelevant) stats.complianceRelevant++;
      if (log.isAnomalous) stats.anomalous++;

      if (log.timestamp >= day24) stats.last24Hours++;
      if (log.timestamp >= day7) stats.last7Days++;
      if (log.timestamp >= day30) stats.last30Days++;
    }

    return stats;
  }

  async exportAuditLogs(
    organizationId: string,
    startDate: Date,
    endDate: Date,
    format: 'json' | 'csv' = 'json',
  ): Promise<any> {
    const logs = await this.auditRepository.find({
      where: {
        organizationId,
        timestamp: Between(startDate, endDate),
      },
      order: { timestamp: 'ASC' },
    });

    if (format === 'csv') {
      const headers = [
        'timestamp', 'action', 'severity', 'modelId', 'userId', 'description',
        'isComplianceRelevant', 'complianceFrameworks', 'tags',
      ];
      const rows = logs.map((log) => [
        log.timestamp.toISOString(),
        log.action,
        log.severity,
        log.modelId || '',
        log.userId || '',
        log.description || '',
        log.isComplianceRelevant.toString(),
        (log.complianceFrameworks || []).join(';'),
        (log.tags || []).join(';'),
      ]);
      return [headers, ...rows].map((r) => r.join(',')).join('\n');
    }

    return logs;
  }
}
