import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import {
  GrantApplication,
  GrantAward,
  GrantCompliance,
  GrantEvent,
  GrantMilestone,
  GrantProgram,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  APPLICATION_TRANSITIONS,
  AWARD_TRANSITIONS,
  allowableExpenses,
  awardUtilization,
  budgetHeadroom,
  canTransition,
  complianceScore,
  complianceState,
  daysUntil,
  disbursementSchedule,
  matchingRequirement,
  matchingRatio,
  milestoneState,
  portfolioSummary,
  round2,
  validateTransition,
} from './grants-math.util';

export interface GrantActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;
const CODE_PREFIX_GRANT = 'GRANT';
const CODE_PREFIX_APP = 'GAPP';
const CODE_PREFIX_AWARD = 'GAWD';

function generateCode(prefix: string): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const random = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${stamp}-${random}`;
}

/**
 * Enterprise grants, awards and funding management. Programs are governed,
 * applications progress through a strict lifecycle, awards generate milestone
 * schedules and compliance obligations, and every disbursement is tracked
 * against program headroom with audit events and webhook emissions.
 */
@Injectable()
export class GrantsService {
  private readonly logger = new Logger(GrantsService.name);

  constructor(
    @InjectRepository(GrantProgram)
    private readonly programs: Repository<GrantProgram>,
    @InjectRepository(GrantApplication)
    private readonly applications: Repository<GrantApplication>,
    @InjectRepository(GrantAward)
    private readonly awards: Repository<GrantAward>,
    @InjectRepository(GrantMilestone)
    private readonly milestones: Repository<GrantMilestone>,
    @InjectRepository(GrantCompliance)
    private readonly compliance: Repository<GrantCompliance>,
    @InjectRepository(GrantEvent)
    private readonly eventsRepo: Repository<GrantEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): GrantActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: GrantActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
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
      this.logger.warn(`Grants audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`Grants event ${topic} failed: ${String(error)}`);
    }
  }

  private async recordEvent(
    organizationId: string,
    actorId: string,
    entityType: string,
    entityId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    const event = this.eventsRepo.create({
      organizationId,
      entityType,
      entityId,
      action,
      detail: detail || null,
      actorId,
    });
    await this.eventsRepo.save(event);
  }

  private async programOrThrow(organizationId: string, id: string) {
    const program = await this.programs.findOne({ where: { id, organizationId } });
    if (!program) throw new NotFoundException('Grant program not found');
    return program;
  }

  private async applicationOrThrow(organizationId: string, id: string) {
    const application = await this.applications.findOne({
      where: { id, organizationId },
    });
    if (!application) throw new NotFoundException('Grant application not found');
    return application;
  }

  private async awardOrThrow(organizationId: string, id: string) {
    const award = await this.awards.findOne({ where: { id, organizationId } });
    if (!award) throw new NotFoundException('Grant award not found');
    return award;
  }

  // ------------------------------------------------------------ Programs

  async createProgram(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    const title = String(input.title || '').trim();
    if (!code) throw new BadRequestException('code is required');
    if (!title) throw new BadRequestException('title is required');
    const duplicate = await this.programs.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Grant program code ${code} already exists`);
    const program = this.programs.create({
      organizationId,
      code,
      title,
      type: input.type || null,
      description: input.description || null,
      funder: input.funder || null,
      totalBudget: Number(input.total_budget) || 0,
      status: 'open',
      opensAt: input.opens_at || null,
      closesAt: input.closes_at || null,
      owner: input.owner || null,
      notes: input.notes || null,
    });
    const saved = await this.programs.save(program);
    await this.recordEvent(organizationId, actor.id, 'program', saved.id, 'created', code);
    await this.log(actor, 'grants.program.created', 'grant_program', saved.id, { code });
    return saved;
  }

  async listPrograms(
    organizationId: string,
    filters: { status?: string; type?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.programs
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('p.status = :status', { status: filters.status });
    }
    if (filters.type) {
      qb.andWhere('p.type = :type', { type: filters.type });
    }
    const [items, total] = await qb
      .orderBy('p.code', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getProgram(organizationId: string, id: string) {
    return this.programOrThrow(organizationId, id);
  }

  async updateProgram(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const program = await this.programOrThrow(organizationId, id);
    if (program.status === 'archived') {
      throw new BadRequestException('An archived program is read-only');
    }
    const whitelist = [
      'title', 'type', 'description', 'funder', 'total_budget', 'owner', 'notes',
    ];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (program as any)[key] = input[key];
        changed.push(key);
      }
    }
    const saved = await this.programs.save(program);
    await this.recordEvent(organizationId, actor.id, 'program', id, 'updated', changed.join(','));
    await this.log(actor, 'grants.program.updated', 'grant_program', id, { changed });
    return saved;
  }

  async setProgramStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
    reason?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const program = await this.programOrThrow(organizationId, id);
    if (!['open', 'closed', 'archived'].includes(status)) {
      throw new BadRequestException('Invalid program status');
    }
    if (program.status === status) return program;
    program.status = status as any;
    const saved = await this.programs.save(program);
    await this.recordEvent(organizationId, actor.id, 'program', id, 'status', status);
    await this.log(actor, 'grants.program.status_changed', 'grant_program', id, {
      status,
      reason,
    });
    return saved;
  }

  // ----------------------------------------------------- Applications

  async createApplication(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const program = await this.programOrThrow(organizationId, input.program_id);
    if (program.status !== 'open') {
      throw new BadRequestException('Applications can only be created for open programs');
    }
    const duplicate = await this.applications.findOne({
      where: { organizationId, programId: program.id, applicantRef: input.applicant_ref },
    });
    if (duplicate) {
      throw new ConflictException('An application already exists for this applicant and program');
    }
    const application = this.applications.create({
      organizationId,
      code: generateCode(CODE_PREFIX_APP),
      programId: program.id,
      applicantName: String(input.applicant_name || '').trim(),
      applicantEmail: String(input.applicant_email || '').trim(),
      applicantRef: String(input.applicant_ref || '').trim(),
      proposal_title: input.proposal_title || null,
      proposal_summary: input.proposal_summary || null,
      requestedAmount: Number(input.requested_amount) || 0,
      status: 'draft',
    });
    const saved = await this.applications.save(application);
    await this.recordEvent(
      organizationId,
      actor.id,
      'application',
      saved.id,
      'created',
      saved.code,
    );
    await this.log(actor, 'grants.application.created', 'grant_application', saved.id, {
      program_id: program.id,
      applicant_ref: saved.applicantRef,
    });
    return saved;
  }

  async listApplications(
    organizationId: string,
    filters: {
      programId?: string;
      status?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.applications
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId });
    if (filters.programId) {
      qb.andWhere('a.program_id = :programId', { programId: filters.programId });
    }
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getApplication(organizationId: string, id: string) {
    return this.applicationOrThrow(organizationId, id);
  }

  async updateApplication(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const application = await this.applicationOrThrow(organizationId, id);
    if (application.status !== 'draft') {
      throw new BadRequestException('Only draft applications can be edited');
    }
    const whitelist = [
      'applicant_name', 'applicant_email', 'applicant_ref', 'proposal_title',
      'proposal_summary', 'requested_amount',
    ];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (application as any)[key] = input[key];
        changed.push(key);
      }
    }
    const saved = await this.applications.save(application);
    await this.recordEvent(organizationId, actor.id, 'application', id, 'updated', changed.join(','));
    await this.log(actor, 'grants.application.updated', 'grant_application', id, { changed });
    return saved;
  }

  async setApplicationStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
    decisionReason?: string,
    reviewer?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const application = await this.applicationOrThrow(organizationId, id);
    const reason = validateTransition(APPLICATION_TRANSITIONS, application.status, status, 'application');
    if (reason) throw new BadRequestException(reason);
    if (status === 'submitted') application.submittedAt = new Date().toISOString().slice(0, 10);
    if (status === 'awarded' || status === 'rejected') {
      application.decisionAt = new Date().toISOString().slice(0, 10);
      application.decision_reason = decisionReason || null;
      application.reviewer = reviewer || null;
    }
    application.status = status as any;
    const saved = await this.applications.save(application);
    await this.recordEvent(organizationId, actor.id, 'application', id, 'status', status);
    await this.log(actor, 'grants.application.status_changed', 'grant_application', id, {
      status,
      decision_reason: decisionReason,
    });
    await this.emit(organizationId, 'grants.application.status_changed', {
      application_id: id,
      program_id: application.programId,
      status,
    });
    return saved;
  }

  // ------------------------------------------------------------ Awards

  async createAward(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const application = await this.applicationOrThrow(organizationId, input.application_id);
    if (application.status !== 'awarded') {
      throw new BadRequestException('Awards can only be created for awarded applications');
    }
    const existing = await this.awards.findOne({
      where: { organizationId, applicationId: application.id },
    });
    if (existing) throw new ConflictException('An award already exists for this application');
    const awardedAmount = Number(input.awarded_amount) || 0;
    if (awardedAmount <= 0) {
      throw new BadRequestException('awarded_amount must be positive');
    }
    const award = this.awards.create({
      organizationId,
      code: generateCode(CODE_PREFIX_AWARD),
      applicationId: application.id,
      awardedAmount,
      disbursedAmount: 0,
      status: 'active',
      startDate: input.start_date || null,
      endDate: input.end_date || null,
      closeOutDue: input.close_out_due || null,
      reportingCadence: input.reporting_cadence || 'quarterly',
      grant_manager: input.grant_manager || null,
      terms_conditions: input.terms_conditions || null,
    });
    const saved = await this.awards.save(award);
    await this.recordEvent(organizationId, actor.id, 'award', saved.id, 'created', saved.code);
    await this.log(actor, 'grants.award.created', 'grant_award', saved.id, {
      application_id: application.id,
      awarded_amount: saved.awardedAmount,
    });
    await this.emit(organizationId, 'grants.award.created', {
      award_id: saved.id,
      application_id: application.id,
      awarded_amount: saved.awardedAmount,
    });
    return saved;
  }

  async listAwards(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.awards
      .createQueryBuilder('aw')
      .where('aw.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('aw.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('aw.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getAward(organizationId: string, id: string) {
    return this.awardOrThrow(organizationId, id);
  }

  async setAwardStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
    terminationReason?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const award = await this.awardOrThrow(organizationId, id);
    const reason = validateTransition(AWARD_TRANSITIONS, award.status, status, 'award');
    if (reason) throw new BadRequestException(reason);
    if (status === 'terminated' || status === 'clawed_back') {
      award.termination_reason = terminationReason || null;
    }
    award.status = status as any;
    const saved = await this.awards.save(award);
    await this.recordEvent(organizationId, actor.id, 'award', id, 'status', status);
    await this.log(actor, 'grants.award.status_changed', 'grant_award', id, { status, termination_reason: terminationReason });
    await this.emit(organizationId, 'grants.award.status_changed', {
      award_id: id,
      status,
    });
    return saved;
  }

  async disburseAward(
    userId: string,
    organizationId: string,
    id: string,
    amount: number,
    reference?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const award = await this.awardOrThrow(organizationId, id);
    if (award.status !== 'active') {
      throw new BadRequestException('Only active awards can be disbursed');
    }
    const disbursement = Math.max(0, Number(amount) || 0);
    if (disbursement <= 0) throw new BadRequestException('amount must be positive');
    const headroom = award.awardedAmount - award.disbursedAmount;
    if (disbursement > headroom) {
      throw new BadRequestException(`Disbursement exceeds remaining headroom of ${headroom}`);
    }
    award.disbursedAmount = round2(award.disbursedAmount + disbursement);
    const saved = await this.awards.save(award);
    await this.recordEvent(
      organizationId,
      actor.id,
      'award',
      id,
      'disbursed',
      `amount=${disbursement}${reference ? ` ref=${reference}` : ''}`,
    );
    await this.log(actor, 'grants.award.disbursed', 'grant_award', id, {
      amount: disbursement,
      reference,
      new_disbursed_amount: saved.disbursedAmount,
    });
    await this.emit(organizationId, 'grants.award.disbursed', {
      award_id: id,
      amount: disbursement,
      total_disbursed: saved.disbursedAmount,
    });
    return saved;
  }

  // -------------------------------------------------------- Milestones

  async listMilestones(
    organizationId: string,
    filters: { awardId?: string; status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.milestones
      .createQueryBuilder('m')
      .where('m.organization_id = :organizationId', { organizationId });
    if (filters.awardId) {
      qb.andWhere('m.award_id = :awardId', { awardId: filters.awardId });
    }
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('m.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('m.due_date', 'ASC', 'NULLS LAST')
      .addOrderBy('m.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async createMilestone(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const award = await this.awardOrThrow(organizationId, input.award_id);
    if (award.status !== 'active') {
      throw new BadRequestException('Milestones can only be added to active awards');
    }
    const milestone = this.milestones.create({
      organizationId,
      awardId: award.id,
      title: String(input.title || '').trim(),
      description: input.description || null,
      amount: Number(input.amount) || 0,
      dueDate: input.due_date || null,
      status: input.status || 'pending',
    });
    const saved = await this.milestones.save(milestone);
    await this.recordEvent(organizationId, actor.id, 'milestone', saved.id, 'created');
    await this.log(actor, 'grants.milestone.created', 'grant_milestone', saved.id, {
      award_id: award.id,
      amount: saved.amount,
    });
    return saved;
  }

  async setMilestoneStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
    reviewer?: string,
    outcomeNotes?: string,
    submittedAt?: string,
    dueDate?: string,
    amount?: number,
  ) {
    const actor = this.actor(userId, organizationId);
    const milestone = await this.milestones.findOne({ where: { id, organizationId } });
    if (!milestone) throw new NotFoundException('Grant milestone not found');
    const oldStatus = milestone.status;
    const transitionMap: Record<string, string[]> = {
      pending: ['submitted'],
      submitted: ['accepted', 'rejected'],
      accepted: [],
      rejected: [],
      overdue: ['submitted', 'accepted', 'rejected'],
    };
    const allowed = transitionMap[oldStatus] || [];
    if (!allowed.includes(status)) {
      throw new BadRequestException(`Illegal milestone transition ${oldStatus} -> ${status}`);
    }
    milestone.status = status as any;
    if (status === 'submitted') milestone.submittedAt = submittedAt || new Date().toISOString().slice(0, 10);
    if (status === 'accepted' || status === 'rejected') {
      milestone.reviewer = reviewer || null;
      milestone.outcome_notes = outcomeNotes || null;
      if (status === 'accepted') milestone.acceptedAt = new Date().toISOString().slice(0, 10);
    }
    if (dueDate !== undefined) milestone.dueDate = dueDate;
    if (amount !== undefined) milestone.amount = Number(amount) || 0;
    const saved = await this.milestones.save(milestone);
    await this.recordEvent(organizationId, actor.id, 'milestone', id, 'status', status);
    await this.log(actor, 'grants.milestone.status_changed', 'grant_milestone', id, {
      status,
      from: oldStatus,
    });
    return saved;
  }

  // -------------------------------------------------------- Compliance

  async listCompliance(
    organizationId: string,
    filters: { awardId?: string; status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.compliance
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (filters.awardId) {
      qb.andWhere('c.award_id = :awardId', { awardId: filters.awardId });
    }
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('c.due_date', 'ASC', 'NULLS LAST')
      .addOrderBy('c.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async createCompliance(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const award = await this.awardOrThrow(organizationId, input.award_id);
    const complianceItem = this.compliance.create({
      organizationId,
      awardId: award.id,
      obligationTitle: String(input.obligation_title || '').trim(),
      description: input.description || null,
      dueDate: input.due_date || null,
      status: 'pending',
    });
    const saved = await this.compliance.save(complianceItem);
    await this.recordEvent(organizationId, actor.id, 'compliance', saved.id, 'created');
    await this.log(actor, 'grants.compliance.created', 'grant_compliance', saved.id, {
      award_id: award.id,
      obligation_title: saved.obligationTitle,
    });
    return saved;
  }

  async setComplianceStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
    evidenceRef?: string,
    reviewer?: string,
    waiverReason?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const item = await this.compliance.findOne({ where: { id, organizationId } });
    if (!item) throw new NotFoundException('Grant compliance obligation not found');
    const oldStatus = item.status;
    const transitionMap: Record<string, string[]> = {
      pending: ['submitted', 'waived'],
      submitted: ['accepted', 'overdue', 'waived'],
      accepted: [],
      overdue: ['submitted', 'accepted', 'waived'],
      waived: [],
    };
    const allowed = transitionMap[oldStatus] || [];
    if (!allowed.includes(status)) {
      throw new BadRequestException(`Illegal compliance transition ${oldStatus} -> ${status}`);
    }
    item.status = status as any;
    if (status === 'submitted') item.submittedAt = new Date().toISOString().slice(0, 10);
    if (status === 'accepted' || status === 'waived') {
      item.reviewer = reviewer || null;
      if (status === 'waived') item.waiver_reason = waiverReason || null;
    }
    if (evidenceRef !== undefined) item.evidence_ref = evidenceRef;
    const saved = await this.compliance.save(item);
    await this.recordEvent(organizationId, actor.id, 'compliance', id, 'status', status);
    await this.log(actor, 'grants.compliance.status_changed', 'grant_compliance', id, {
      status,
      from: oldStatus,
    });
    return saved;
  }

  // -------------------------------------------------------- Milestone schedule & dashboard

  async milestoneSchedule(
    awardId: string,
    awardAmount: number,
    milestones: Array<{ title: string; due_date?: string | null; amount: number; status?: string }>,
  ) {
    return disbursementSchedule(milestones, awardAmount);
  }

  async allowableExpenseSummary(
    expenses: Array<{ amount: number; allowable?: boolean; category?: string }>,
    disbursed = 0,
  ) {
    return allowableExpenses(expenses, disbursed);
  }

  async matchingRequirement(awardAmount: number, matchRatePercent: number) {
    return matchingRequirement(awardAmount, matchRatePercent);
  }

  async matchingRatio(grantAmount: number, matchingAmount: number) {
    return matchingRatio(grantAmount, matchingAmount);
  }

  async dashboard(organizationId: string) {
    const [programs, applications, awards] = await Promise.all([
      this.programs.find({ where: { organizationId } }),
      this.applications.find({ where: { organizationId } }),
      this.awards.find({ where: { organizationId } }),
    ]);
    const summary = portfolioSummary(
      programs.map((p) => ({ status: p.status })),
      applications.map((a) => ({ status: a.status })),
      awards.map((aw) => ({
        status: aw.status,
        amount: aw.awardedAmount,
        disbursed_amount: aw.disbursedAmount,
      })),
    );
    const openApplications = applications.filter((a) => a.status !== 'awarded' && a.status !== 'rejected' && a.status !== 'withdrawn');
    const activeAwards = awards.filter((aw) => aw.status === 'active');
    const totalRequested = applications.reduce((sum, a) => sum + Number(a.requestedAmount || 0), 0);
    const totalAwarded = awards.reduce((sum, aw) => sum + Number(aw.awardedAmount || 0), 0);
    const totalDisbursed = awards.reduce((sum, aw) => sum + Number(aw.disbursedAmount || 0), 0);
    return {
      ...summary,
      total_requested: round2(totalRequested),
      total_awarded: round2(totalAwarded),
      total_disbursed: round2(totalDisbursed),
      open_applications: openApplications.length,
      active_awards: activeAwards.length,
      programs_by_status: programs.reduce<Record<string, number>>((acc, p) => {
        acc[p.status] = (acc[p.status] || 0) + 1;
        return acc;
      }, {}),
      applications_by_status: applications.reduce<Record<string, number>>((acc, a) => {
        acc[a.status] = (acc[a.status] || 0) + 1;
        return acc;
      }, {}),
      awards_by_status: awards.reduce<Record<string, number>>((acc, aw) => {
        acc[aw.status] = (acc[aw.status] || 0) + 1;
        return acc;
      }, {}),
    };
  }

  async events(
    organizationId: string,
    filters: { entityType?: string; entityId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 50));
    const qb = this.eventsRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (filters.entityType) {
      qb.andWhere('e.entity_type = :entityType', { entityType: filters.entityType });
    }
    if (filters.entityId) {
      qb.andWhere('e.entity_id = :entityId', { entityId: filters.entityId });
    }
    const [items, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async exportCsv(kind: string, organizationId: string): Promise<string> {
    const quote = (value: unknown): string => {
      const text = value == null ? '' : String(value);
      if (/[",\n\r]/.test(text)) {
        return `"${text.replace(/"/g, '""')}"`;
      }
      return text;
    };
    const rows: string[] = [];
    if (kind === 'programs') {
      const items = await this.programs.find({ where: { organizationId } });
      rows.push('id,code,title,type,funder,total_budget,status,opens_at,closes_at,owner');
      for (const item of items) {
        rows.push([
          item.id, quote(item.code), quote(item.title), quote(item.type), quote(item.funder),
          item.totalBudget, item.status, quote(item.opensAt), quote(item.closesAt), quote(item.owner),
        ].join(','));
      }
    } else if (kind === 'applications') {
      const items = await this.applications.find({ where: { organizationId } });
      rows.push('id,program_id,applicant_name,applicant_email,applicant_ref,proposal_title,requested_amount,status,submitted_at');
      for (const item of items) {
        rows.push([
          item.id, item.programId, quote(item.applicantName), quote(item.applicantEmail),
          quote(item.applicantRef), quote(item.proposal_title), item.requestedAmount, item.status, quote(item.submittedAt),
        ].join(','));
      }
    } else if (kind === 'awards') {
      const items = await this.awards.find({ where: { organizationId } });
      rows.push('id,application_id,awarded_amount,disbursed_amount,status,start_date,end_date,grant_manager');
      for (const item of items) {
        rows.push([
          item.id, item.applicationId, item.awardedAmount, item.disbursedAmount, item.status,
          quote(item.startDate), quote(item.endDate), quote(item.grant_manager),
        ].join(','));
      }
    } else {
      throw new BadRequestException('Unsupported export kind');
    }
    return rows.join('\n');
  }
}