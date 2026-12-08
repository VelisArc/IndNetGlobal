import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import {
  Application,
  ApplicationStage,
  Candidate,
  Interview,
  Offer,
  OfferStatus,
  Recommendation,
  RecruitingEvent,
  Requisition,
  RequisitionStatus,
} from './entities';
import { AuditService } from '../audit/audit.service';
import {
  applicationScore,
  emailKey,
  funnelMetrics,
  hiringStats,
  isTerminalStage,
  offerAcceptance,
  requisitionHealth,
  recruitingNumber,
  salaryBandCheck,
  stageRank,
} from './recruiting-math.util';

const MAX_ROWS = 500;

@Injectable()
export class RecruitingService {
  private readonly logger = new Logger(RecruitingService.name);

  constructor(
    @InjectRepository(Requisition)
    private readonly requisitions: Repository<Requisition>,
    @InjectRepository(Candidate)
    private readonly candidates: Repository<Candidate>,
    @InjectRepository(Application)
    private readonly applications: Repository<Application>,
    @InjectRepository(Interview)
    private readonly interviews: Repository<Interview>,
    @InjectRepository(Offer)
    private readonly offers: Repository<Offer>,
    @InjectRepository(RecruitingEvent)
    private readonly events: Repository<RecruitingEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  private actor(userId: string, organizationId: string) {
    return { id: userId, organization_id: organizationId };
  }

  private async log(actor: any, action: string, resourceType: string, resourceId: string, metadata?: Record<string, unknown>) {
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
      this.logger.warn(`Recruiting audit ${action} failed: ${String(error)}`);
    }
  }

  private async event(organizationId: string, actorId: string, entityType: string, entityId: string, action: string, detail?: string) {
    try {
      await this.events.save(
        this.events.create({
          organizationId,
          entityType,
          entityId,
          action,
          detail: detail || null,
          actorId,
        }),
      );
    } catch (error) {
      this.logger.warn(`Recruiting event ${action} failed: ${String(error)}`);
    }
  }

  private async reqOrThrow(organizationId: string, id: string) {
    const req = await this.requisitions.findOne({ where: { id, organizationId } });
    if (!req) throw new NotFoundException('Requisition not found');
    return req;
  }

  private async candOrThrow(organizationId: string, id: string) {
    const cand = await this.candidates.findOne({ where: { id, organizationId } });
    if (!cand) throw new NotFoundException('Candidate not found');
    return cand;
  }

  private async appOrThrow(organizationId: string, id: string) {
    const app = await this.applications.findOne({ where: { id, organizationId } });
    if (!app) throw new NotFoundException('Application not found');
    return app;
  }

  async createRequisition(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const duplicate = await this.requisitions.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Requisition code ${code} already exists`);
    const openings = Number(input.openings) || 1;
    if (openings < 1) throw new BadRequestException('openings must be at least 1');
    const budgetMin = input.budget_min != null ? Number(input.budget_min) : null;
    const budgetMax = input.budget_max != null ? Number(input.budget_max) : null;
    if (budgetMin != null && budgetMin < 0) throw new BadRequestException('budget_min must be non-negative');
    if (budgetMax != null && budgetMax < 0) throw new BadRequestException('budget_max must be non-negative');
    if (budgetMin != null && budgetMax != null && budgetMax < budgetMin) {
      throw new BadRequestException('budget_max must be >= budget_min');
    }
    const requisition = this.requisitions.create({
      organizationId,
      code,
      title: String(input.title || '').trim(),
      department: input.department || null,
      location: input.location || null,
      employmentType: input.employment_type || 'full_time',
      openings,
      filled: 0,
      budgetMin: budgetMin != null ? String(budgetMin.toFixed(2)) : null,
      budgetMax: budgetMax != null ? String(budgetMax.toFixed(2)) : null,
      currency: input.currency || null,
      hiringManager: input.hiring_manager || null,
      targetDate: input.target_date || null,
      status: input.status || 'draft',
      onboardingCourseId: input.onboarding_course_id || null,
      description: input.description || null,
      notes: input.notes || null,
    });
    if (!requisition.title) throw new BadRequestException('title is required');
    const saved = await this.requisitions.save(requisition);
    await this.event(organizationId, actor.id, 'requisition', saved.id, 'created', code);
    await this.log(actor, 'requisition.created', 'recruiting_requisition', saved.id, { code });
    return saved;
  }

  async listRequisitions(organizationId: string, filters: { status?: string; page?: number; limit?: number } = {}) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.requisitions.createQueryBuilder('r').where('r.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('r.status = :status', { status: filters.status });
    }
    const [items, total] = await qb.orderBy('r.created_at', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async getRequisition(organizationId: string, id: string) {
    const req = await this.reqOrThrow(organizationId, id);
    const [applications, interviews] = await Promise.all([
      this.applications.find({ where: { organizationId, requisitionId: id }, order: { appliedAt: 'DESC' } }),
      this.interviews.find({ where: { organizationId } }),
    ]);
    const appIds = applications.map((a) => a.id);
    const appInterviews = appIds.length ? await this.interviews.find({ where: { organizationId, applicationId: In(appIds) } }) : [];
    const offers = await this.offers.find({ where: { organizationId } });
    const appOffers = appIds.length ? await this.offers.find({ where: { organizationId, applicationId: In(appIds) } }) : [];
    return {
      requisition: req,
      applications,
      interviews: appInterviews,
      offers: appOffers,
    };
  }

  async updateRequisitionStatus(organizationId: string, id: string, dto: { status: string; actor_id?: string }) {
    const req = await this.reqOrThrow(organizationId, id);
    const validStatuses: ReadonlyArray<RequisitionStatus> = ['draft', 'open', 'on_hold', 'closed', 'cancelled'];
    if (!(validStatuses as readonly string[]).includes(dto.status)) {
      throw new BadRequestException('Invalid status');
    }
    const next = dto.status as RequisitionStatus;
    const from = req.status;
    if (['closed', 'cancelled'].includes(from) && next !== from) {
      throw new BadRequestException('Terminal requisition cannot be reopened');
    }
    req.status = next;
    const saved = await this.requisitions.save(req);
    await this.event(organizationId, dto.actor_id || '', 'requisition', id, 'status_changed', `from ${from} to ${next}`);
    await this.log({ id: dto.actor_id || '', organization_id: organizationId }, 'requisition.status_changed', 'recruiting_requisition', id, { from, to: next });
    return saved;
  }

  async createCandidate(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const email = String(input.email || '').trim().toLowerCase();
    if (!email) throw new BadRequestException('email is required');
    const duplicate = await this.candidates.findOne({ where: { organizationId, email } });
    if (duplicate) throw new ConflictException(`Candidate with email ${email} already exists`);
    const candidate = this.candidates.create({
      organizationId,
      ref: String(input.ref || '').trim() || email,
      name: String(input.name || '').trim(),
      email,
      phone: input.phone || null,
      source: input.source || null,
      location: input.location || null,
      currentEmployer: input.current_employer || null,
      currentTitle: input.current_title || null,
      expectedSalary: input.expected_salary != null ? String(Number(input.expected_salary).toFixed(2)) : null,
      tags: input.tags || null,
      status: input.status || 'active',
      notes: input.notes || null,
    });
    if (!candidate.name) throw new BadRequestException('name is required');
    const saved = await this.candidates.save(candidate);
    await this.event(organizationId, actor.id, 'candidate', saved.id, 'created', email);
    await this.log(actor, 'candidate.created', 'recruiting_candidate', saved.id, { email });
    return saved;
  }

  async listCandidates(organizationId: string, filters: { status?: string; page?: number; limit?: number } = {}) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.candidates.createQueryBuilder('c').where('c.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    const [items, total] = await qb.orderBy('c.created_at', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async listApplications(
    organizationId: string,
    filters: { stage?: string; requisitionId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const query = this.applications
      .createQueryBuilder('application')
      .where('application.organization_id = :organizationId', { organizationId });
    if (filters.stage && filters.stage !== 'all') query.andWhere('application.stage = :stage', { stage: filters.stage });
    if (filters.requisitionId) query.andWhere('application.requisition_id = :requisitionId', { requisitionId: filters.requisitionId });
    const [items, total] = await query
      .orderBy('application.applied_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async listInterviews(
    organizationId: string,
    filters: { status?: string; applicationId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const query = this.interviews
      .createQueryBuilder('interview')
      .where('interview.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') query.andWhere('interview.status = :status', { status: filters.status });
    if (filters.applicationId) query.andWhere('interview.application_id = :applicationId', { applicationId: filters.applicationId });
    const [items, total] = await query
      .orderBy('interview.scheduled_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async listOffers(
    organizationId: string,
    filters: { status?: string; applicationId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const query = this.offers
      .createQueryBuilder('offer')
      .where('offer.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') query.andWhere('offer.status = :status', { status: filters.status });
    if (filters.applicationId) query.andWhere('offer.application_id = :applicationId', { applicationId: filters.applicationId });
    const [items, total] = await query
      .orderBy('offer.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async createApplication(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const requisition = await this.reqOrThrow(organizationId, input.requisition_id);
    const candidate = await this.candOrThrow(organizationId, input.candidate_id);
    const existing = await this.applications.findOne({ where: { organizationId, requisitionId: input.requisition_id, candidateId: input.candidate_id } });
    if (existing) throw new ConflictException('Candidate has already applied to this requisition');
    if (isTerminalStage(requisition.status)) throw new BadRequestException('Cannot apply to a closed or cancelled requisition');
    const stage = input.stage || 'applied';
    const application = this.applications.create({
      organizationId,
      requisitionId: input.requisition_id,
      candidateId: input.candidate_id,
      stage,
      rating: input.rating != null ? String(Number(input.rating).toFixed(2)) : '0',
      source: input.source || null,
      appliedAt: input.applied_at || new Date(),
      decidedAt: input.decided_at || null,
      rejectionReason: input.rejection_reason || null,
      coverNote: input.cover_note || null,
      notes: input.notes || null,
    });
    const saved = await this.applications.save(application);
    await this.event(organizationId, actor.id, 'application', saved.id, 'created', `${candidate.ref} -> ${requisition.code}`);
    await this.log(actor, 'application.created', 'recruiting_application', saved.id, { requisitionId: input.requisition_id, candidateId: input.candidate_id });
    return saved;
  }

  async updateApplicationStage(
    organizationId: string,
    id: string,
    dto: { stage: string; rating?: number; notes?: string; actor_id?: string },
  ) {
    const app = await this.appOrThrow(organizationId, id);
    const validStages: ReadonlyArray<ApplicationStage> = [
      'applied',
      'screen',
      'assess',
      'interview',
      'offer',
      'hired',
      'rejected',
      'withdrawn',
    ];
    if (!(validStages as readonly string[]).includes(dto.stage) || !stageRank(dto.stage)) {
      throw new BadRequestException('Invalid stage');
    }
    const nextStage = dto.stage as ApplicationStage;
    if (isTerminalStage(app.stage) && nextStage !== app.stage) {
      throw new BadRequestException('Terminal application stage cannot be changed');
    }
    app.stage = nextStage;
    app.rating = dto.rating != null ? String(Number(dto.rating).toFixed(2)) : app.rating;
    app.decidedAt = isTerminalStage(nextStage) ? (app.decidedAt || new Date()) : null;
    app.rejectionReason = nextStage === 'rejected' ? (dto.notes || app.rejectionReason || null) : app.rejectionReason;
    app.notes = dto.notes ?? app.notes;
    const saved = await this.applications.save(app);
    await this.event(organizationId, dto.actor_id || '', 'application', id, 'stage_changed', `to ${nextStage}`);
    return saved;
  }

  async createInterview(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const application = await this.appOrThrow(organizationId, input.application_id);
    const interview = this.interviews.create({
      organizationId,
      applicationId: input.application_id,
      round: Number(input.round) || 1,
      type: input.type || 'technical',
      scheduledAt: input.scheduled_at || new Date(),
      interviewer: input.interviewer || null,
      status: input.status || 'scheduled',
      score: input.score != null ? String(Number(input.score).toFixed(2)) : null,
      recommendation: input.recommendation || null,
      notes: input.notes || null,
    });
    const saved = await this.interviews.save(interview);
    await this.event(organizationId, actor.id, 'interview', saved.id, 'scheduled', `round ${saved.round}`);
    await this.log(actor, 'interview.scheduled', 'recruiting_interview', saved.id, { applicationId: input.application_id });
    return saved;
  }

  async scoreInterview(
    organizationId: string,
    id: string,
    dto: { score: number; recommendation?: string; notes?: string; actor_id?: string },
  ) {
    const interview = await this.interviews.findOne({ where: { id, organizationId } });
    if (!interview) throw new NotFoundException('Interview not found');
    if (interview.status === 'completed') throw new BadRequestException('Completed interview cannot be rescored');
    const validRecommendations: ReadonlyArray<Recommendation> = ['strong_hire', 'hire', 'no_hire', 'strong_no_hire'];
    if (dto.recommendation && !(validRecommendations as readonly string[]).includes(dto.recommendation)) {
      throw new BadRequestException('Invalid recommendation');
    }
    interview.score = String(Number(dto.score).toFixed(2));
    interview.recommendation = (dto.recommendation as Recommendation | undefined) || null;
    interview.notes = dto.notes ?? interview.notes;
    interview.status = 'completed';
    const saved = await this.interviews.save(interview);
    await this.event(organizationId, dto.actor_id || '', 'interview', id, 'scored', `score ${saved.score}`);
    return saved;
  }

  async createOffer(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const application = await this.appOrThrow(organizationId, input.application_id);
    if (application.stage !== 'offer' && application.stage !== 'interview') {
      throw new BadRequestException('Offer requires application at interview or offer stage');
    }
    const existingOffer = await this.offers.findOne({ where: { organizationId, applicationId: input.application_id } });
    if (existingOffer) throw new ConflictException('An offer already exists for this application');
    const salary = Number(input.salary);
    if (!Number.isFinite(salary) || salary < 0) throw new BadRequestException('salary must be non-negative');
    const requisition = await this.requisitions.findOne({ where: { id: application.requisitionId, organizationId } });
    const bandCheck = requisition ? salaryBandCheck(salary, requisition.budgetMin ? Number(requisition.budgetMin) : null, requisition.budgetMax ? Number(requisition.budgetMax) : null) : 'within';
    const count = await this.offers.count({ where: { organizationId } });
    const offerNumber = recruitingNumber('OFF', count + 1, new Date());
    const offer = this.offers.create({
      organizationId,
      applicationId: input.application_id,
      offerNumber,
      salary: String(salary.toFixed(2)),
      currency: input.currency || 'USD',
      joiningDate: input.joining_date || null,
      status: 'draft',
      sentAt: null,
      respondedAt: null,
      notes: input.notes || null,
    });
    const saved = await this.offers.save(offer);
    await this.event(organizationId, actor.id, 'offer', saved.id, 'drafted', offerNumber);
    await this.log(actor, 'offer.drafted', 'recruiting_offer', saved.id, { offerNumber, bandCheck });
    return { offer: saved, salaryBandCheck: bandCheck };
  }

  async updateOfferStatus(
    organizationId: string,
    id: string,
    dto: { status: string; notes?: string; actor_id?: string },
  ) {
    const offer = await this.offers.findOne({ where: { id, organizationId } });
    if (!offer) throw new NotFoundException('Offer not found');
    const validOfferStatuses: ReadonlyArray<OfferStatus> = ['draft', 'approved', 'sent', 'accepted', 'declined', 'withdrawn'];
    if (!(validOfferStatuses as readonly string[]).includes(dto.status)) {
      throw new BadRequestException('Invalid offer status');
    }
    const next = dto.status as OfferStatus;
    const validFrom: Record<string, string[]> = {
      draft: ['approved', 'withdrawn'],
      approved: ['sent', 'withdrawn'],
      sent: ['accepted', 'declined', 'withdrawn'],
      accepted: [],
      declined: [],
      withdrawn: [],
    };
    if (!validFrom[offer.status].includes(next)) {
      throw new BadRequestException(`Cannot move offer from ${offer.status} to ${next}`);
    }
    offer.status = next;
    if (next === 'sent') offer.sentAt = new Date();
    if (['accepted', 'declined', 'withdrawn'].includes(next)) offer.respondedAt = new Date();
    offer.notes = dto.notes ?? offer.notes;
    const saved = await this.offers.save(offer);
    if (next === 'accepted') {
      const app = await this.applications.findOne({ where: { id: offer.applicationId, organizationId } });
      if (app && app.stage !== 'hired') {
        app.stage = 'hired';
        app.decidedAt = new Date();
        await this.applications.save(app);
        const req = await this.requisitions.findOne({ where: { id: app.requisitionId, organizationId } });
        if (req) {
          req.filled = Math.min((req.filled || 0) + 1, req.openings);
          if (req.filled >= req.openings) req.status = 'closed';
          await this.requisitions.save(req);
        }
      }
    }
    await this.event(organizationId, (dto as any).actor_id || '', 'offer', id, 'status_changed', `to ${next}`);
    return saved;
  }

  async getStats(organizationId: string) {
    const [reqs, apps, cand, ints, offs] = await Promise.all([
      this.requisitions.find({ where: { organizationId } }),
      this.applications.find({ where: { organizationId } }),
      this.candidates.find({ where: { organizationId } }),
      this.interviews.find({ where: { organizationId } }),
      this.offers.find({ where: { organizationId } }),
    ]);
    return {
      requisitions: reqs.length,
      openRequisitions: reqs.filter((r) => r.status === 'open').length,
      candidates: cand.length,
      activeCandidates: cand.filter((c) => c.status === 'active').length,
      applications: apps.length,
      interviews: ints.length,
      completedInterviews: ints.filter((i) => i.status === 'completed').length,
      offers: offs.length,
      acceptedOffers: offs.filter((o) => o.status === 'accepted').length,
      requisitionHealth: reqs.map((r) => requisitionHealth({ openings: r.openings, filled: r.filled, created_at: r.createdAt, target_date: r.targetDate, status: r.status, applications: apps.filter((a) => a.requisitionId === r.id).length })),
      funnel: funnelMetrics(apps.map((a) => ({ stage: a.stage }))),
      offerAcceptance: offerAcceptance(offs.map((o) => ({ status: o.status }))),
      hiringStats: hiringStats(apps.map((a) => ({ stage: a.stage, rating: Number(a.rating) }))),
    };
  }

  async getRequisitionHealth(organizationId: string, id: string) {
    const req = await this.reqOrThrow(organizationId, id);
    const apps = await this.applications.find({ where: { organizationId, requisitionId: id } });
    return requisitionHealth({ openings: req.openings, filled: req.filled, created_at: req.createdAt, target_date: req.targetDate, status: req.status, applications: apps.length });
  }
}
