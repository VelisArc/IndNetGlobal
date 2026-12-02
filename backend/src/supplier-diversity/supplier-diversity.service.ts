import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import {
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { ASSESSMENT_BANDS, CERTIFICATION_TYPES, DIVERSITY_CATEGORIES, GOAL_PERIOD_TYPES, AssessmentBand, CertificationType, DiversityCategory, DiversityCertification, DiversityAssessment, DiversityProgramConfig, DiversitySpendGoal, DiversitySupplierProfile, DiversityTenderRequirement, GoalPeriodType, ScoreBreakdown, VerificationStatus } from './entities/supplier-diversity.entity';
import { aggregateSpend, assessmentScore, bandForScore, certificationScore, certificationValidity, clamp, concentrationScore, forecastAttainment, goalAttainment, goalGapAmount, normaliseCategories, normaliseWeights, ownershipScore, periodKeyFor, periodWindow, round2, spendShare, spendVolatility, tenderParticipation, transparencyScore, trendSlope, SpendRecord } from './supplier-diversity-math.util';

/** Only statuses reachable through the documented verification workflow. */
const VERIFICATION_TRANSITIONS: Record<string, VerificationStatus[]> = {
  pending: ['verified', 'rejected'],
  rejected: ['pending'],
  verified: ['expired', 'rejected'],
  expired: ['pending'],
};

const GOAL_TRANSITIONS: Record<string, string[]> = {
  draft: ['active', 'closed'],
  active: ['achieved', 'at_risk', 'missed', 'closed'],
  achieved: ['active', 'closed'],
  at_risk: ['achieved', 'missed', 'active', 'closed'],
  missed: ['active', 'closed'],
  closed: [],
};

const TENDER_TRANSITIONS: Record<string, string[]> = {
  draft: ['active', 'closed'],
  active: ['waived', 'closed'],
  waived: ['closed'],
  closed: [],
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function dateString(value: unknown, field: string, required: boolean): string | null {
  if (value === undefined || value === null || value === '') {
    if (required) throw new BadRequestException(`${field} is required`);
    return null;
  }
  if (typeof value !== 'string' || !DATE_RE.test(value)) {
    throw new BadRequestException(`${field} must be a YYYY-MM-DD date`);
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException(`${field} must be a valid calendar date`);
  }
  return value;
}

function uuidList(value: unknown, field: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new BadRequestException(`${field} must be an array`);
  return value.map((entry, index) => {
    optionalUuid(entry, `${field}[${index}]`);
    return String(entry);
  });
}

function escapeCsv(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

@Injectable()
export class SupplierDiversityService {
  private readonly logger = new Logger(SupplierDiversityService.name);

  constructor(
    @InjectRepository(DiversitySupplierProfile)
    private readonly profileRepo: Repository<DiversitySupplierProfile>,
    @InjectRepository(DiversityCertification)
    private readonly certRepo: Repository<DiversityCertification>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async emit(orgId: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch (error) {
      this.logger.warn(`Event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async audit(
    orgId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    });
  }

  private async findProfile(orgId: string, id: string): Promise<DiversitySupplierProfile> {
    const profile = await this.profileRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!profile) throw new NotFoundException('Diversity profile not found');
    return profile;
  }

  private async getConfig(orgId: string): Promise<DiversityProgramConfig> {
    let config = await this.dataSource.getRepository(DiversityProgramConfig).findOne({
      where: { organization_id: orgId },
    });
    if (!config) {
      config = this.dataSource.getRepository(DiversityProgramConfig).create({
        organization_id: orgId,
        program_name: 'Supplier Diversity Programme',
        enabled: true,
        fiscal_year_start_month: 4,
        certification_expiry_warning_days: 90,
        goal_alert_threshold_pct: 80,
        categories: [...DIVERSITY_CATEGORIES],
      });
      config = await this.dataSource.getRepository(DiversityProgramConfig).save(config);
    }
    return config;
  }

  private async recalculateScore(orgId: string, profile_id: string): Promise<void> {
    const profile = await this.findProfile(orgId, profile_id);
    const config = await this.getConfig(orgId);
    const certs = await this.certRepo.find({
      where: { organization_id: orgId, profile_id: profile_id },
    });
    const diverseCount = await this.profileRepo.count({
      where: { organization_id: orgId, status: 'active', verification_status: 'verified' },
    });
    const breakdown: ScoreBreakdown = {
      ownership: ownershipScore(profile.ownership_percentage, profile.categories),
      certification: certificationScore(certs, new Date(), config.certification_expiry_warning_days),
      transparency: transparencyScore(profile),
      concentration: concentrationScore(diverseCount),
    };
    const score = assessmentScore(breakdown, {
      ownership: 40,
      certification: 30,
      transparency: 20,
      concentration: 10,
    });
    profile.diversity_score = score;
    await this.profileRepo.save(profile);
  }

  async getSummary(orgId: string) {
    const [profiles, certs, goals, assessments] = await Promise.all([
      this.profileRepo.find({ where: { organization_id: orgId } }),
      this.certRepo.find({ where: { organization_id: orgId } }),
      this.dataSource.getRepository(DiversitySpendGoal).find({
        where: { organization_id: orgId },
      }),
      this.dataSource.getRepository(DiversityAssessment).find({
        where: { organization_id: orgId },
        order: { created_at: 'DESC' },
        take: 100,
      }),
    ]);
    const config = await this.getConfig(orgId);
    const asOf = new Date();
    const verified = profiles.filter((p) => p.verification_status === 'verified').length;
    const expiring = certs.filter(
      (c) =>
        c.verification_status === 'verified' &&
        certificationValidity(c.expiry_date, asOf, config.certification_expiry_warning_days) ===
          'expiring',
    ).length;
    const expired = certs.filter(
      (c) =>
        c.verification_status === 'verified' &&
        certificationValidity(c.expiry_date, asOf, 0) === 'expired',
    ).length;
    const totalSpend = round2(goals.reduce((acc, g) => acc + Number(g.total_spend_amount || 0), 0));
    const diverseSpend = round2(
      goals.reduce((acc, g) => acc + Number(g.diversity_spend_amount || 0), 0),
    );
    const activeGoals = goals.filter((g) => g.status === 'active' || g.status === 'at_risk');
    return {
      total_profiles: profiles.length,
      verified_profiles: verified,
      active_profiles: profiles.filter((p) => p.status === 'active').length,
      total_certifications: certs.length,
      expiring_certifications: expiring,
      expired_certifications: expired,
      total_goals: goals.length,
      active_goals: activeGoals.length,
      goals_achieved: goals.filter((g) => g.status === 'achieved').length,
      total_spend: totalSpend,
      diverse_spend: diverseSpend,
      diverse_spend_percentage: spendShare(diverseSpend, totalSpend),
      average_diversity_score: profiles.length
        ? round2(
            profiles.reduce((acc, p) => acc + Number(p.diversity_score || 0), 0) / profiles.length,
          )
        : 0,
      total_assessments: assessments.length,
      programme_enabled: config.enabled,
    };
  }

  async getConfigForOrg(orgId: string) {
    return this.getConfig(orgId);
  }

  async updateConfig(user: any, body: any) {
    requireFields(body, [], 'program configuration');
    const orgId = user.organization_id as string;
    const config = await this.getConfig(orgId);
    const source = body || {};
    const fields: (keyof DiversityProgramConfig)[] = [
      'program_name',
      'enabled',
      'fiscal_year_start_month',
      'certification_expiry_warning_days',
      'goal_alert_threshold_pct',
    ];
    for (const field of fields) {
      if (source[field] === undefined) continue;
      (config as any)[field] = source[field];
    }
    if (source.categories !== undefined) {
      config.categories = normaliseCategories(source.categories);
    }
    config.program_name = requireString(config.program_name, 'program_name', {
      required: true,
      max: 160,
    }) as string;
    config.fiscal_year_start_month = requireNumber(config.fiscal_year_start_month, 'fiscal_year_start_month', {
      required: true,
      min: 1,
      max: 12,
    }) as number;
    config.certification_expiry_warning_days = requireNumber(
      config.certification_expiry_warning_days,
      'certification_expiry_warning_days',
      { required: true, min: 1, max: 730 },
    ) as number;
    config.goal_alert_threshold_pct = requireNumber(
      config.goal_alert_threshold_pct,
      'goal_alert_threshold_pct',
      { required: true, min: 1, max: 100 },
    ) as number;
    const saved = await this.dataSource.getRepository(DiversityProgramConfig).save(config);
    await this.audit(orgId, user.id, 'diversity_program_config.updated', 'diversity_program_config', saved.id);
    return saved;
  }

  async listProfiles(
    orgId: string,
    filters: { status?: string; verification?: string; category?: string; q?: string } = {},
  ) {
    const qb = this.profileRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('p.status = :status', { status: filters.status });
    if (filters.verification) {
      qb.andWhere('p.verification_status = :verification', {
        verification: filters.verification,
      });
    }
    if (filters.category) {
      qb.andWhere('p.categories LIKE :category', { category: `%${filters.category}%` });
    }
    if (filters.q) {
      qb.andWhere(
        '(LOWER(p.supplier_name) LIKE :q OR LOWER(p.profile_code) LIKE :q OR LOWER(p.supplier_code) LIKE :q)',
        { q: `%${filters.q.trim().toLowerCase()}%` },
      );
    }
    return qb.orderBy('p.created_at', 'DESC').take(200).getMany();
  }

  async getProfileDetail(orgId: string, id: string) {
    const profile = await this.findProfile(orgId, id);
    const certifications = await this.certRepo.find({
      where: { organization_id: orgId, profile_id: id },
      order: { expiry_date: 'DESC' },
    });
    const assessments = await this.dataSource.getRepository(DiversityAssessment).find({
      where: { organization_id: orgId, profile_id: id },
      order: { created_at: 'DESC' },
      take: 20,
    });
    return { profile, certifications, assessments };
  }

  private async nextProfileCode(orgId: string): Promise<string> {
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.profileRepo.count({ where: { organization_id: orgId } });
    return `DIV-${day}-${String(count + 1).padStart(4, '0')}`;
  }

  async createProfile(user: any, body: any) {
    requireFields(body, ['supplier_name'], 'diversity profile');
    const orgId = user.organization_id as string;
    const supplierName = requireString(body.supplier_name, 'supplier_name', {
      required: true,
      max: 240,
    }) as string;
    const supplierId = body.supplier_id ? String(body.supplier_id) : null;
    optionalUuid(supplierId, 'supplier_id');
    if (supplierId) {
      const existing = await this.profileRepo.findOne({
        where: { organization_id: orgId, supplier_id: supplierId },
      });
      if (existing) {
        throw new ConflictException('A diversity profile already exists for this supplier');
      }
    }
    const categories = normaliseCategories(body.categories);
    if (!categories.length) {
      throw new BadRequestException('At least one recognised diversity category is required');
    }
    const ownership = requireNumber(body.ownership_percentage, 'ownership_percentage', {
      required: true,
      min: 1,
      max: 100,
    }) as number;
    const expiry = dateString(body.certification_expires_on, 'certification_expires_on', false);
    const profile = this.profileRepo.create({
      organization_id: orgId,
      profile_code: await this.nextProfileCode(orgId),
      supplier_id: supplierId,
      supplier_name: supplierName,
      supplier_code: requireString(body.supplier_code, 'supplier_code', { max: 120 }) || '',
      categories,
      ownership_percentage: round2(ownership),
      country: requireString(body.country, 'country', { max: 120 }) || '',
      state: requireString(body.state, 'state', { max: 120 }) || '',
      region: requireString(body.region, 'region', { max: 120 }) || '',
      verification_status: 'pending',
      certification_expires_on: expiry,
      evidence_reference: requireString(body.evidence_reference, 'evidence_reference', {
        max: 2000,
      }) || '',
      notes: requireString(body.notes, 'notes', { max: 2000 }) || '',
      status: 'active',
      created_by: user.id,
      diversity_score: 0,
    });
    const saved = await this.profileRepo.save(profile);
    await this.recalculateScore(orgId, saved.id);
    await this.audit(orgId, user.id, 'diversity_profile.created', 'diversity_profile', saved.id, {
      supplier_id: supplierId,
      categories,
    });
    await this.emit(orgId, 'supplier-diversity.profile_created', {
      id: saved.id,
      supplier_name: saved.supplier_name,
    });
    return this.getProfileDetail(orgId, saved.id);
  }

  async updateProfile(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const profile = await this.findProfile(orgId, id);
    if (profile.status === 'suspended') {
      throw new ConflictException('A suspended diversity profile cannot be edited');
    }
    const allowed = [
      'supplier_name',
      'supplier_code',
      'country',
      'state',
      'region',
      'evidence_reference',
      'notes',
    ];
    for (const field of allowed) {
      if (body?.[field] === undefined) continue;
      const value = requireString(body[field], field, {
        max: field === 'evidence_reference' || field === 'notes' ? 2000 : 240,
      });
      (profile as any)[field] = value || '';
    }
    if (body?.categories !== undefined) {
      const categories = normaliseCategories(body.categories);
      if (!categories.length) throw new BadRequestException('At least one category is required');
      profile.categories = categories;
    }
    if (body?.ownership_percentage !== undefined) {
      profile.ownership_percentage = round2(
        requireNumber(body.ownership_percentage, 'ownership_percentage', {
          min: 0,
          max: 100,
        }) as number,
      );
    }
    if (body?.certification_expires_on !== undefined) {
      profile.certification_expires_on = dateString(
        body.certification_expires_on,
        'certification_expires_on',
        false,
      );
    }
    if (body?.status !== undefined) {
      profile.status = requireEnum(body.status, 'status', ['active', 'inactive', 'suspended']);
    }
    const saved = await this.profileRepo.save(profile);
    await this.recalculateScore(orgId, saved.id);
    await this.audit(orgId, user.id, 'diversity_profile.updated', 'diversity_profile', saved.id);
    return this.getProfileDetail(orgId, saved.id);
  }

  async verifyProfile(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const profile = await this.findProfile(orgId, id);
    const target = requireEnum(body?.status, 'status', [
      'verified',
      'rejected',
      'expired',
      'pending',
    ]);
    if (user.id === profile.created_by && target === 'verified') {
      throw new ConflictException('Self-verification is not permitted');
    }
    if (!(VERIFICATION_TRANSITIONS[profile.verification_status] || []).includes(target)) {
      throw new ConflictException(
        `Cannot move profile from ${profile.verification_status} to ${target}`,
      );
    }
    if (target === 'verified') {
      const evidence =
        requireString(body?.evidence_reference, 'evidence_reference', {
          required: true,
          min: 4,
        }) || profile.evidence_reference;
      if (!evidence) throw new BadRequestException('Verification evidence is required');
      profile.evidence_reference = evidence;
    }
    if (target === 'rejected') {
      profile.notes = requireString(body?.reason, 'reason', { required: true, min: 3 }) || '';
    }
    const previousStatus = profile.verification_status;
    profile.verification_status = target;
    profile.verified_by = user.id;
    profile.verified_at = new Date();
    const saved = await this.profileRepo.save(profile);
    await this.recalculateScore(orgId, saved.id);
    await this.audit(orgId, user.id, 'diversity_profile.verified', 'diversity_profile', saved.id, {
      from: previousStatus,
      to: target,
    });
    await this.emit(orgId, 'supplier-diversity.profile_verified', {
      id: saved.id,
      status: target,
    });
    return this.getProfileDetail(orgId, saved.id);
  }

  async listCertifications(orgId: string, profileId?: string) {
    const qb = this.certRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (profileId) qb.andWhere('c.profile_id = :profileId', { profileId });
    return qb.orderBy('c.expiry_date', 'DESC').take(200).getMany();
  }

  async addCertification(user: any, body: any) {
    requireFields(body, ['profile_id', 'certification_type', 'certificate_number', 'issue_date', 'expiry_date'], 'certification');
    const orgId = user.organization_id as string;
    await this.findProfile(orgId, String(body.profile_id));
    const type = requireEnum(body.certification_type, 'certification_type', CERTIFICATION_TYPES);
    const certificateNumber = requireString(body.certificate_number, 'certificate_number', {
      required: true,
      max: 40,
    }) as string;
    const issueDate = dateString(body.issue_date, 'issue_date', true) as string;
    const expiryDate = dateString(body.expiry_date, 'expiry_date', true) as string;
    if (expiryDate <= issueDate) {
      throw new BadRequestException('expiry_date must be after issue_date');
    }
    const duplicate = await this.certRepo.findOne({
      where: { organization_id: orgId, certificate_number: certificateNumber },
    });
    if (duplicate) throw new ConflictException('Certificate number already registered');
    const cert = this.certRepo.create({
      organization_id: orgId,
      profile_id: String(body.profile_id),
      certification_type: type as CertificationType,
      certificate_number: certificateNumber,
      issuing_body: requireString(body.issuing_body, 'issuing_body', { max: 200 }) || '',
      issue_date: issueDate,
      expiry_date: expiryDate,
      verification_status: 'pending',
      document_url: requireString(body.document_url, 'document_url', { max: 500 }) || '',
      scope: requireString(body.scope, 'scope', { max: 200 }) || '',
      notes: requireString(body.notes, 'notes', { max: 2000 }) || '',
    });
    const saved = await this.certRepo.save(cert);
    await this.recalculateScore(orgId, saved.profile_id);
    await this.audit(orgId, user.id, 'diversity_certification.created', 'diversity_certification', saved.id);
    await this.emit(orgId, 'supplier-diversity.certificate_added', { id: saved.id });
    return saved;
  }

  async verifyCertification(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const cert = await this.certRepo.findOne({ where: { id, organization_id: orgId } });
    if (!cert) throw new NotFoundException('Certification not found');
    const target = requireEnum(body?.status, 'status', ['verified', 'rejected', 'expired']);
    if (!(VERIFICATION_TRANSITIONS[cert.verification_status] || []).includes(target)) {
      throw new ConflictException(
        `Cannot move certification from ${cert.verification_status} to ${target}`,
      );
    }
    if (target === 'verified' && user.id === cert.verified_by) {
      throw new ConflictException('Self-verification is not permitted');
    }
    const previousStatus = cert.verification_status;
    cert.verification_status = target;
    cert.verified_by = user.id;
    cert.verified_at = new Date();
    const saved = await this.certRepo.save(cert);
    await this.recalculateScore(orgId, saved.profile_id);
    await this.audit(orgId, user.id, 'diversity_certification.verified', 'diversity_certification', saved.id, {
      from: previousStatus,
      to: target,
    });
    return saved;
  }

  async deleteCertification(user: any, id: string) {
    const orgId = user.organization_id as string;
    const cert = await this.certRepo.findOne({ where: { id, organization_id: orgId } });
    if (!cert) throw new NotFoundException('Certification not found');
    await this.certRepo.remove(cert);
    await this.recalculateScore(orgId, cert.profile_id);
    await this.audit(orgId, user.id, 'diversity_certification.deleted', 'diversity_certification', id);
    return { deleted: true };
  }

  /** Daily certification lifecycle sweep; orgId limits an interactive sweep. */
  async expirySweep(orgId?: string) {
    const configs = orgId
      ? [await this.getConfig(orgId)]
      : await this.dataSource.getRepository(DiversityProgramConfig).find({
          where: { enabled: true },
        });
    const today = new Date().toISOString().slice(0, 10);
    let scanned = 0;
    let expiring = 0;
    let expired = 0;
    for (const config of configs) {
      const certs = await this.certRepo.find({
        where: { organization_id: config.organization_id, verification_status: 'verified' },
      });
      const profileIds = new Set<string>();
      for (const cert of certs) {
        scanned += 1;
        const state = certificationValidity(
          cert.expiry_date,
          new Date(),
          config.certification_expiry_warning_days,
        );
        if (state === 'expiring') {
          expiring += 1;
          await this.emit(config.organization_id, 'supplier-diversity.certificate_expiring', {
            id: cert.id,
            profile_id: cert.profile_id,
            expiry_date: cert.expiry_date,
          });
        } else if (state === 'expired') {
          expired += 1;
          cert.verification_status = 'expired';
          cert.verified_at = new Date();
          await this.certRepo.save(cert);
          profileIds.add(cert.profile_id);
          await this.emit(config.organization_id, 'supplier-diversity.certificate_expired', {
            id: cert.id,
            profile_id: cert.profile_id,
            expiry_date: cert.expiry_date,
          });
        }
      }
      for (const profileId of profileIds) {
        const remaining = await this.certRepo.count({
          where: {
            organization_id: config.organization_id,
            profile_id: profileId,
            verification_status: 'verified',
          },
        });
        const profile = await this.profileRepo.findOne({
          where: { id: profileId, organization_id: config.organization_id },
        });
        if (profile && remaining === 0) {
          profile.verification_status = 'expired';
          await this.profileRepo.save(profile);
        }
        await this.recalculateScore(config.organization_id, profileId);
      }
    }
    void today;
    return { scanned, expiring, expired, run_at: new Date().toISOString() };
  }

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async scheduledExpirySweep(): Promise<void> {
    try {
      const result = await this.expirySweep();
      if (result.expiring || result.expired) {
        this.logger.log(
          `Certification sweep: ${result.expiring} expiring, ${result.expired} expired`,
        );
      }
    } catch (error) {
      this.logger.error(`Certification sweep failed: ${String(error)}`);
    }
  }

  async listGoals(orgId: string, status?: string) {
    const qb = this.dataSource
      .getRepository(DiversitySpendGoal)
      .createQueryBuilder('g')
      .where('g.organization_id = :orgId', { orgId });
    if (status) qb.andWhere('g.status = :status', { status });
    return qb.orderBy('g.period_key', 'DESC').take(200).getMany();
  }

  async createGoal(user: any, body: any) {
    requireFields(body, ['period_key', 'period_type', 'target_percentage'], 'spend goal');
    const orgId = user.organization_id as string;
    const periodType = requireEnum(body.period_type, 'period_type', GOAL_PERIOD_TYPES) as GoalPeriodType;
    const periodKey = String(body.period_key).trim();
    if (!periodKey || periodKey.length > 20) {
      throw new BadRequestException('period_key must be a non-empty string up to 20 characters');
    }
    periodWindow(periodKey);
    const expected = periodKeyFor(new Date(), periodType);
    if (periodKey !== expected && !/^\d{4}(-(Q[1-4]|\d{2}))?$/.test(periodKey)) {
      throw new BadRequestException('period_key is malformed');
    }
    const category = requireString(body.category, 'category', { max: 120 }) || 'all';
    const duplicate = await this.dataSource.getRepository(DiversitySpendGoal).findOne({
      where: { organization_id: orgId, period_key: periodKey, category },
    });
    if (duplicate) throw new ConflictException('A goal already exists for this period and category');
    const goal = this.dataSource.getRepository(DiversitySpendGoal).create({
      organization_id: orgId,
      period_key: periodKey,
      period_type: periodType,
      category,
      target_percentage: round2(
        requireNumber(body.target_percentage, 'target_percentage', {
          required: true,
          min: 0.01,
          max: 100,
        }) as number,
      ),
      target_amount: round2(
        requireNumber(body.target_amount, 'target_amount', { min: 0 }) || 0,
      ),
      status: 'draft',
      owner_user_id: user.id,
      notes: requireString(body.notes, 'notes', { max: 2000 }) || '',
    });
    const saved = await this.dataSource.getRepository(DiversitySpendGoal).save(goal);
    await this.audit(orgId, user.id, 'diversity_goal.created', 'diversity_goal', saved.id);
    return saved;
  }

  async setGoalStatus(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const goal = await this.dataSource.getRepository(DiversitySpendGoal).findOne({
      where: { id, organization_id: orgId },
    });
    if (!goal) throw new NotFoundException('Spend goal not found');
    const target = requireEnum(body?.status, 'status', [
      'active',
      'closed',
      'draft',
      'achieved',
      'at_risk',
      'missed',
    ]);
    if (!(GOAL_TRANSITIONS[goal.status] || []).includes(target)) {
      throw new ConflictException(`Cannot move goal from ${goal.status} to ${target}`);
    }
    goal.status = target as any;
    const saved = await this.dataSource.getRepository(DiversitySpendGoal).save(goal);
    await this.audit(orgId, user.id, 'diversity_goal.status_changed', 'diversity_goal', saved.id, {
      to: target,
    });
    return saved;
  }

  private async loadSpendRecords(
    orgId: string,
    start: Date,
    end: Date,
    category?: string,
  ): Promise<SpendRecord[]> {
    const pos = await this.dataSource
      .getRepository(PurchaseOrder)
      .createQueryBuilder('po')
      .where('po.organization_id = :orgId', { orgId })
      .andWhere('po.created_at >= :start', { start })
      .andWhere('po.created_at < :end', { end })
      .andWhere('po.status NOT IN (:...excluded)', {
        excluded: ['draft', 'cancelled', 'rejected'],
      })
      .getMany();
    const profiles = await this.profileRepo.find({
      where: { organization_id: orgId, verification_status: 'verified', status: 'active' },
    });
    const diverseIds = new Set(profiles.map((p) => p.supplier_id).filter(Boolean));
    return pos
      .filter((po) => !category || category === 'all' || po.category === category)
      .map((po) => ({
        supplier_id: po.supplier_id || null,
        amount: Number(po.total_amount || 0),
        is_diverse: Boolean(po.supplier_id && diverseIds.has(po.supplier_id)),
        category: po.category || 'uncategorised',
        period_key: po.created_at
          ? new Date(po.created_at).toISOString().slice(0, 10)
          : 'unknown',
      }));
  }

  async calculateGoal(orgId: string, id: string) {
    const goal = await this.dataSource.getRepository(DiversitySpendGoal).findOne({
      where: { id, organization_id: orgId },
    });
    if (!goal) throw new NotFoundException('Spend goal not found');
    const config = await this.getConfig(orgId);
    const window = periodWindow(goal.period_key);
    const records = await this.loadSpendRecords(
      orgId,
      window.start,
      window.end,
      goal.category,
    );
    const spend = aggregateSpend(records);
    const attainment = goalAttainment(
      goal.target_percentage,
      spend.diverse_percentage,
      config.goal_alert_threshold_pct,
    );
    goal.total_spend_amount = spend.total_spend;
    goal.diversity_spend_amount = spend.diverse_spend;
    goal.actual_percentage = spend.diverse_percentage;
    goal.gap_amount = goalGapAmount(
      goal.target_percentage,
      spend.diverse_percentage,
      spend.total_spend,
    );
    const previousStatus = goal.status;
    if (goal.status !== 'closed') goal.status = attainment.status as any;
    goal.calculated_at = new Date();
    const saved = await this.dataSource.getRepository(DiversitySpendGoal).save(goal);
    if (previousStatus !== saved.status) {
      await this.emit(orgId, 'supplier-diversity.goal_status_changed', {
        id: saved.id,
        from: previousStatus,
        to: saved.status,
        actual_percentage: saved.actual_percentage,
      });
    }
    return { goal: saved, breakdown: spend, attainment };
  }

  /**
   * Forward-looking goal health: projects final attainment from the observed
   * run rate, widens the band by spend volatility, and returns concrete
   * remediation actions. Never mutates the stored goal.
   */
  async forecastGoal(orgId: string, id: string) {
    const goal = await this.dataSource.getRepository(DiversitySpendGoal).findOne({
      where: { id, organization_id: orgId },
    });
    if (!goal) throw new NotFoundException('Spend goal not found');
    const window = periodWindow(goal.period_key);
    const now = new Date();
    const totalMs = window.end.getTime() - window.start.getTime();
    const elapsed = totalMs > 0 ? clamp((now.getTime() - window.start.getTime()) / totalMs, 0, 1) : 1;
    const observedEnd = now.getTime() < window.end.getTime() ? now : window.end;
    const records = await this.loadSpendRecords(
      orgId,
      window.start,
      observedEnd,
      goal.category,
    );
    const spend = aggregateSpend(records);
    const volatility = spendVolatility(records);
    const forecast = forecastAttainment(
      spend.diverse_percentage,
      elapsed,
      goal.target_percentage,
      volatility,
    );
    const recommendedActions: string[] = [];
    if (forecast.risk === 'off_track') {
      recommendedActions.push(
        `Run a focused sourcing event for verified diverse suppliers in ${goal.category}`,
      );
      recommendedActions.push(
        'Convert pending diverse supplier profiles through independent verification',
      );
      recommendedActions.push(
        'Review whether the target is realistic for the available diverse supply base',
      );
    } else if (forecast.risk === 'at_risk') {
      recommendedActions.push(
        'Consolidate upcoming purchase orders in this category toward verified diverse suppliers',
      );
      recommendedActions.push(
        'Check expiring certifications before the next award round',
      );
    } else if (forecast.risk === 'on_track') {
      recommendedActions.push(
        'Maintain certification currency and continue monthly attainment monitoring',
      );
    } else {
      recommendedActions.push('Wait for more of the period to elapse before acting on this forecast');
    }
    return {
      goal_id: goal.id,
      period_key: goal.period_key,
      elapsed_fraction: round2(elapsed),
      spend,
      volatility,
      forecast,
      recommended_actions: recommendedActions,
      generated_at: now.toISOString(),
    };
  }

  async recalculateAllGoals(orgId: string) {
    const goals = await this.listGoals(orgId);
    const results = [];
    for (const goal of goals) {
      results.push(await this.calculateGoal(orgId, goal.id));
    }
    return { processed: results.length, results };
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async scheduledGoalCalculation(): Promise<void> {
    try {
      const configs = await this.dataSource
        .getRepository(DiversityProgramConfig)
        .find({ where: { enabled: true } });
      for (const config of configs) {
        await this.recalculateAllGoals(config.organization_id);
      }
    } catch (error) {
      this.logger.error(`Goal calculation sweep failed: ${String(error)}`);
    }
  }

  async listTenderRequirements(orgId: string, status?: string) {
    const repo = this.dataSource.getRepository(DiversityTenderRequirement);
    const qb = repo.createQueryBuilder('t').where('t.organization_id = :orgId', { orgId });
    if (status) qb.andWhere('t.status = :status', { status });
    return qb.orderBy('t.created_at', 'DESC').take(200).getMany();
  }

  async createTenderRequirement(user: any, body: any) {
    requireFields(body, ['requirement_name'], 'tender requirement');
    const orgId = user.organization_id as string;
    optionalUuid(body.rfx_id, 'rfx_id');
    const repo = this.dataSource.getRepository(DiversityTenderRequirement);
    const requirement = repo.create({
      organization_id: orgId,
      requirement_name: requireString(body.requirement_name, 'requirement_name', {
        required: true,
        max: 200,
      }) as string,
      rfx_id: body.rfx_id || null,
      min_participation_percentage: round2(
        requireNumber(body.min_participation_percentage, 'min_participation_percentage', {
          min: 0,
          max: 100,
        }) || 0,
      ),
      target_award_percentage: round2(
        requireNumber(body.target_award_percentage, 'target_award_percentage', {
          min: 0,
          max: 100,
        }) || 0,
      ),
      enforce_on_award: Boolean(body.enforce_on_award),
      invited_supplier_ids: uuidList(body.invited_supplier_ids, 'invited_supplier_ids'),
      diverse_participant_ids: uuidList(body.diverse_participant_ids, 'diverse_participant_ids'),
      diverse_awarded_ids: uuidList(body.diverse_awarded_ids, 'diverse_awarded_ids'),
      status: 'draft',
      created_by: user.id,
    });
    const saved = await repo.save(requirement);
    await this.evaluateTender(orgId, saved.id);
    await this.audit(orgId, user.id, 'diversity_tender.created', 'diversity_tender', saved.id);
    return this.getTenderRequirement(orgId, saved.id);
  }

  async getTenderRequirement(orgId: string, id: string) {
    const requirement = await this.dataSource
      .getRepository(DiversityTenderRequirement)
      .findOne({ where: { id, organization_id: orgId } });
    if (!requirement) throw new NotFoundException('Tender requirement not found');
    return requirement;
  }

  async evaluateTender(orgId: string, id: string) {
    const requirement = await this.getTenderRequirement(orgId, id);
    const metrics = tenderParticipation({
      invited: requirement.invited_supplier_ids.length,
      diverseInvited: requirement.diverse_participant_ids.length,
      awarded: requirement.diverse_awarded_ids.length
        ? Math.max(requirement.invited_supplier_ids.length, requirement.diverse_awarded_ids.length)
        : 0,
      diverseAwarded: requirement.diverse_awarded_ids.length,
    });
    requirement.participation_percentage = metrics.participation_percentage;
    requirement.award_percentage = metrics.award_percentage;
    const saved = await this.dataSource
      .getRepository(DiversityTenderRequirement)
      .save(requirement);
    return { requirement: saved, metrics };
  }

  async updateTenderRequirement(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const requirement = await this.getTenderRequirement(orgId, id);
    if (requirement.status === 'closed') {
      throw new ConflictException('A closed tender requirement cannot be edited');
    }
    for (const field of ['invited_supplier_ids', 'diverse_participant_ids', 'diverse_awarded_ids']) {
      if (body?.[field] === undefined) continue;
      (requirement as any)[field] = uuidList(body[field], field);
    }
    if (body?.min_participation_percentage !== undefined) {
      requirement.min_participation_percentage = round2(
        requireNumber(body.min_participation_percentage, 'min_participation_percentage', {
          min: 0,
          max: 100,
        }) as number,
      );
    }
    if (body?.target_award_percentage !== undefined) {
      requirement.target_award_percentage = round2(
        requireNumber(body.target_award_percentage, 'target_award_percentage', {
          min: 0,
          max: 100,
        }) as number,
      );
    }
    if (body?.enforce_on_award !== undefined) {
      requirement.enforce_on_award = Boolean(body.enforce_on_award);
    }
    await this.dataSource.getRepository(DiversityTenderRequirement).save(requirement);
    await this.audit(orgId, user.id, 'diversity_tender.updated', 'diversity_tender', id);
    return this.evaluateTender(orgId, id);
  }

  async setTenderStatus(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const requirement = await this.getTenderRequirement(orgId, id);
    const target = requireEnum(body?.status, 'status', ['active', 'waived', 'closed', 'draft']);
    if (!(TENDER_TRANSITIONS[requirement.status] || []).includes(target)) {
      throw new ConflictException(
        `Cannot move tender requirement from ${requirement.status} to ${target}`,
      );
    }
    if (target === 'waived') {
      requirement.waiver_reason = requireString(body?.reason, 'reason', {
        required: true,
        min: 5,
      }) as string;
    }
    requirement.status = target as any;
    const saved = await this.dataSource.getRepository(DiversityTenderRequirement).save(requirement);
    await this.audit(orgId, user.id, 'diversity_tender.status_changed', 'diversity_tender', id, {
      to: target,
    });
    return saved;
  }

  /** Read-only eligibility check intended for sourcing award workflows. */
  async checkAwardEligibility(orgId: string, rfx_id: string) {
    const requirement = await this.dataSource
      .getRepository(DiversityTenderRequirement)
      .findOne({ where: { organization_id: orgId, rfx_id: rfx_id } });
    if (!requirement) {
      return {
        applicable: false,
        eligible: true,
        enforce_on_award: false,
        reason: 'No diversity requirement configured',
      };
    }
    const metrics = tenderParticipation({
      invited: requirement.invited_supplier_ids.length,
      diverseInvited: requirement.diverse_participant_ids.length,
      awarded: requirement.diverse_awarded_ids.length
        ? Math.max(requirement.invited_supplier_ids.length, requirement.diverse_awarded_ids.length)
        : 0,
      diverseAwarded: requirement.diverse_awarded_ids.length,
    });
    if (requirement.status === 'waived') {
      return {
        applicable: true,
        eligible: true,
        reason: `Requirement waived: ${requirement.waiver_reason}`,
        ...metrics,
      };
    }
    const participationMet =
      metrics.participation_percentage >= Number(requirement.min_participation_percentage || 0);
    const awardMet =
      metrics.award_percentage >= Number(requirement.target_award_percentage || 0);
    const eligible = participationMet && awardMet;
    return {
      applicable: true,
      eligible,
      enforce_on_award: requirement.enforce_on_award,
      reason: eligible
        ? 'Diversity participation and award targets met'
        : 'Diversity participation or award target not met',
      ...metrics,
    };
  }

  async createAssessment(user: any, body: any) {
    requireFields(body, ['profile_id'], 'diversity assessment');
    const orgId = user.organization_id as string;
    const profile = await this.findProfile(orgId, String(body.profile_id));
    const config = await this.getConfig(orgId);
    const certs = await this.certRepo.find({
      where: { organization_id: orgId, profile_id: profile.id },
    });
    const diverseCount = await this.profileRepo.count({
      where: { organization_id: orgId, status: 'active', verification_status: 'verified' },
    });
    const breakdown: ScoreBreakdown = {
      ownership: ownershipScore(profile.ownership_percentage, profile.categories),
      certification: certificationScore(certs, new Date(), config.certification_expiry_warning_days),
      transparency: transparencyScore(profile),
      concentration: concentrationScore(diverseCount),
    };
    const weights = normaliseWeights(body.weights);
    const score = assessmentScore(breakdown, weights);
    const band = bandForScore(score);
    const strengths: { label: string; detail: string }[] = [];
    const gaps: { label: string; detail: string }[] = [];
    const recommendations: { label: string; detail: string }[] = [];
    if (breakdown.ownership >= 60) {
      strengths.push({ label: 'Ownership', detail: `${profile.ownership_percentage}% diverse ownership` });
    } else {
      gaps.push({ label: 'Ownership', detail: 'Declared diverse ownership is below 51%' });
    }
    if (breakdown.certification >= 70) {
      strengths.push({ label: 'Certification', detail: 'Verified certification is current' });
    } else {
      gaps.push({ label: 'Certification', detail: 'No current verified certification' });
      recommendations.push({
        label: 'Certification',
        detail: 'Upload a valid certificate and request independent verification',
      });
    }
    if (breakdown.transparency < 70) {
      gaps.push({ label: 'Transparency', detail: 'Evidence or geography data is incomplete' });
      recommendations.push({
        label: 'Evidence',
        detail: 'Add an evidence reference, country and catalog supplier link',
      });
    }
    if (breakdown.concentration < 60) {
      recommendations.push({
        label: 'Resilience',
        detail: 'Develop additional diverse suppliers in this category',
      });
    }
    const assessment = this.dataSource.getRepository(DiversityAssessment).create({
      organization_id: orgId,
      profile_id: profile.id,
      assessment_date: dateString(body.assessment_date, 'assessment_date', false) ||
        new Date().toISOString().slice(0, 10),
      overall_score: score,
      score_band: band as AssessmentBand,
      criteria_scores: breakdown,
      strengths,
      gaps,
      recommendations,
      assessor_user_id: user.id,
    });
    const saved = await this.dataSource.getRepository(DiversityAssessment).save(assessment);
    profile.diversity_score = score;
    await this.profileRepo.save(profile);
    await this.audit(orgId, user.id, 'diversity_assessment.created', 'diversity_assessment', saved.id, {
      score,
      band,
    });
    await this.emit(orgId, 'supplier-diversity.assessment_created', { id: saved.id, score });
    return saved;
  }

  async listAssessments(orgId: string, profileId?: string) {
    const repo = this.dataSource.getRepository(DiversityAssessment);
    const qb = repo.createQueryBuilder('a').where('a.organization_id = :orgId', { orgId });
    if (profileId) qb.andWhere('a.profile_id = :profileId', { profileId });
    return qb.orderBy('a.created_at', 'DESC').take(200).getMany();
  }

  async getDashboard(orgId: string) {
    const [summary, profiles, goals, assessments, certs] = await Promise.all([
      this.getSummary(orgId),
      this.listProfiles(orgId, { status: 'active' }),
      this.listGoals(orgId),
      this.listAssessments(orgId),
      this.listCertifications(orgId),
    ]);
    const config = await this.getConfig(orgId);
    const topProfiles = [...profiles]
      .sort((a, b) => Number(b.diversity_score || 0) - Number(a.diversity_score || 0))
      .slice(0, 10)
      .map((p) => ({
        id: p.id,
        supplier_name: p.supplier_name,
        verification_status: p.verification_status,
        diversity_score: p.diversity_score,
        categories: p.categories,
      }));
    const upcomingExpiries = certs
      .filter(
        (c) =>
          certificationValidity(
            c.expiry_date,
            new Date(),
            config.certification_expiry_warning_days,
          ) !== 'valid',
      )
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
      .slice(0, 10)
      .map((c) => ({
        id: c.id,
        profile_id: c.profile_id,
        certificate_number: c.certificate_number,
        expiry_date: c.expiry_date,
        state: certificationValidity(
          c.expiry_date,
          new Date(),
          config.certification_expiry_warning_days,
        ),
      }));
    const goalTrend = goals
      .slice()
      .sort((a, b) => a.period_key.localeCompare(b.period_key))
      .slice(-12)
      .map((g) => ({
        period_key: g.period_key,
        target_percentage: g.target_percentage,
        actual_percentage: g.actual_percentage,
        status: g.status,
      }));
    return {
      summary,
      config,
      top_profiles: topProfiles,
      upcoming_expiries: upcomingExpiries,
      goal_trend: goalTrend,
      goal_trend_slope: trendSlope(goalTrend.map((g) => Number(g.actual_percentage || 0))),
      recent_assessments: assessments.slice(0, 10),
      band_distribution: ASSESSMENT_BANDS.reduce(
        (acc, band) => {
          acc[band] = assessments.filter((a) => a.score_band === band).length;
          return acc;
        },
        {} as Record<AssessmentBand, number>,
      ),
    };
  }

  async exportProfilesCsv(orgId: string): Promise<string> {
    const profiles = await this.listProfiles(orgId);
    const header = [
      'profile_code',
      'supplier_name',
      'supplier_code',
      'categories',
      'ownership_percentage',
      'verification_status',
      'diversity_score',
      'country',
      'state',
      'certification_expires_on',
      'status',
    ];
    const rows = profiles.map((p) =>
      [
        p.profile_code,
        p.supplier_name,
        p.supplier_code,
        (p.categories || []).join('|'),
        p.ownership_percentage,
        p.verification_status,
        p.diversity_score,
        p.country,
        p.state,
        p.certification_expires_on || '',
        p.status,
      ]
        .map(escapeCsv)
        .join(','),
    );
    return [header.join(','), ...rows].join('\n');
  }

  // ============================================================================
  // BULK OPERATIONS
  // ============================================================================

  async bulkVerifyProfiles(user: any, body: { profile_ids: string[]; status: string; evidence_reference?: string; reason?: string }) {
    const orgId = user.organization_id as string;
    const results = [];
    const errors = [];

    for (const profileId of body.profile_ids) {
      try {
        const result = await this.verifyProfile(
          { organization_id: orgId, id: user.id },
          profileId,
          { status: body.status, evidence_reference: body.evidence_reference, reason: body.reason }
        );
        results.push({ profile_id: profileId, success: true });
      } catch (error) {
        errors.push({ profile_id: profileId, error: String(error) });
      }
    }

    return {
      processed: body.profile_ids.length,
      successful: results.length,
      errors: errors.length,
      results,
      errors: errors.length > 0 ? errors : undefined,
    };
  }

  async bulkExport(orgId: string, body: { categories?: string[]; status?: string; verification_status?: string }): Promise<string> {
    const profiles = await this.listProfiles(orgId, {
      status,
      verification: verification_status,
      category: body.categories?.[0],
    });
    return this.exportProfilesCsv(orgId);
  }

  async exportAssessmentsCsv(orgId: string, profileId?: string): Promise<string> {
    const assessments = await this.listAssessments(orgId, profileId);
    const header = [
      'assessment_date',
      'overall_score',
      'score_band',
      'ownership_score',
      'certification_score',
      'transparency_score',
      'concentration_score',
      'assessor_user_id',
      'created_at',
    ];
    const rows = assessments.map((a) =>
      [
        a.assessment_date,
        a.overall_score,
        a.score_band,
        a.criteria_scores?.ownership || 0,
        a.criteria_scores?.certification || 0,
        a.criteria_scores?.transparency || 0,
        a.criteria_scores?.concentration || 0,
        a.assessor_user_id || '',
        a.created_at,
      ]
        .map(escapeCsv)
        .join(','),
    );
    return [header.join(','), ...rows].join('\n');
  }

  // ============================================================================
  // DASHBOARD & ANALYTICS ENDPOINTS
  // ============================================================================

  async getAnalytics(orgId: string, period?: string) {
    const summary = await this.getSummary(orgId);
    const config = await this.getConfig(orgId);
    const expiryWarnings = await this.getExpiringCertifications(orgId, 90);

    return {
      period: period || 'current',
      summary,
      certification_health: {
        total: summary.total_certifications,
        verified: summary.verified_profiles !== undefined ? summary.verified_profiles : 0,
        expiring: expiryWarnings.length,
        expired: summary.expired_certifications,
      },
      goal_progress: {
        total: summary.total_goals,
        active: summary.active_goals,
        achieved: summary.goals_achieved,
        at_risk: summary.active_goals - (summary.achieved || 0),
      },
      diversity_spend: {
        total: summary.total_spend,
        diverse: summary.diverse_spend,
        percentage: summary.diverse_spend_percentage,
      },
    };
  }

  async getExpiringCertifications(orgId: string, days: number = 90): Promise<any[]> {
    const config = await this.getConfig(orgId);
    const certs = await this.listCertifications(orgId);
    const asOf = new Date();
    const warningDays = days || config.certification_expiry_warning_days;

    return certs.filter(
      (c) =>
        c.verification_status === 'verified' &&
        certificationValidity(c.expiry_date, asOf, warningDays) === 'expiring',
    );
  }

  async getSpendByCategory(orgId: string, period?: string): Promise<any[]> {
    const window = period ? periodWindow(period) : periodWindow('2024-Q1');
    const records = await this.loadSpendRecords(orgId, window.start, window.end);

    const categorySpend: Record<string, { total: number; diverse: number; count: number }> = {};

    for (const record of records) {
      const cat = record.category || 'uncategorised';
      if (!categorySpend[cat]) {
        categorySpend[cat] = { total: 0, diverse: 0, count: 0 };
      }
      categorySpend[cat].total += record.amount;
      if (record.is_diverse) {
        categorySpend[cat].diverse += record.amount;
      }
      categorySpend[cat].count += 1;
    }

    return Object.entries(categorySpend).map(([category, data]) => ({
      category,
      total_spend: round2(data.total),
      diverse_spend: round2(data.diverse),
      diverse_percentage: spendShare(data.diverse, data.total),
      transaction_count: data.count,
    }));
  }

  async getTopDiversitySuppliers(orgId: string, limit: number = 10): Promise<any[]> {
    const profiles = await this.listProfiles(orgId, { status: 'active', verification: 'verified' });
    return profiles
      .sort((a, b) => Number(b.diversity_score || 0) - Number(a.diversity_score || 0))
      .slice(0, limit)
      .map((p) => ({
        id: p.id,
        supplier_name: p.supplier_name,
        profile_code: p.profile_code,
        diversity_score: p.diversity_score,
        categories: p.categories,
        ownership_percentage: p.ownership_percentage,
        supplier_id: p.supplier_id,
      }));
  }

  async getProgramMetrics(orgId: string): Promise<any> {
    const profiles = await this.listProfiles(orgId);
    const assessments = await this.listAssessments(orgId);
    const goals = await this.listGoals(orgId);

    const verifiedCount = profiles.filter(p => p.verification_status === 'verified').length;
    const activeCount = profiles.filter(p => p.status === 'active').length;
    const avgScore = profiles.length
      ? profiles.reduce((sum, p) => sum + Number(p.diversity_score || 0), 0) / profiles.length
      : 0;

    const goalAchievements = goals.filter(g => g.status === 'achieved').length;

    return {
      profiles: {
        total: profiles.length,
        verified: verifiedCount,
        active: activeCount,
        pending_verification: profiles.filter(p => p.verification_status === 'pending').length,
      },
      assessments: {
        total: assessments.length,
        average_score: round2(avgScore),
        band_distribution: {
          excellent: assessments.filter(a => a.score_band === 'excellent').length,
          strong: assessments.filter(a => a.score_band === 'strong').length,
          developing: assessments.filter(a => a.score_band === 'developing').length,
          weak: assessments.filter(a => a.score_band === 'weak').length,
        },
      },
      goals: {
        total: goals.length,
        achieved: goalAchievements,
        at_risk: goals.filter(g => g.status === 'at_risk').length,
        missed: goals.filter(g => g.status === 'missed').length,
      },
    };
  }

  // ============================================================================
  // PROFILE MANAGEMENT - ENHANCED METHODS
  // ============================================================================

  async linkSupplier(user: any, profileId: string, supplierId: string): Promise<any> {
    const orgId = user.organization_id as string;
    const profile = await this.findProfile(orgId, profileId);

    profile.supplier_id = supplierId;
    const saved = await this.profileRepo.save(profile);

    await this.audit(orgId, user.id, 'diversity_profile.supplier_linked', 'diversity_profile', saved.id, {
      supplier_id: supplierId,
    });

    return this.getProfileDetail(orgId, saved.id);
  }

  async unlinkSupplier(user: any, profileId: string): Promise<any> {
    const orgId = user.organization_id as string;
    const profile = await this.findProfile(orgId, profileId);

    const previousSupplierId = profile.supplier_id;
    profile.supplier_id = null;
    const saved = await this.profileRepo.save(profile);

    await this.audit(orgId, user.id, 'diversity_profile.supplier_unlinked', 'diversity_profile', saved.id, {
      supplier_id: previousSupplierId,
    });

    return this.getProfileDetail(orgId, saved.id);
  }

  async bulkUpdateProfileStatus(user: any, profileIds: string[], status: string): Promise<any> {
    const orgId = user.organization_id as string;
    const results = [];
    const errors = [];

    for (const profileId of profileIds) {
      try {
        const profile = await this.findProfile(orgId, profileId);
        profile.status = status;
        await this.profileRepo.save(profile);
        results.push({ profile_id: profileId, success: true });
        await this.audit(orgId, user.id, 'diversity_profile.status_updated', 'diversity_profile', profileId, { status });
      } catch (error) {
        errors.push({ profile_id: profileId, error: String(error) });
      }
    }

    return {
      processed: profileIds.length,
      successful: results.length,
      errors: errors.length,
      results,
    };
  }

  // ============================================================================
  // TENDER REQUIREMENTS - ENHANCED METHODS
  // ============================================================================

  async createTenderRequirement(user: any, body: CreateTenderRequirementDto): Promise<any> {
    const orgId = user.organization_id as string;
    const requirement = this.dataSource.getRepository(DiversityTenderRequirement).create({
      organization_id: orgId,
      requirement_name: body.requirement_name,
      rfx_id: body.rfx_id || null,
      min_participation_percentage: round2(body.min_participation_percentage || 0),
      target_award_percentage: round2(body.target_award_percentage || 0),
      enforce_on_award: body.enforce_on_award ?? false,
      invited_supplier_ids: body.invited_supplier_ids || [],
      diverse_participant_ids: body.diverse_participant_ids || [],
      diverse_awarded_ids: body.diverse_awarded_ids || [],
      status: 'draft',
      created_by: user.id,
    });
    const saved = await this.dataSource.getRepository(DiversityTenderRequirement).save(requirement);
    await this.audit(orgId, user.id, 'diversity_tender.created', 'diversity_tender', saved.id);
    return saved;
  }

  async updateTenderRequirement(user: any, id: string, body: UpdateTenderRequirementDto): Promise<any> {
    const orgId = user.organization_id as string;
    const requirement = await this.getTenderRequirement(orgId, id);

    if (body.requirement_name !== undefined) {
      requirement.requirement_name = body.requirement_name;
    }
    if (body.min_participation_percentage !== undefined) {
      requirement.min_participation_percentage = round2(body.min_participation_percentage);
    }
    if (body.target_award_percentage !== undefined) {
      requirement.target_award_percentage = round2(body.target_award_percentage);
    }
    if (body.enforce_on_award !== undefined) {
      requirement.enforce_on_award = body.enforce_on_award;
    }
    if (body.invited_supplier_ids !== undefined) {
      requirement.invited_supplier_ids = body.invited_supplier_ids;
    }
    if (body.diverse_participant_ids !== undefined) {
      requirement.diverse_participant_ids = body.diverse_participant_ids;
    }
    if (body.diverse_awarded_ids !== undefined) {
      requirement.diverse_awarded_ids = body.diverse_awarded_ids;
    }

    const saved = await this.dataSource.getRepository(DiversityTenderRequirement).save(requirement);
    await this.evaluateTender(orgId, id);
    await this.audit(orgId, user.id, 'diversity_tender.updated', 'diversity_tender', id);
    return saved;
  }

  async setTenderStatus(user: any, id: string, body: SetTenderStatusDto): Promise<any> {
    const orgId = user.organization_id as string;
    const requirement = await this.getTenderRequirement(orgId, id);

    if (body.reason !== undefined && body.status === 'waived') {
      requirement.waiver_reason = body.reason;
    }

    requirement.status = body.status as any;
    const saved = await this.dataSource.getRepository(DiversityTenderRequirement).save(requirement);

    await this.audit(orgId, user.id, 'diversity_tender.status_changed', 'diversity_tender', id, {
      to: body.status,
      reason: body.reason,
    });
    return saved;
  }

  async updateTenderParticipants(user: any, id: string, body: any): Promise<any> {
    const orgId = user.organization_id as string;
    const requirement = await this.getTenderRequirement(orgId, id);

    if (body.invited_supplier_ids !== undefined) {
      requirement.invited_supplier_ids = body.invited_supplier_ids;
    }
    if (body.diverse_participant_ids !== undefined) {
      requirement.diverse_participant_ids = body.diverse_participant_ids;
    }
    if (body.diverse_awarded_ids !== undefined) {
      requirement.diverse_awarded_ids = body.diverse_awarded_ids;
    }

    const saved = await this.dataSource.getRepository(DiversityTenderRequirement).save(requirement);
    return this.evaluateTender(orgId, id);
  }

  // ============================================================================
  // PROGRAM CONFIGURATION - ENHANCED METHODS
  // ============================================================================

  async toggleProgram(user: any, enabled: boolean): Promise<any> {
    const orgId = user.organization_id as string;
    const config = await this.getConfig(orgId);
    config.enabled = enabled;
    const saved = await this.dataSource.getRepository(DiversityProgramConfig).save(config);
    await this.audit(orgId, user.id, 'diversity_program.toggled', 'diversity_program_config', saved.id, { enabled });
    return saved;
  }

  async getProgramMetrics(orgId: string): Promise<any> {
    const profiles = await this.listProfiles(orgId);
    const assessments = await this.listAssessments(orgId);
    const goals = await this.listGoals(orgId);

    const verifiedCount = profiles.filter(p => p.verification_status === 'verified').length;
    const activeCount = profiles.filter(p => p.status === 'active').length;
    const avgScore = profiles.length
      ? profiles.reduce((sum, p) => sum + Number(p.diversity_score || 0), 0) / profiles.length
      : 0;

    const goalAchievements = goals.filter(g => g.status === 'achieved').length;

    return {
      profiles: {
        total: profiles.length,
        verified: verifiedCount,
        active: activeCount,
        pending_verification: profiles.filter(p => p.verification_status === 'pending').length,
      },
      assessments: {
        total: assessments.length,
        average_score: round2(avgScore),
        band_distribution: {
          excellent: assessments.filter(a => a.score_band === 'excellent').length,
          strong: assessments.filter(a => a.score_band === 'strong').length,
          developing: assessments.filter(a => a.score_band === 'developing').length,
          weak: assessments.filter(a => a.score_band === 'weak').length,
        },
      },
      goals: {
        total: goals.length,
        achieved: goalAchievements,
        at_risk: goals.filter(g => g.status === 'at_risk').length,
        missed: goals.filter(g => g.status === 'missed').length,
      },
    };
  }
}
