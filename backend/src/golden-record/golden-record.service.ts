import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  In,
  LessThanOrEqual,
  MoreThanOrEqual,
} from 'typeorm';

import {
  GoldenRecord,
  SourceRecord,
  MatchCandidate,
  DataQualityIssue,
  QualityRule,
  MergeProposal,
} from './entities';
import {
  GoldenRecordStatus,
  RecordSourceType,
  MatchStatus,
  SurvivorshipStrategy,
  DataQualityDimension,
  DataQualitySeverity,
} from './golden-record-enums';
import {
  CreateGoldenRecordDto,
  GoldenRecordQuery,
  CreateSourceRecordDto,
  SourceRecordQuery,
  MatchCandidateDto,
  ReviewMatchDto,
  DataQualityIssueDto,
  ResolveQualityIssueDto,
  QualityRuleDto,
  MergeProposalDto,
  ApproveMergeDto,
  QualityScore,
  GoldenRecordView,
  SourceRecordView,
  DataQualitySummary,
  MasterDataSummary,
} from './dto/golden-record.dto';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { ActivityService } from '../activity/activity.service';
import { DomainEventsService } from '../events/domain-events.service';
import { NotificationsService } from '../notifications/services/notification.service';

@Injectable()
export class GoldenRecordService {
  private readonly logger = new Logger(GoldenRecordService.name);

  constructor(
    @InjectRepository(GoldenRecord)
    private readonly goldenRepo: Repository<GoldenRecord>,
    @InjectRepository(SourceRecord)
    private readonly sourceRepo: Repository<SourceRecord>,
    @InjectRepository(MatchCandidate)
    private readonly matchRepo: Repository<MatchCandidate>,
    @InjectRepository(DataQualityIssue)
    private readonly qualityRepo: Repository<DataQualityIssue>,
    @InjectRepository(QualityRule)
    private readonly ruleRepo: Repository<QualityRule>,
    @InjectRepository(MergeProposal)
    private readonly mergeRepo: Repository<MergeProposal>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly activityService: ActivityService,
    private readonly domainEventsService: DomainEventsService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notificationService: NotificationsService,
  ) {}

  // ==================== GOLDEN RECORDS ====================

  async createGoldenRecord(organizationId: string, dto: CreateGoldenRecordDto, actorId?: string): Promise<GoldenRecordView> {
    await this.orgRepo.findOneByOrFail({ id: organizationId });

    const existing = await this.goldenRepo.findOne({
      where: { organization_id: organizationId, domain: dto.domain, record_key: dto.record_key },
    });
    if (existing) throw new BadRequestException('Golden record already exists for this domain/key');

    const golden = this.goldenRepo.create({
      organization_id: organizationId,
      domain: dto.domain,
      record_key: dto.record_key,
      status: GoldenRecordStatus.ACTIVE,
      golden_attributes: dto.golden_attributes ?? {},
      source_records: dto.source_record_ids ?? [],
      winning_source: dto.winning_source,
      survivorship_strategy: dto.survivorship_strategy ?? SurvivorshipStrategy.HIGHEST_QUALITY,
      confidence_score: 0,
      version: 1,
    });

    const saved = await this.goldenRepo.save(golden);
    this.logActivity(organizationId, actorId, 'golden_record.created', `Golden record created: ${dto.record_key}`, saved.id);
    return this.toGoldenRecordView(saved);
  }

  async listGoldenRecords(organizationId: string, query: GoldenRecordQuery = {}): Promise<{ data: GoldenRecordView[]; total: number; page: number; limit: number }> {
    const { domain, status, record_key, search, page = 1, limit = 50, sort = 'updated_at', order = 'DESC' } = query;

    const qb = this.goldenRepo.createQueryBuilder('g').where('g.organization_id = :organizationId', { organizationId });
    if (domain) qb.andWhere('g.domain = :domain', { domain });
    if (status && status !== 'all') qb.andWhere('g.status = :status', { status });
    if (record_key) qb.andWhere('g.record_key = :record_key', { record_key });
    if (search) qb.andWhere('(g.record_key ILIKE :search OR g.domain ILIKE :search)', { search: `%${search}%` });

    const total = await qb.getCount();
    qb.orderBy(`g.${sort}`, order).skip((page - 1) * limit).take(limit);
    const rows = await qb.getMany();
    return { data: rows.map((r) => this.toGoldenRecordView(r)), total, page, limit };
  }

  async getGoldenRecord(organizationId: string, id: string): Promise<GoldenRecordView> {
    const golden = await this.goldenRepo.findOneBy({ id, organization_id: organizationId });
    if (!golden) throw new NotFoundException('Golden record not found');
    return this.toGoldenRecordView(golden);
  }

  // ==================== SOURCE RECORDS ====================

  async createSourceRecord(organizationId: string, dto: CreateSourceRecordDto, actorId?: string): Promise<SourceRecordView> {
    const existing = await this.sourceRepo.findOne({
      where: { organization_id: organizationId, source_system: dto.source_system, source_id: dto.source_id },
    });
    if (existing) throw new BadRequestException('Source record already exists');

    const source = this.sourceRepo.create({
      organization_id: organizationId,
      domain: dto.domain,
      source_type: dto.source_type,
      source_system: dto.source_system,
      source_id: dto.source_id,
      attributes: dto.attributes,
      quality_score: dto.quality_score ?? 0,
      is_trusted: dto.is_trusted ?? false,
    });

    const saved = await this.sourceRepo.save(source);
    this.logActivity(organizationId, actorId, 'source_record.created', `Source record created: ${dto.source_system}/${dto.source_id}`, saved.id);
    return this.toSourceRecordView(saved);
  }

  async listSourceRecords(organizationId: string, query: SourceRecordQuery = {}): Promise<{ data: SourceRecordView[]; total: number; page: number; limit: number }> {
    const { domain, source_type, source_system, search, page = 1, limit = 50 } = query;
    const qb = this.sourceRepo.createQueryBuilder('s').where('s.organization_id = :organizationId', { organizationId });
    if (domain) qb.andWhere('s.domain = :domain', { domain });
    if (source_type) qb.andWhere('s.source_type = :source_type', { source_type });
    if (source_system) qb.andWhere('s.source_system = :source_system', { source_system });
    if (search) qb.andWhere('(s.source_id ILIKE :search OR s.source_system ILIKE :search)', { search: `%${search}%` });

    const total = await qb.getCount();
    qb.orderBy('s.created_at', 'DESC').skip((page - 1) * limit).take(limit);
    const rows = await qb.getMany();
    return { data: rows.map((r) => this.toSourceRecordView(r)), total, page, limit };
  }

  // ==================== MATCHING ====================

  async proposeMatches(organizationId: string, goldenRecordId: string, actorId?: string): Promise<MatchCandidateDto[]> {
    const golden = await this.goldenRepo.findOneBy({ id: goldenRecordId, organization_id: organizationId });
    if (!golden) throw new NotFoundException('Golden record not found');

    const sources = await this.sourceRepo.find({
      where: { organization_id: organizationId, domain: golden.domain },
    });

    const candidates: MatchCandidateDto[] = [];
    for (const source of sources) {
      if (golden.source_records?.includes(source.id)) continue;

      const confidence = this.computeMatchConfidence(golden, source);
      if (confidence < 40) continue;

      const existing = await this.matchRepo.findOne({
        where: { organization_id: organizationId, golden_record_id: goldenRecordId, source_record_id: source.id },
      });
      if (existing) continue;

      const match = this.matchRepo.create({
        organization_id: organizationId,
        golden_record_id: goldenRecordId,
        source_record_id: source.id,
        match_status: confidence >= 85 ? MatchStatus.CONFIRMED : MatchStatus.REVIEW_REQUIRED,
        confidence_score: confidence,
        match_reasons: this.explainMatch(golden, source),
      });
      const saved = await this.matchRepo.save(match);
      candidates.push({
        golden_record_id: saved.golden_record_id,
        source_record_id: saved.source_record_id,
        match_status: saved.match_status,
        confidence_score: Number(saved.confidence_score),
        match_reasons: saved.match_reasons ?? [],
      });
    }

    this.logActivity(organizationId, actorId, 'matches.proposed', `Match candidates proposed for golden record ${goldenRecordId}`, goldenRecordId);
    return candidates;
  }

  async reviewMatch(organizationId: string, dto: ReviewMatchDto): Promise<MatchCandidate> {
    const match = await this.matchRepo.findOneBy({ id: dto.match_id, organization_id: organizationId });
    if (!match) throw new NotFoundException('Match candidate not found');

    match.match_status = dto.match_status;
    match.reviewed_by = dto.reviewed_by;
    match.reviewed_at = new Date();
    return this.matchRepo.save(match);
  }

  async listPendingMatches(organizationId: string): Promise<MatchCandidate[]> {
    return this.matchRepo.find({
      where: { organization_id: organizationId, match_status: In([MatchStatus.POTENTIAL, MatchStatus.REVIEW_REQUIRED]) },
      order: { confidence_score: 'DESC' },
    });
  }

  // ==================== DATA QUALITY ====================

  async createQualityRule(organizationId: string, dto: QualityRuleDto, actorId?: string): Promise<QualityRule> {
    const rule = this.ruleRepo.create({
      organization_id: organizationId,
      domain: dto.domain,
      dimension: dto.dimension,
      field: dto.field,
      rule_type: dto.rule_type,
      rule_config: dto.rule_config,
      severity: dto.severity,
      is_active: true,
    });
    return this.ruleRepo.save(rule);
  }

  async listQualityRules(organizationId: string, domain?: string): Promise<QualityRule[]> {
    const qb = this.ruleRepo.createQueryBuilder('r').where('r.organization_id = :organizationId', { organizationId });
    if (domain) qb.andWhere('r.domain = :domain', { domain });
    qb.andWhere('r.is_active = :isActive', { isActive: true });
    return qb.getMany();
  }

  async assessQuality(organizationId: string, domain?: string): Promise<QualityScore[]> {
    const rules = await this.listQualityRules(organizationId, domain);
    const records = await this.goldenRepo.find({ where: { organization_id: organizationId, ...(domain ? { domain } : {}) } });

    const scores: QualityScore[] = [];
    for (const record of records) {
      const dimensionScores: Record<DataQualityDimension, number> = {} as Record<DataQualityDimension, number>;
      Object.values(DataQualityDimension).forEach((d) => (dimensionScores[d] = 100));
      let issuesCount = 0;

      for (const rule of rules) {
        if (rule.domain !== domain && domain) continue;
        const fieldVal = record.golden_attributes?.[rule.field];
        let passed = true;
        let message = '';

        switch (rule.rule_type) {
          case 'required':
            passed = fieldVal !== undefined && fieldVal !== null && fieldVal !== '';
            message = `${rule.field} is required`;
            break;
          case 'pattern': {
            const re = new RegExp(String(rule.rule_config?.pattern ?? '.*'));
            passed = re.test(String(fieldVal ?? ''));
            message = `${rule.field} does not match pattern`;
            break;
          }
          case 'range': {
            const num = Number(fieldVal);
            const min = Number(rule.rule_config?.min ?? -Infinity);
            const max = Number(rule.rule_config?.max ?? Infinity);
            passed = !isNaN(num) && num >= min && num <= max;
            message = `${rule.field} out of range`;
            break;
          }
          case 'enum':
            passed = Array.isArray(rule.rule_config?.values) && (rule.rule_config?.values as unknown[]).includes(fieldVal);
            message = `${rule.field} not in allowed values`;
            break;
        }

        if (!passed) {
          issuesCount += 1;
          const dim = rule.dimension as DataQualityDimension;
          dimensionScores[dim] = Math.max(0, dimensionScores[dim] - 20);

          await this.qualityRepo.createQueryBuilder().insert().into(DataQualityIssue).values({
            organization_id: organizationId,
            domain: record.domain,
            record_id: record.id,
            dimension: rule.dimension,
            severity: rule.severity,
            field: rule.field,
            message,
            status: 'open',
          }).execute();
        }
      }

      const overall = Math.round(Object.values(dimensionScores).reduce((a, b) => a + b, 0) / Object.values(dimensionScores).length);
      scores.push({
        record_id: record.id,
        domain: record.domain,
        overall_score: overall,
        dimension_scores: dimensionScores,
        issues: issuesCount,
      });
    }

    return scores;
  }

  async listQualityIssues(organizationId: string): Promise<DataQualityIssue[]> {
    return this.qualityRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async resolveQualityIssue(organizationId: string, dto: ResolveQualityIssueDto): Promise<DataQualityIssue> {
    const issue = await this.qualityRepo.findOneBy({ id: dto.issue_id, organization_id: organizationId });
    if (!issue) throw new NotFoundException('Quality issue not found');
    issue.status = dto.status;
    if (dto.status === 'resolved') issue.resolved_at = new Date();
    return this.qualityRepo.save(issue);
  }

  async getQualitySummary(organizationId: string): Promise<DataQualitySummary> {
    const issues = await this.qualityRepo.find({ where: { organization_id: organizationId } });
    const bySeverity: Record<DataQualitySeverity, number> = {} as Record<DataQualitySeverity, number>;
    Object.values(DataQualitySeverity).forEach((s) => (bySeverity[s] = 0));
    const byDimension: Record<DataQualityDimension, number> = {} as Record<DataQualityDimension, number>;
    Object.values(DataQualityDimension).forEach((d) => (byDimension[d] = 0));
    const byStatus: Record<string, number> = {};
    let openCritical = 0;

    for (const i of issues) {
      bySeverity[i.severity] = (bySeverity[i.severity] ?? 0) + 1;
      byDimension[i.dimension] = (byDimension[i.dimension] ?? 0) + 1;
      byStatus[i.status] = (byStatus[i.status] ?? 0) + 1;
      if (i.status === 'open' && i.severity === DataQualitySeverity.CRITICAL) openCritical += 1;
    }

    return {
      total_issues: issues.length,
      by_severity: bySeverity,
      by_dimension: byDimension,
      by_status: byStatus,
      open_critical: openCritical,
    };
  }

  // ==================== MERGE PROPOSALS ====================

  async createMergeProposal(organizationId: string, dto: MergeProposalDto): Promise<MergeProposal> {
    const proposal = this.mergeRepo.create({
      organization_id: organizationId,
      golden_record_id: dto.golden_record_id,
      candidate_record_ids: dto.candidate_record_ids,
      proposed_attributes: dto.proposed_attributes,
      status: 'pending',
      created_by: dto.created_by,
    });
    return this.mergeRepo.save(proposal);
  }

  async listMergeProposals(organizationId: string): Promise<MergeProposal[]> {
    return this.mergeRepo.find({ where: { organization_id: organizationId }, order: { created_at: 'DESC' } });
  }

  async approveMerge(organizationId: string, dto: ApproveMergeDto): Promise<MergeProposal> {
    const proposal = await this.mergeRepo.findOneBy({ id: dto.proposal_id, organization_id: organizationId });
    if (!proposal) throw new NotFoundException('Merge proposal not found');

    proposal.status = dto.approved ? 'approved' : 'rejected';
    if (dto.approved) {
      const golden = await this.goldenRepo.findOneBy({ id: proposal.golden_record_id, organization_id: organizationId });
      if (golden) {
        golden.golden_attributes = { ...golden.golden_attributes, ...proposal.proposed_attributes };
        golden.version = (golden.version || 1) + 1;
        golden.confidence_score = Math.min(100, Number(golden.confidence_score) + 5);
        await this.goldenRepo.save(golden);
      }
    }
    return this.mergeRepo.save(proposal);
  }

  // ==================== SUMMARY ====================

  async getMasterDataSummary(organizationId: string): Promise<MasterDataSummary> {
    const golden = await this.goldenRepo.find({ where: { organization_id: organizationId } });
    const sources = await this.sourceRepo.find({ where: { organization_id: organizationId } });
    const pendingMatches = await this.matchRepo.count({
      where: { organization_id: organizationId, match_status: In([MatchStatus.POTENTIAL, MatchStatus.REVIEW_REQUIRED]) },
    });
    const qualityIssues = await this.qualityRepo.find({ where: { organization_id: organizationId } });

    const byDomain: Record<string, number> = {};
    for (const g of golden) byDomain[g.domain] = (byDomain[g.domain] ?? 0) + 1;

    return {
      total_golden_records: golden.length,
      by_domain: byDomain,
      total_source_records: sources.length,
      pending_matches: pendingMatches,
      total_quality_issues: qualityIssues.length,
      open_quality_issues: qualityIssues.filter((i) => i.status === 'open').length,
    };
  }

  // ==================== HELPERS ====================

  private computeMatchConfidence(golden: GoldenRecord, source: SourceRecord): number {
    let score = 0;
    const goldenAttrs = golden.golden_attributes || {};
    const sourceAttrs = source.attributes || {};
    const commonKeys = Object.keys(goldenAttrs).filter((k) => k in sourceAttrs);
    if (commonKeys.length === 0) return 0;

    let matches = 0;
    for (const k of commonKeys) {
      if (String(goldenAttrs[k]).toLowerCase() === String(sourceAttrs[k]).toLowerCase()) matches += 1;
    }
    score = Math.round((matches / commonKeys.length) * 100);
    if (source.is_trusted) score = Math.min(100, score + 15);
    return score;
  }

  private explainMatch(golden: GoldenRecord, source: SourceRecord): string[] {
    const reasons: string[] = [];
    const goldenAttrs = golden.golden_attributes || {};
    const sourceAttrs = source.attributes || {};
    for (const k of Object.keys(goldenAttrs)) {
      if (k in sourceAttrs && String(goldenAttrs[k]).toLowerCase() === String(sourceAttrs[k]).toLowerCase()) {
        reasons.push(`${k} matches`);
      }
    }
    if (source.is_trusted) reasons.push('trusted source');
    return reasons;
  }

  private toGoldenRecordView(r: GoldenRecord): GoldenRecordView {
    return {
      id: r.id,
      domain: r.domain,
      record_key: r.record_key,
      status: r.status,
      golden_attributes: r.golden_attributes || {},
      source_records: r.source_records || [],
      winning_source: r.winning_source,
      survivorship_strategy: r.survivorship_strategy,
      confidence_score: Number(r.confidence_score),
      version: r.version,
      created_at: r.created_at,
      updated_at: r.updated_at,
    };
  }

  private toSourceRecordView(r: SourceRecord): SourceRecordView {
    return {
      id: r.id,
      domain: r.domain,
      source_type: r.source_type,
      source_system: r.source_system,
      source_id: r.source_id,
      attributes: r.attributes || {},
      quality_score: Number(r.quality_score),
      is_trusted: r.is_trusted,
      created_at: r.created_at,
      updated_at: r.updated_at,
    };
  }

  private logActivity(organizationId: string, userId: string | undefined, action: string, description: string, resourceId: string): void {
    this.activityService?.record?.({
      organization_id: organizationId,
      actor_user_id: userId,
      action,
      description,
      resource_type: 'golden_record',
      resource_id: resourceId,
      metadata: { module: 'golden-record' },
    } as any);
  }
}
