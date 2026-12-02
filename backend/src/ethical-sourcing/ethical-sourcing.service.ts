import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { AuditService } from '../audit/audit.service';
import {
  ETHICS_ASSESSMENT_STATUSES,
  ETHICS_ASSESSMENT_TYPES,
  ETHICS_AUDIT_STATUSES,
  ETHICS_AUDIT_TYPES,
  ETHICS_CODE_STATUSES,
  ETHICS_FINDING_CATEGORIES,
  ETHICS_FINDING_SEVERITIES,
  ETHICS_FINDING_STATUSES,
  EthicsAssessment,
  EthicsAudit,
  EthicsCode,
  EthicsClause,
  EthicsFinding,
  EthicsAcknowledgement,
} from './entities';
import {
  adjustedScore,
  bandAtLeast,
  coveragePercent,
  finite,
  isOverdue,
  riskBand,
  riskCounts,
  weightedScore,
} from './ethical-sourcing-math.util';

export interface EthicsActor {
  id: string;
  organization_id: string;
  role?: string;
}

export interface CreateCodeInput {
  version: string;
  title: string;
  description?: string;
  effective_from?: string;
  clauses?: EthicsClause[];
}

export interface CreateAssessmentInput {
  supplier_id: string;
  title: string;
  assessment_type?: string;
  dimensions?: Array<{ category: string; score: number; weight: number }>;
  summary?: string;
}

export interface RaiseFindingInput {
  supplier_id: string;
  assessment_id?: string;
  audit_id?: string;
  category: string;
  severity: string;
  description: string;
  due_date?: string;
  owner_user_id?: string;
}

export interface PlanAuditInput {
  supplier_id: string;
  audit_type?: string;
  scheduled_at: string;
  auditor_name?: string;
  scope?: string;
}

const FINDING_TRANSITIONS: Record<string, string[]> = {
  open: ['root_cause', 'waived'],
  root_cause: ['corrective_action', 'waived'],
  corrective_action: ['verified', 'open'],
  verified: ['closed', 'corrective_action'],
  closed: [],
  waived: [],
};

const requireText = (
  value: unknown,
  field: string,
  min = 1,
  max = 500,
): string => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < min || text.length > max) {
    throw new BadRequestException(
      `${field} must be between ${min} and ${max} characters`,
    );
  }
  return text;
};

@Injectable()
export class EthicalSourcingService {
  private readonly logger = new Logger(EthicalSourcingService.name);

  constructor(
    @InjectRepository(EthicsCode)
    private readonly codeRepo: Repository<EthicsCode>,
    @InjectRepository(EthicsAcknowledgement)
    private readonly ackRepo: Repository<EthicsAcknowledgement>,
    @InjectRepository(EthicsAssessment)
    private readonly assessmentRepo: Repository<EthicsAssessment>,
    @InjectRepository(EthicsFinding)
    private readonly findingRepo: Repository<EthicsFinding>,
    @InjectRepository(EthicsAudit)
    private readonly auditRepo: Repository<EthicsAudit>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  // ==================== CODE OF CONDUCT ====================

  async createCode(actor: EthicsActor, input: CreateCodeInput): Promise<EthicsCode> {
    const version = requireText(input.version, 'version', 1, 20);
    const title = requireText(input.title, 'title', 2, 200);
    const existing = await this.codeRepo.findOne({
      where: { organization_id: actor.organization_id, version },
    });
    if (existing) {
      throw new ConflictException(`Code version ${version} already exists`);
    }
    const clauses = this.validateClauses(input.clauses ?? []);
    const effectiveFrom = this.validateDateOrNull(input.effective_from, 'effective_from');

    const code = await this.codeRepo.save(
      this.codeRepo.create({
        organization_id: actor.organization_id,
        version,
        title,
        description: input.description ?? null,
        status: 'draft',
        clauses,
        effective_from: effectiveFrom,
        effective_to: null,
        published_by: null,
      }),
    );
    await this.log(actor, 'ethics.code.created', 'ethics_code', code.id, {
      version,
      clauses: clauses.length,
    });
    return code;
  }

  async publishCode(actor: EthicsActor, id: string): Promise<EthicsCode> {
    return this.dataSource.transaction(async (manager) => {
      const code = await manager.findOne(EthicsCode, {
        where: { id, organization_id: actor.organization_id },
      });
      if (!code) throw new NotFoundException('Code not found');
      if (code.status !== 'draft') {
        throw new ConflictException('Only a draft code can be published');
      }
      if (!code.clauses.length) {
        throw new BadRequestException('A code must have at least one clause');
      }
      code.status = 'published';
      code.effective_from = code.effective_from ?? new Date().toISOString().slice(0, 10);
      code.published_by = actor.id;
      const saved = await manager.save(code);

      // Publishing a new version retires the previous published baseline.
      const previous = await manager
        .createQueryBuilder(EthicsCode, 'c')
        .where('c.organization_id = :org', { org: actor.organization_id })
        .andWhere('c.status = :status', { status: 'published' })
        .andWhere('c.id != :id', { id })
        .getMany();
      for (const old of previous) {
        old.status = 'superseded';
        old.effective_to = saved.effective_from;
        await manager.save(old);
      }
      await this.log(actor, 'ethics.code.published', 'ethics_code', saved.id, {
        version: saved.version,
        superseded: previous.length,
      });
      return saved;
    });
  }

  async listCodes(organizationId: string): Promise<EthicsCode[]> {
    return this.codeRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async getCode(organizationId: string, id: string): Promise<EthicsCode> {
    const code = await this.codeRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!code) throw new NotFoundException('Code not found');
    return code;
  }

  async addClause(
    actor: EthicsActor,
    id: string,
    input: Partial<EthicsClause>,
  ): Promise<EthicsCode> {
    const code = await this.getCode(actor.organization_id, id);
    if (code.status !== 'draft') {
      throw new ConflictException('Clauses can only be added to a draft code');
    }
    const clause: EthicsClause = {
      id: requireText(input.id, 'clause id', 1, 80),
      title: requireText(input.title, 'clause title', 2, 200),
      requirement: requireText(input.requirement, 'clause requirement', 2, 2000),
      category: ETHICS_FINDING_CATEGORIES.includes(input.category as never)
        ? (input.category as EthicsClause['category'])
        : 'other',
      mandatory: input.mandatory !== false,
    };
    if (code.clauses.some((existing) => existing.id === clause.id)) {
      throw new ConflictException(`Clause ${clause.id} already exists`);
    }
    code.clauses.push(clause);
    const saved = await this.codeRepo.save(code);
    await this.log(actor, 'ethics.code.clause_added', 'ethics_code', saved.id, {
      clause_id: clause.id,
    });
    return saved;
  }

  // ==================== ACKNOWLEDGEMENTS ====================

  async acknowledge(
    actor: EthicsActor,
    supplierId: string,
    input: {
      code_id: string;
      signatory_name: string;
      signatory_role?: string;
      evidence_url?: string;
    },
  ): Promise<EthicsAcknowledgement> {
    const supplier_id = requireText(supplierId, 'supplier_id', 1, 100);
    const code = await this.getCode(actor.organization_id, String(input.code_id ?? ''));
    if (code.status !== 'published') {
      throw new ConflictException('Only a published code can be acknowledged');
    }
    const duplicate = await this.ackRepo.findOne({
      where: {
        organization_id: actor.organization_id,
        supplier_id,
        code_id: code.id,
      },
    });
    if (duplicate) {
      throw new ConflictException('This supplier already acknowledged the code version');
    }
    const saved = await this.ackRepo.save(
      this.ackRepo.create({
        organization_id: actor.organization_id,
        supplier_id,
        code_id: code.id,
        signatory_name: requireText(input.signatory_name, 'signatory_name', 2, 120),
        signatory_role: input.signatory_role ?? null,
        evidence_url: input.evidence_url ?? null,
        acknowledged_by: actor.id,
      }),
    );
    await this.log(actor, 'ethics.code.acknowledged', 'ethics_acknowledgement', saved.id, {
      supplier_id,
      code_version: code.version,
    });
    return saved;
  }

  async listAcknowledgements(organizationId: string, supplierId?: string) {
    const where: Record<string, string> = { organization_id: organizationId };
    if (supplierId) where.supplier_id = supplierId;
    return this.ackRepo.find({ where, order: { acknowledged_at: 'DESC' }, take: 500 });
  }

  // ==================== ASSESSMENTS ====================

  async createAssessment(
    actor: EthicsActor,
    input: CreateAssessmentInput,
  ): Promise<EthicsAssessment> {
    const supplier_id = requireText(input.supplier_id, 'supplier_id', 1, 100);
    const title = requireText(input.title, 'title', 2, 200);
    const assessment_type = ETHICS_ASSESSMENT_TYPES.includes(
      input.assessment_type as never,
    )
      ? (input.assessment_type as EthicsAssessment['assessment_type'])
      : 'onboarding';
    const dimensions = this.validateDimensions(input.dimensions ?? []);
    const score = weightedScore(dimensions);

    const saved = await this.assessmentRepo.save(
      this.assessmentRepo.create({
        organization_id: actor.organization_id,
        supplier_id,
        title,
        assessment_type,
        status: 'draft',
        dimensions,
        score,
        risk_band: riskBand(score),
        summary: input.summary ?? null,
        assessed_by: actor.id,
        finalized_at: null,
      }),
    );
    await this.log(actor, 'ethics.assessment.created', 'ethics_assessment', saved.id, {
      supplier_id,
      score,
    });
    return saved;
  }

  async submitAssessment(actor: EthicsActor, id: string): Promise<EthicsAssessment> {
    const assessment = await this.getAssessment(actor.organization_id, id);
    if (assessment.status !== 'draft') {
      throw new ConflictException('Only a draft assessment can be submitted');
    }
    assessment.status = 'in_review';
    const saved = await this.assessmentRepo.save(assessment);
    await this.log(actor, 'ethics.assessment.submitted', 'ethics_assessment', saved.id, {});
    return saved;
  }

  /** Finalise using live open findings so an aged finding cannot be forgotten. */
  async finalizeAssessment(actor: EthicsActor, id: string): Promise<EthicsAssessment> {
    const assessment = await this.getAssessment(actor.organization_id, id);
    if (assessment.status !== 'in_review') {
      throw new ConflictException('Assessment must be in review before finalising');
    }
    const findings = await this.findingRepo.find({
      where: {
        organization_id: actor.organization_id,
        supplier_id: assessment.supplier_id,
      },
    });
    const base = weightedScore(assessment.dimensions);
    const final = adjustedScore(base, findings);
    assessment.score = final;
    assessment.risk_band = riskBand(final);
    assessment.status = 'final';
    assessment.finalized_at = new Date();
    const saved = await this.assessmentRepo.save(assessment);
    await this.log(actor, 'ethics.assessment.finalized', 'ethics_assessment', saved.id, {
      score: final,
      risk_band: saved.risk_band,
      findings: findings.length,
    });
    return saved;
  }

  async listAssessments(
    organizationId: string,
    filters: { supplier_id?: string; status?: string; risk_band?: string } = {},
  ) {
    const where: Record<string, string> = { organization_id: organizationId };
    if (filters.supplier_id) where.supplier_id = filters.supplier_id;
    if (filters.status) {
      if (!ETHICS_ASSESSMENT_STATUSES.includes(filters.status as never)) {
        throw new BadRequestException('Invalid assessment status');
      }
      where.status = filters.status;
    }
    if (filters.risk_band) {
      if (!bandAtLeast(filters.risk_band as never, 'low')) {
        throw new BadRequestException('Invalid risk band');
      }
      where.risk_band = filters.risk_band;
    }
    return this.assessmentRepo.find({
      where,
      order: { created_at: 'DESC' },
      take: 500,
    });
  }

  async getAssessment(organizationId: string, id: string): Promise<EthicsAssessment> {
    const assessment = await this.assessmentRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!assessment) throw new NotFoundException('Assessment not found');
    return assessment;
  }

  // ==================== FINDINGS ====================

  async raiseFinding(
    actor: EthicsActor,
    input: RaiseFindingInput,
  ): Promise<EthicsFinding> {
    const supplier_id = requireText(input.supplier_id, 'supplier_id', 1, 100);
    if (!ETHICS_FINDING_CATEGORIES.includes(input.category as never)) {
      throw new BadRequestException('Invalid finding category');
    }
    if (!ETHICS_FINDING_SEVERITIES.includes(input.severity as never)) {
      throw new BadRequestException('Invalid finding severity');
    }
    if (input.assessment_id) {
      await this.getAssessment(actor.organization_id, input.assessment_id);
    }
    if (input.audit_id) {
      const audit = await this.getAudit(actor.organization_id, input.audit_id);
      if (audit.status === 'cancelled') {
        throw new ConflictException('Findings cannot be raised on a cancelled audit');
      }
    }
    const due = this.validateDateOrNull(input.due_date, 'due_date');

    const saved = await this.findingRepo.save(
      this.findingRepo.create({
        organization_id: actor.organization_id,
        supplier_id,
        assessment_id: input.assessment_id ?? null,
        audit_id: input.audit_id ?? null,
        category: input.category as EthicsFinding['category'],
        severity: input.severity as EthicsFinding['severity'],
        description: requireText(input.description, 'description', 5, 500),
        status: 'open',
        root_cause: null,
        corrective_action: null,
        due_date: due,
        closed_at: null,
        owner_user_id: input.owner_user_id ?? null,
        raised_by: actor.id,
      }),
    );
    await this.log(actor, 'ethics.finding.raised', 'ethics_finding', saved.id, {
      supplier_id,
      severity: saved.severity,
    });
    return saved;
  }

  async advanceFinding(
    actor: EthicsActor,
    id: string,
    next: string,
    input: { root_cause?: string; corrective_action?: string } = {},
  ): Promise<EthicsFinding> {
    const finding = await this.getFinding(actor.organization_id, id);
    if (!ETHICS_FINDING_STATUSES.includes(next as never)) {
      throw new BadRequestException('Invalid finding status');
    }
    const allowed = FINDING_TRANSITIONS[finding.status] ?? [];
    if (!allowed.includes(next)) {
      throw new ConflictException(
        `Cannot move finding from ${finding.status} to ${next}`,
      );
    }
    if (next === 'root_cause') {
      finding.root_cause = requireText(input.root_cause, 'root_cause', 5, 4000);
    }
    if (next === 'corrective_action') {
      finding.corrective_action = requireText(
        input.corrective_action,
        'corrective_action',
        5,
        4000,
      );
    }
    if (next === 'closed' || next === 'waived') {
      finding.closed_at = new Date().toISOString().slice(0, 10);
    }
    finding.status = next as EthicsFinding['status'];
    const saved = await this.findingRepo.save(finding);
    await this.log(actor, `ethics.finding.${next}`, 'ethics_finding', saved.id, {});
    return saved;
  }

  async listFindings(
    organizationId: string,
    filters: { supplier_id?: string; status?: string; overdueOnly?: boolean } = {},
  ) {
    const qb = this.findingRepo
      .createQueryBuilder('f')
      .where('f.organization_id = :org', { org: organizationId });
    if (filters.supplier_id) {
      qb.andWhere('f.supplier_id = :supplier', { supplier: filters.supplier_id });
    }
    if (filters.status) {
      if (!ETHICS_FINDING_STATUSES.includes(filters.status as never)) {
        throw new BadRequestException('Invalid finding status');
      }
      qb.andWhere('f.status = :status', { status: filters.status });
    }
    if (filters.overdueOnly) {
      qb.andWhere('f.due_date IS NOT NULL')
        .andWhere('f.due_date < :today', { today: new Date().toISOString().slice(0, 10) })
        .andWhere('f.status NOT IN (:...terminal)', {
          terminal: ['closed', 'waived', 'verified'],
        });
    }
    qb.orderBy('f.created_at', 'DESC').take(500);
    return qb.getMany();
  }

  async getFinding(organizationId: string, id: string): Promise<EthicsFinding> {
    const finding = await this.findingRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!finding) throw new NotFoundException('Finding not found');
    return finding;
  }

  // ==================== AUDITS ====================

  async planAudit(actor: EthicsActor, input: PlanAuditInput): Promise<EthicsAudit> {
    const supplier_id = requireText(input.supplier_id, 'supplier_id', 1, 100);
    const scheduled = new Date(input.scheduled_at);
    if (Number.isNaN(scheduled.getTime())) {
      throw new BadRequestException('scheduled_at must be a valid date');
    }
    const audit_type = ETHICS_AUDIT_TYPES.includes(input.audit_type as never)
      ? (input.audit_type as EthicsAudit['audit_type'])
      : 'desk';
    const saved = await this.auditRepo.save(
      this.auditRepo.create({
        organization_id: actor.organization_id,
        supplier_id,
        audit_type,
        status: 'planned',
        scheduled_at: scheduled,
        auditor_name: input.auditor_name ?? null,
        scope: input.scope ?? null,
        conclusion: null,
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'ethics.audit.planned', 'ethics_audit', saved.id, {
      supplier_id,
    });
    return saved;
  }

  async advanceAudit(
    actor: EthicsActor,
    id: string,
    next: string,
    conclusion?: string,
  ): Promise<EthicsAudit> {
    const audit = await this.getAudit(actor.organization_id, id);
    if (!ETHICS_AUDIT_STATUSES.includes(next as never)) {
      throw new BadRequestException('Invalid audit status');
    }
    if (audit.status === 'completed' || audit.status === 'cancelled') {
      throw new ConflictException('Audit is already terminal');
    }
    if (next === 'completed' && !conclusion) {
      throw new BadRequestException('A completed audit requires a conclusion');
    }
    audit.status = next as EthicsAudit['status'];
    if (next === 'completed') audit.conclusion = requireText(conclusion, 'conclusion', 5, 4000);
    const saved = await this.auditRepo.save(audit);
    await this.log(actor, `ethics.audit.${next}`, 'ethics_audit', saved.id, {});
    return saved;
  }

  async listAudits(organizationId: string, supplierId?: string) {
    const where: Record<string, string> = { organization_id: organizationId };
    if (supplierId) where.supplier_id = supplierId;
    return this.auditRepo.find({ where, order: { scheduled_at: 'DESC' }, take: 500 });
  }

  async getAudit(organizationId: string, id: string): Promise<EthicsAudit> {
    const audit = await this.auditRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!audit) throw new NotFoundException('Audit not found');
    return audit;
  }

  // ==================== DASHBOARD ====================

  async dashboard(organizationId: string) {
    const [codes, assessments, findings, audits, acks] = await Promise.all([
      this.codeRepo.find({ where: { organization_id: organizationId } }),
      this.assessmentRepo.find({ where: { organization_id: organizationId } }),
      this.findingRepo.find({ where: { organization_id: organizationId } }),
      this.auditRepo.find({ where: { organization_id: organizationId } }),
      this.ackRepo.find({ where: { organization_id: organizationId } }),
    ]);
    const now = new Date();
    const published = codes.filter((code) => code.status === 'published');
    const latestCode = published[0] ?? null;
    const ackCount = latestCode
      ? acks.filter((ack) => ack.code_id === latestCode.id).length
      : 0;
    const distinctSuppliers = new Set([
      ...assessments.map((a) => a.supplier_id),
      ...findings.map((f) => f.supplier_id),
      ...audits.map((a) => a.supplier_id),
      ...acks.map((a) => a.supplier_id),
    ]).size;

    return {
      codes: {
        total: codes.length,
        published: published.length,
        draft: codes.filter((code) => code.status === 'draft').length,
        current_version: latestCode?.version ?? null,
      },
      acknowledgement: {
        suppliers: distinctSuppliers,
        acknowledged: ackCount,
        coverage_percent: coveragePercent(ackCount, distinctSuppliers),
      },
      assessments: {
        total: assessments.length,
        final: assessments.filter((a) => a.status === 'final').length,
        average_score: assessments.length
          ? Math.round(
              assessments.reduce((sum, a) => sum + finite(a.score), 0) /
                assessments.length,
            )
          : 0,
        by_band: riskCounts(assessments.map((a) => a.risk_band)),
      },
      findings: {
        total: findings.length,
        open: findings.filter((f) => f.status === 'open').length,
        critical: findings.filter(
          (f) => f.severity === 'critical' && f.status !== 'closed',
        ).length,
        overdue: findings.filter((f) => isOverdue(f.due_date, now)).length,
      },
      audits: {
        total: audits.length,
        planned: audits.filter((a) => a.status === 'planned').length,
        in_progress: audits.filter((a) => a.status === 'in_progress').length,
        completed: audits.filter((a) => a.status === 'completed').length,
      },
    };
  }

  // ==================== HELPERS ====================

  private validateClauses(input: unknown[]): EthicsClause[] {
    if (!Array.isArray(input)) throw new BadRequestException('clauses must be an array');
    if (input.length > 200) throw new BadRequestException('At most 200 clauses are allowed');
    const seen = new Set<string>();
    return input.map((raw, index) => {
      const clause = raw as Partial<EthicsClause>;
      const id = requireText(clause?.id, `clauses[${index}].id`, 1, 80);
      if (seen.has(id)) throw new ConflictException(`Duplicate clause id ${id}`);
      seen.add(id);
      return {
        id,
        title: requireText(clause?.title, `clauses[${index}].title`, 2, 200),
        requirement: requireText(
          clause?.requirement,
          `clauses[${index}].requirement`,
          2,
          2000,
        ),
        category: ETHICS_FINDING_CATEGORIES.includes(clause?.category as never)
          ? (clause.category as EthicsClause['category'])
          : 'other',
        mandatory: clause?.mandatory !== false,
      };
    });
  }

  private validateDimensions(
    input: Array<{ category: string; score: number; weight: number }>,
  ) {
    if (!Array.isArray(input)) throw new BadRequestException('dimensions must be an array');
    if (input.length > 20) throw new BadRequestException('At most 20 dimensions are allowed');
    return input.map((dimension, index) => {
      const score = finite(dimension?.score, -1);
      const weight = finite(dimension?.weight, -1);
      if (score < 0 || score > 100) {
        throw new BadRequestException(
          `dimensions[${index}].score must be between 0 and 100`,
        );
      }
      if (weight < 0) {
        throw new BadRequestException(
          `dimensions[${index}].weight must be non-negative`,
        );
      }
      return {
        category: (
          ETHICS_FINDING_CATEGORIES.includes(dimension?.category as never)
            ? dimension.category
            : 'other'
        ) as EthicsAssessment['dimensions'][number]['category'],
        score,
        weight,
      };
    });
  }

  private validateDateOrNull(value: unknown, field: string): string | null {
    if (value === undefined || value === null || value === '') return null;
    const text = String(value).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(new Date(text).getTime())) {
      throw new BadRequestException(`${field} must be a valid YYYY-MM-DD date`);
    }
    return text;
  }

  private async log(
    actor: EthicsActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, unknown>,
  ) {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Audit write failed for ${action}: ${String(error)}`);
    }
  }
}
