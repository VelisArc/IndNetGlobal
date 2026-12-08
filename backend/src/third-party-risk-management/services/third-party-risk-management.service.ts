import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Not, Repository } from 'typeorm';
import {
  ThirdParty,
  ThirdPartyStatus,
  ThirdPartyTier,
} from '../entities/third-party.entity';
import {
  AssessmentRiskLevel,
  AssessmentStatus,
  RISK_DIMENSION_WEIGHTS,
  ThirdPartyAssessment,
} from '../entities/third-party-assessment.entity';
import {
  MonitoringEventStatus,
  MONITORING_SEVERITY_DELTA,
  MonitoringSeverity,
  ThirdPartyMonitoringEvent,
} from '../entities/third-party-monitoring-event.entity';
import {
  RemediationPriority,
  RemediationStatus,
  ThirdPartyRemediation,
} from '../entities/third-party-remediation.entity';
import {
  CreateAssessmentDto,
  CreateRemediationDto,
  CreateThirdPartyDto,
  IngestMonitoringEventDto,
  ListThirdPartiesDto,
  UpdateAssessmentDto,
  UpdateMonitoringEventDto,
  UpdateRemediationDto,
  UpdateThirdPartyDto,
} from '../dto';

const VALID_TRANSITIONS: Record<ThirdPartyStatus, ThirdPartyStatus[]> = {
  [ThirdPartyStatus.DRAFT]: [ThirdPartyStatus.SCREENING, ThirdPartyStatus.REJECTED],
  [ThirdPartyStatus.SCREENING]: [ThirdPartyStatus.DUE_DILIGENCE, ThirdPartyStatus.REJECTED],
  [ThirdPartyStatus.DUE_DILIGENCE]: [ThirdPartyStatus.APPROVED, ThirdPartyStatus.REJECTED],
  [ThirdPartyStatus.APPROVED]: [ThirdPartyStatus.ACTIVE, ThirdPartyStatus.SUSPENDED],
  [ThirdPartyStatus.ACTIVE]: [ThirdPartyStatus.SUSPENDED],
  [ThirdPartyStatus.SUSPENDED]: [ThirdPartyStatus.ACTIVE],
  [ThirdPartyStatus.REJECTED]: [ThirdPartyStatus.DRAFT],
};

@Injectable()
export class ThirdPartyRiskManagementService {
  constructor(
    @InjectRepository(ThirdParty) private readonly partyRepo: Repository<ThirdParty>,
    @InjectRepository(ThirdPartyAssessment) private readonly assessmentRepo: Repository<ThirdPartyAssessment>,
    @InjectRepository(ThirdPartyMonitoringEvent) private readonly eventRepo: Repository<ThirdPartyMonitoringEvent>,
    @InjectRepository(ThirdPartyRemediation) private readonly remediationRepo: Repository<ThirdPartyRemediation>,
  ) {}

  // ---------- helpers ----------

  private clamp(value: number, min = 0, max = 100): number {
    return Math.min(max, Math.max(min, Number(value) || 0));
  }

  tierFromScore(score: number): ThirdPartyTier {
    if (score >= 75) return ThirdPartyTier.CRITICAL;
    if (score >= 55) return ThirdPartyTier.HIGH;
    if (score >= 30) return ThirdPartyTier.MEDIUM;
    return ThirdPartyTier.LOW;
  }

  levelFromScore(score: number): AssessmentRiskLevel {
    if (score >= 75) return AssessmentRiskLevel.CRITICAL;
    if (score >= 55) return AssessmentRiskLevel.HIGH;
    if (score >= 30) return AssessmentRiskLevel.MEDIUM;
    return AssessmentRiskLevel.LOW;
  }

  computeWeightedScore(scores: Record<string, number> = {}): number {
    let total = 0;
    let weightSum = 0;
    for (const [dimension, weight] of Object.entries(RISK_DIMENSION_WEIGHTS)) {
      const value = scores[dimension];
      if (typeof value === 'number' && !isNaN(value)) {
        total += this.clamp(value) * weight;
        weightSum += weight;
      }
    }
    if (weightSum === 0) return 0;
    return Number((total / weightSum).toFixed(2));
  }

  async findPartyOrFail(organizationId: string, id: string): Promise<ThirdParty> {
    const party = await this.partyRepo.findOne({ where: { id, organizationId, archived: false } });
    if (!party) throw new NotFoundException(`Third party ${id} not found`);
    return party;
  }

  private async recalcPartyRisk(organizationId: string, partyId: string): Promise<void> {
    const latest = await this.assessmentRepo.findOne({
      where: { organizationId, partyId, status: AssessmentStatus.COMPLETED },
      order: { completedAt: 'DESC', updatedAt: 'DESC' },
    });
    const openCritical = await this.eventRepo.count({
      where: { organizationId, partyId, status: Not(MonitoringEventStatus.RESOLVED), severity: In([MonitoringSeverity.CRITICAL, MonitoringSeverity.HIGH]) },
    });
    const base = latest ? Number(latest.overallScore) : 35;
    const residual = this.clamp(base + Math.min(30, openCritical * 10));
    await this.partyRepo.update({ id: partyId, organizationId }, {
      inherentRiskScore: base,
      residualRiskScore: residual,
      riskScore: residual,
      tier: this.tierFromScore(residual),
      riskBreakdown: latest?.dimensionScores ?? {},
      lastAssessedAt: latest?.completedAt ?? undefined,
    });
  }

  // ---------- parties ----------

  async createParty(organizationId: string, dto: CreateThirdPartyDto, userId: string): Promise<ThirdParty> {
    const party = this.partyRepo.create({
      organizationId,
      createdById: userId,
      partyCode: `TP-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      legalName: dto.legalName,
      category: dto.category,
      tier: dto.tier ?? ThirdPartyTier.MEDIUM,
      country: dto.country,
      annualSpend: dto.annualSpend ?? 0,
      owner: dto.owner,
      contactEmail: dto.contactEmail,
      servicesDescription: dto.servicesDescription,
      dataAccessLevel: dto.dataAccessLevel,
      status: ThirdPartyStatus.DRAFT,
    });
    return this.partyRepo.save(party);
  }

  async listParties(organizationId: string, query: ListThirdPartiesDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const qb = this.partyRepo.createQueryBuilder('p')
      .where('p.organizationId = :organizationId', { organizationId })
      .andWhere('p.archived = false')
      .orderBy('p.riskScore', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.search) qb.andWhere('(LOWER(p.legalName) LIKE :s OR LOWER(p.partyCode) LIKE :s)', { s: `%${query.search.toLowerCase()}%` });
    if (query.status) qb.andWhere('p.status = :status', { status: query.status });
    if (query.tier) qb.andWhere('p.tier = :tier', { tier: query.tier });
    if (query.category) qb.andWhere('p.category = :category', { category: query.category });
    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getParty(organizationId: string, id: string) {
    const party = await this.findPartyOrFail(organizationId, id);
    const [assessments, events, remediations] = await Promise.all([
      this.assessmentRepo.find({ where: { organizationId, partyId: id }, order: { createdAt: 'DESC' } }),
      this.eventRepo.find({ where: { organizationId, partyId: id }, order: { createdAt: 'DESC' } }),
      this.remediationRepo.find({ where: { organizationId, partyId: id }, order: { createdAt: 'DESC' } }),
    ]);
    return { ...party, assessments, monitoringEvents: events, remediations };
  }

  async updateParty(organizationId: string, id: string, dto: UpdateThirdPartyDto) {
    const party = await this.findPartyOrFail(organizationId, id);
    Object.assign(party, dto);
    return this.partyRepo.save(party);
  }

  async archiveParty(organizationId: string, id: string) {
    const party = await this.findPartyOrFail(organizationId, id);
    party.archived = true;
    return this.partyRepo.save(party);
  }

  async transitionStatus(organizationId: string, id: string, status: ThirdPartyStatus) {
    const party = await this.findPartyOrFail(organizationId, id);
    const allowed = VALID_TRANSITIONS[party.status] ?? [];
    if (!allowed.includes(status)) {
      throw new BadRequestException(`Invalid transition from ${party.status} to ${status}`);
    }
    party.status = status;
    if (status === ThirdPartyStatus.APPROVED) {
      party.nextReviewDue = new Date(Date.now() + 365 * 24 * 3600 * 1000);
    }
    return this.partyRepo.save(party);
  }

  async assignTier(organizationId: string, id: string, tier: ThirdPartyTier) {
    const party = await this.findPartyOrFail(organizationId, id);
    party.tier = tier;
    return this.partyRepo.save(party);
  }

  async highRisk(organizationId: string) {
    const data = await this.partyRepo.find({
      where: { organizationId, archived: false, tier: In([ThirdPartyTier.CRITICAL, ThirdPartyTier.HIGH]) },
      order: { riskScore: 'DESC' },
      take: 50,
    });
    return { data, total: data.length };
  }

  async dueForReview(organizationId: string) {
    const now = new Date();
    const data = await this.partyRepo.find({
      where: { organizationId, archived: false, nextReviewDue: LessThan(now) },
      order: { nextReviewDue: 'ASC' },
      take: 50,
    });
    return { data, total: data.length };
  }

  // ---------- assessments ----------

  async createAssessment(organizationId: string, partyId: string, dto: CreateAssessmentDto, userId?: string) {
    await this.findPartyOrFail(organizationId, partyId);
    const scores = dto.dimensionScores ?? {};
    const overall = this.computeWeightedScore(scores);
    const assessment = this.assessmentRepo.create({
      organizationId,
      partyId,
      assessmentType: dto.assessmentType,
      dimensionScores: scores,
      overallScore: overall,
      riskLevel: this.levelFromScore(overall),
      findings: dto.findings ?? [],
      assessor: dto.assessor,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
      notes: dto.notes,
      status: dto.dimensionScores ? AssessmentStatus.IN_PROGRESS : AssessmentStatus.DRAFT,
    });
    return this.assessmentRepo.save(assessment);
  }

  async listAssessments(organizationId: string, partyId: string) {
    await this.findPartyOrFail(organizationId, partyId);
    const data = await this.assessmentRepo.find({ where: { organizationId, partyId }, order: { createdAt: 'DESC' } });
    return { data, total: data.length };
  }

  async updateAssessment(organizationId: string, partyId: string, assessmentId: string, dto: UpdateAssessmentDto) {
    await this.findPartyOrFail(organizationId, partyId);
    const assessment = await this.assessmentRepo.findOne({ where: { id: assessmentId, organizationId, partyId } });
    if (!assessment) throw new NotFoundException(`Assessment ${assessmentId} not found`);
    if (dto.dimensionScores) {
      assessment.dimensionScores = dto.dimensionScores;
      assessment.overallScore = this.computeWeightedScore(dto.dimensionScores);
      assessment.riskLevel = this.levelFromScore(assessment.overallScore);
    }
    if (dto.findings) assessment.findings = dto.findings;
    if (dto.status) assessment.status = dto.status;
    if (dto.assessor) assessment.assessor = dto.assessor;
    if (dto.notes) assessment.notes = dto.notes;
    return this.assessmentRepo.save(assessment);
  }

  async completeAssessment(organizationId: string, partyId: string, assessmentId: string) {
    await this.findPartyOrFail(organizationId, partyId);
    const assessment = await this.assessmentRepo.findOne({ where: { id: assessmentId, organizationId, partyId } });
    if (!assessment) throw new NotFoundException(`Assessment ${assessmentId} not found`);
    if (!assessment.dimensionScores || Object.keys(assessment.dimensionScores).length === 0) {
      throw new BadRequestException('Cannot complete an assessment without dimension scores');
    }
    assessment.status = AssessmentStatus.COMPLETED;
    assessment.completedAt = new Date();
    assessment.overallScore = this.computeWeightedScore(assessment.dimensionScores);
    assessment.riskLevel = this.levelFromScore(assessment.overallScore);
    const saved = await this.assessmentRepo.save(assessment);
    await this.recalcPartyRisk(organizationId, partyId);
    return saved;
  }

  // ---------- monitoring events ----------

  async ingestMonitoringEvent(organizationId: string, partyId: string, dto: IngestMonitoringEventDto) {
    const party = await this.findPartyOrFail(organizationId, partyId);
    const delta = MONITORING_SEVERITY_DELTA[dto.severity ?? MonitoringSeverity.MEDIUM];
    const event = this.eventRepo.create({
      organizationId,
      partyId,
      eventType: dto.eventType,
      severity: dto.severity ?? MonitoringSeverity.MEDIUM,
      source: dto.source,
      title: dto.title,
      description: dto.description,
      eventDate: dto.eventDate ? new Date(dto.eventDate) : new Date(),
      evidence: dto.evidence,
      riskDelta: delta,
      status: MonitoringEventStatus.NEW,
    });
    const saved = await this.eventRepo.save(event);
    await this.partyRepo.update({ id: partyId, organizationId }, {
      residualRiskScore: this.clamp(Number(party.residualRiskScore) + delta),
      riskScore: this.clamp(Number(party.riskScore) + delta),
    });
    if (dto.severity === MonitoringSeverity.CRITICAL || dto.severity === MonitoringSeverity.HIGH) {
      const exists = await this.remediationRepo.findOne({ where: { organizationId, monitoringEventId: saved.id } });
      if (!exists) {
        await this.remediationRepo.save(this.remediationRepo.create({
          organizationId,
          partyId,
          monitoringEventId: saved.id,
          action: `Investigate and remediate ${dto.eventType}: ${dto.title}`,
          priority: dto.severity === MonitoringSeverity.CRITICAL ? RemediationPriority.CRITICAL : RemediationPriority.HIGH,
          status: RemediationStatus.OPEN,
        }));
      }
    }
    return saved;
  }

  async listMonitoringEvents(organizationId: string, partyId?: string) {
    const where: any = { organizationId };
    if (partyId) where.partyId = partyId;
    const data = await this.eventRepo.find({ where, order: { createdAt: 'DESC' }, take: 200 });
    return { data, total: data.length };
  }

  async updateMonitoringEvent(organizationId: string, eventId: string, dto: UpdateMonitoringEventDto) {
    const event = await this.eventRepo.findOne({ where: { id: eventId, organizationId } });
    if (!event) throw new NotFoundException(`Monitoring event ${eventId} not found`);
    if (dto.status) event.status = dto.status;
    return this.eventRepo.save(event);
  }

  // ---------- remediations ----------

  async createRemediation(organizationId: string, partyId: string, dto: CreateRemediationDto) {
    await this.findPartyOrFail(organizationId, partyId);
    const remediation = this.remediationRepo.create({
      organizationId,
      partyId,
      assessmentId: dto.assessmentId,
      monitoringEventId: dto.monitoringEventId,
      action: dto.action,
      owner: dto.owner,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
      priority: dto.priority,
      status: RemediationStatus.OPEN,
    });
    return this.remediationRepo.save(remediation);
  }

  async listRemediations(organizationId: string, partyId?: string) {
    const where: any = { organizationId };
    if (partyId) where.partyId = partyId;
    const data = await this.remediationRepo.find({ where, order: { createdAt: 'DESC' }, take: 200 });
    return { data, total: data.length };
  }

  async updateRemediation(organizationId: string, remediationId: string, dto: UpdateRemediationDto) {
    const remediation = await this.remediationRepo.findOne({ where: { id: remediationId, organizationId } });
    if (!remediation) throw new NotFoundException(`Remediation ${remediationId} not found`);
    Object.assign(remediation, {
      ...dto,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : remediation.dueDate,
    });
    if (dto.status === RemediationStatus.RESOLVED || dto.status === RemediationStatus.ACCEPTED_RISK) {
      remediation.resolvedAt = new Date();
    }
    const saved = await this.remediationRepo.save(remediation);
    if (dto.status === RemediationStatus.RESOLVED) {
      await this.recalcPartyRisk(organizationId, remediation.partyId);
    }
    return saved;
  }

  // ---------- summary ----------

  async summary(organizationId: string) {
    const [total, byStatusRaw, byTierRaw, highRisk, avgRaw, openRemediations, openEvents] = await Promise.all([
      this.partyRepo.count({ where: { organizationId, archived: false } }),
      this.partyRepo.createQueryBuilder('p').select('p.status', 'status').addSelect('COUNT(*)', 'count')
        .where('p.organizationId = :organizationId AND p.archived = false', { organizationId }).groupBy('p.status').getRawMany(),
      this.partyRepo.createQueryBuilder('p').select('p.tier', 'tier').addSelect('COUNT(*)', 'count')
        .where('p.organizationId = :organizationId AND p.archived = false', { organizationId }).groupBy('p.tier').getRawMany(),
      this.partyRepo.count({ where: { organizationId, archived: false, tier: In([ThirdPartyTier.CRITICAL, ThirdPartyTier.HIGH]) } }),
      this.partyRepo.createQueryBuilder('p').select('AVG(p.riskScore)', 'avg')
        .where('p.organizationId = :organizationId AND p.archived = false', { organizationId }).getRawOne(),
      this.remediationRepo.count({ where: { organizationId, status: In([RemediationStatus.OPEN, RemediationStatus.IN_PROGRESS]) } }),
      this.eventRepo.count({ where: { organizationId, status: In([MonitoringEventStatus.NEW, MonitoringEventStatus.INVESTIGATING]) } }),
    ]);
    return {
      total,
      byStatus: Object.fromEntries(byStatusRaw.map((r) => [r.status, Number(r.count)])),
      byTier: Object.fromEntries(byTierRaw.map((r) => [r.tier, Number(r.count)])),
      highRisk,
      averageRiskScore: Number(avgRaw?.avg ?? 0).toFixed(2),
      openRemediations,
      openMonitoringEvents: openEvents,
    };
  }
}
