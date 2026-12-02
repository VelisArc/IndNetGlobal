import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import {
  RecruitmentApplication,
  RecruitmentCandidate,
  RecruitmentInterview,
  RecruitmentJob,
  RecruitmentOffer,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';

export interface RecruitmentActor {
  id: string;
  organization_id: string;
}

/** Recruitment / ATS engine: jobs, candidates, applications, interviews, offers. */
@Injectable()
export class RecruitmentService {
  private readonly logger = new Logger(RecruitmentService.name);

  constructor(
    @InjectRepository(RecruitmentJob)
    private readonly jobs: Repository<RecruitmentJob>,
    @InjectRepository(RecruitmentCandidate)
    private readonly candidates: Repository<RecruitmentCandidate>,
    @InjectRepository(RecruitmentApplication)
    private readonly applications: Repository<RecruitmentApplication>,
    @InjectRepository(RecruitmentInterview)
    private readonly interviews: Repository<RecruitmentInterview>,
    @InjectRepository(RecruitmentOffer)
    private readonly offers: Repository<RecruitmentOffer>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async emit(
    organizationId: string,
    eventType: string,
    data: Record<string, any>,
  ): Promise<void> {
    await this.webhooks?.dispatchEvent(organizationId, eventType, data);
  }

  /* ---------- Jobs ---------- */

  async listJobs(organizationId: string, query: any) {
    const qb = this.jobs.createQueryBuilder('j').where(
      'j.organization_id = :orgId',
      { orgId: organizationId },
    );

    if (query.status) qb.andWhere('j.status = :status', { status: query.status });
    if (query.search) {
      qb.andWhere(
        '(j.title ILIKE :search OR j.job_number ILIKE :search OR j.department ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }
    if (query.department) qb.andWhere('j.department = :department', { department: query.department });

    const sort = query.sort ?? 'desc';
    qb.orderBy('j.created_at', sort === 'desc' ? 'DESC' : 'ASC');

    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(200, Math.max(1, parseInt(query.limit ?? '50', 10)));
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async createJob(actor: RecruitmentActor, dto: any) {
    const last = await this.jobs.findOne({
      where: { organizationId: actor.organization_id },
      order: { createdAt: 'DESC' },
    });
    const seq = last ? parseInt(last.jobNumber.replace(/^JOB-/, ''), 10) + 1 : 1;
    const jobNumber = `JOB-${String(seq).padStart(6, '0')}`;

    const job = this.jobs.create({
      organizationId: actor.organization_id,
      jobNumber,
      title: dto.title,
      description: dto.description ?? null,
      requirements: dto.requirements ?? null,
      responsibilities: dto.responsibilities ?? null,
      jobType: dto.jobType ?? 'full_time',
      employmentType: dto.employmentType ?? null,
      department: dto.department ?? null,
      location: dto.location ?? null,
      remotePolicy: dto.remotePolicy ?? null,
      salaryMin: dto.salaryMin ? Number(dto.salaryMin) : null,
      salaryMax: dto.salaryMax ? Number(dto.salaryMax) : null,
      currencyCode: dto.currencyCode ?? 'INR',
      status: 'draft',
      hiringManagerId: dto.hiringManagerId ?? null,
      recruiterId: dto.recruiterId ?? null,
      openingsCount: dto.openingsCount ?? 1,
      openingsFilled: 0,
      openDate: dto.openDate ? new Date(dto.openDate) : null,
      closeDate: dto.closeDate ? new Date(dto.closeDate) : null,
    });
    const saved = await this.jobs.save(job);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'recruitment.job.created',
      resource_type: 'recruitment_job',
      resource_id: saved.id,
      metadata: { job_number: saved.jobNumber, title: saved.title },
    });
    await this.emit(actor.organization_id, 'recruitment.job.created', {
      id: saved.id,
      job_number: saved.jobNumber,
      title: saved.title,
    });

    return saved;
  }

  async updateJob(actor: RecruitmentActor, id: string, dto: any) {
    const job = await this.jobs.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!job) throw new NotFoundException('Job not found');

    if (dto.title !== undefined) job.title = dto.title;
    if (dto.description !== undefined) job.description = dto.description ?? null;
    if (dto.status !== undefined) job.status = dto.status;
    if (dto.department !== undefined) job.department = dto.department ?? null;
    if (dto.location !== undefined) job.location = dto.location ?? null;
    if (dto.salaryMin !== undefined) job.salaryMin = dto.salaryMin ? Number(dto.salaryMin) : null;
    if (dto.salaryMax !== undefined) job.salaryMax = dto.salaryMax ? Number(dto.salaryMax) : null;
    if (dto.closeDate !== undefined) job.closeDate = dto.closeDate ? new Date(dto.closeDate) : null;

    const saved = await this.jobs.save(job);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'recruitment.job.updated',
      resource_type: 'recruitment_job',
      resource_id: job.id,
      metadata: dto,
    });
    await this.emit(actor.organization_id, 'recruitment.job.updated', {
      id: job.id,
      changes: dto,
    });

    return saved;
  }

  async getJob(organizationId: string, id: string) {
    const job = await this.jobs.findOne({
      where: { id, organizationId },
    });
    if (!job) throw new NotFoundException('Job not found');
    return job;
  }

  /* ---------- Candidates ---------- */

  async listCandidates(organizationId: string, query: any) {
    const qb = this.candidates.createQueryBuilder('c').where(
      'c.organization_id = :orgId',
      { orgId: organizationId },
    );

    if (query.status) qb.andWhere('c.status = :status', { status: query.status });
    if (query.search) {
      qb.andWhere(
        '(c.full_name ILIKE :search OR c.email ILIKE :search OR c.current_title ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    const sort = query.sort ?? 'desc';
    qb.orderBy('c.created_at', sort === 'desc' ? 'DESC' : 'ASC');

    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(200, Math.max(1, parseInt(query.limit ?? '50', 10)));
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async createCandidate(actor: RecruitmentActor, dto: any) {
    const existing = await this.candidates.findOne({
      where: {
        organizationId: actor.organization_id,
        email: dto.email,
      },
    });
    if (existing) {
      throw new BadRequestException(`Candidate with email ${dto.email} already exists`);
    }

    const candidate = this.candidates.create({
      organizationId: actor.organization_id,
      fullName: dto.fullName,
      email: dto.email,
      phone: dto.phone ?? null,
      headline: dto.headline ?? null,
      summary: dto.summary ?? null,
      resumeUrl: dto.resumeUrl ?? null,
      linkedinUrl: dto.linkedinUrl ?? null,
      currentEmployer: dto.currentEmployer ?? null,
      currentTitle: dto.currentTitle ?? null,
      yearsExperience: dto.yearsExperience ?? 0,
      noticePeriodDays: dto.noticePeriodDays ?? 0,
      expectedCtc: dto.expectedCtc ? Number(dto.expectedCtc) : null,
      currentCtc: dto.currentCtc ? Number(dto.currentCtc) : null,
      currencyCode: dto.currencyCode ?? 'INR',
      status: 'applied',
      skills: dto.skills ?? [],
      source: dto.source ?? null,
      referredBy: dto.referredBy ?? null,
    });
    const saved = await this.candidates.save(candidate);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'recruitment.candidate.created',
      resource_type: 'recruitment_candidate',
      resource_id: saved.id,
      metadata: { email: saved.email, full_name: saved.fullName },
    });
    await this.emit(actor.organization_id, 'recruitment.candidate.created', {
      id: saved.id,
      email: saved.email,
      full_name: saved.fullName,
    });

    return saved;
  }

  async getCandidate(organizationId: string, id: string) {
    const candidate = await this.candidates.findOne({
      where: { id, organizationId },
    });
    if (!candidate) throw new NotFoundException('Candidate not found');
    return candidate;
  }

  /* ---------- Applications ---------- */

  async apply(actor: RecruitmentActor, dto: any) {
    // Verify job and candidate exist and belong to org
    const job = await this.jobs.findOne({
      where: { id: dto.jobId, organizationId: actor.organization_id, status: 'open' },
    });
    if (!job) {
      throw new BadRequestException('Job not found or not open for applications');
    }

    const candidate = await this.candidates.findOne({
      where: { id: dto.candidateId, organizationId: actor.organization_id },
    });
    if (!candidate) throw new NotFoundException('Candidate not found');

    // Prevent duplicate application to same job by same candidate
    const existing = await this.applications.findOne({
      where: {
        organizationId: actor.organization_id,
        jobId: dto.jobId,
        candidateId: dto.candidateId,
      },
    });
    if (existing) {
      throw new BadRequestException('Candidate has already applied to this job');
    }

    const last = await this.applications.findOne({
      where: { organizationId: actor.organization_id },
      order: { createdAt: 'DESC' },
    });
    const seq = last ? parseInt(last.applicationNumber.replace(/^APP-/, ''), 10) + 1 : 1;
    const applicationNumber = `APP-${String(seq).padStart(6, '0')}`;

    const application = this.applications.create({
      organizationId: actor.organization_id,
      applicationNumber,
      jobId: dto.jobId,
      candidateId: dto.candidateId,
      status: 'submitted',
      coverLetter: dto.coverLetter ?? null,
      resumeUrl: dto.resumeUrl ?? null,
    });
    const saved = await this.applications.save(application);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'recruitment.application.created',
      resource_type: 'recruitment_application',
      resource_id: saved.id,
      metadata: { application_number: saved.applicationNumber, job_id: dto.jobId },
    });
    await this.emit(actor.organization_id, 'recruitment.application.created', {
      id: saved.id,
      application_number: saved.applicationNumber,
      job_id: dto.jobId,
      candidate_id: dto.candidateId,
    });

    return saved;
  }

  async listApplications(organizationId: string, query: any) {
    const qb = this.applications.createQueryBuilder('a').where(
      'a.organization_id = :orgId',
      { orgId: organizationId },
    );

    if (query.jobId) qb.andWhere('a.job_id = :jobId', { jobId: query.jobId });
    if (query.candidateId) qb.andWhere('a.candidate_id = :candidateId', { candidateId: query.candidateId });
    if (query.status) qb.andWhere('a.status = :status', { status: query.status });

    qb.orderBy('a.created_at', 'DESC');

    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(200, Math.max(1, parseInt(query.limit ?? '50', 10)));
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async updateApplicationStatus(actor: RecruitmentActor, id: string, dto: any) {
    const application = await this.applications.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!application) throw new NotFoundException('Application not found');

    application.status = dto.status;
    if (dto.screeningNotes !== undefined) application.screeningNotes = dto.screeningNotes;
    if (dto.screenedBy !== undefined) {
      application.screenedBy = dto.screenedBy;
      application.screenedAt = new Date();
    }

    const saved = await this.applications.save(application);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'recruitment.application.status_changed',
      resource_type: 'recruitment_application',
      resource_id: application.id,
      metadata: { status: dto.status },
    });
    await this.emit(actor.organization_id, 'recruitment.application.status_changed', {
      id: application.id,
      application_number: application.applicationNumber,
      status: dto.status,
    });

    return saved;
  }

  /* ---------- Interviews ---------- */

  async scheduleInterview(actor: RecruitmentActor, dto: any) {
    const application = await this.applications.findOne({
      where: { id: dto.applicationId, organizationId: actor.organization_id },
    });
    if (!application) throw new NotFoundException('Application not found');

    const scheduledAt = new Date(dto.scheduledAt);
    if (isNaN(scheduledAt.getTime())) {
      throw new BadRequestException('Invalid scheduled_at');
    }

    const interview = this.interviews.create({
      organizationId: actor.organization_id,
      applicationId: dto.applicationId,
      candidateId: dto.candidateId,
      jobId: dto.jobId,
      stage: dto.stage,
      scheduledAt,
      durationMinutes: dto.durationMinutes ?? 30,
      interviewerId: dto.interviewerId,
      interviewerName: dto.interviewerName,
      location: dto.location ?? null,
      meetingUrl: dto.meetingUrl ?? null,
      agenda: dto.agenda ?? null,
    });
    const saved = await this.interviews.save(interview);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'recruitment.interview.scheduled',
      resource_type: 'recruitment_interview',
      resource_id: saved.id,
      metadata: { stage: dto.stage, scheduled_at: scheduledAt },
    });
    await this.emit(actor.organization_id, 'recruitment.interview.scheduled', {
      id: saved.id,
      stage: dto.stage,
      scheduled_at: scheduledAt,
    });

    return saved;
  }

  async listInterviews(organizationId: string, query: any) {
    const qb = this.interviews.createQueryBuilder('i').where(
      'i.organization_id = :orgId',
      { orgId: organizationId },
    );

    if (query.applicationId) qb.andWhere('i.application_id = :applicationId', { applicationId: query.applicationId });
    if (query.candidateId) qb.andWhere('i.candidate_id = :candidateId', { candidateId: query.candidateId });
    if (query.stage) qb.andWhere('i.stage = :stage', { stage: query.stage });

    qb.orderBy('i.scheduled_at', 'ASC');

    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(200, Math.max(1, parseInt(query.limit ?? '50', 10)));
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async updateInterviewOutcome(actor: RecruitmentActor, id: string, dto: any) {
    const interview = await this.interviews.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!interview) throw new NotFoundException('Interview not found');

    if (dto.outcome !== undefined) interview.outcome = dto.outcome;
    if (dto.recommendation !== undefined) interview.recommendation = dto.recommendation;
    if (dto.feedback !== undefined) interview.feedback = dto.feedback;

    const saved = await this.interviews.save(interview);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'recruitment.interview.outcome_updated',
      resource_type: 'recruitment_interview',
      resource_id: interview.id,
      metadata: { outcome: dto.outcome },
    });
    await this.emit(actor.organization_id, 'recruitment.interview.outcome_updated', {
      id: interview.id,
      outcome: dto.outcome,
    });

    return saved;
  }

  /* ---------- Offers ---------- */

  async createOffer(actor: RecruitmentActor, dto: any) {
    const application = await this.applications.findOne({
      where: { id: dto.applicationId, organizationId: actor.organization_id },
    });
    if (!application) throw new NotFoundException('Application not found');

    const existingOffer = await this.offers.findOne({
      where: { applicationId: dto.applicationId },
    });
    if (existingOffer) {
      throw new BadRequestException('An offer already exists for this application');
    }

    const last = await this.offers.findOne({
      where: { organizationId: actor.organization_id },
      order: { createdAt: 'DESC' },
    });
    const seq = last ? parseInt(last.offerNumber.replace(/^OFF-/, ''), 10) + 1 : 1;
    const offerNumber = `OFF-${String(seq).padStart(6, '0')}`;

    const offer = this.offers.create({
      organizationId: actor.organization_id,
      offerNumber,
      applicationId: dto.applicationId,
      candidateId: application.candidateId,
      jobId: application.jobId,
      offeredCtc: Number(dto.offeredCtc),
      currencyCode: dto.currencyCode ?? 'INR',
      variablePay: dto.variablePay ? Number(dto.variablePay) : 0,
      signingBonus: dto.signingBonus ? Number(dto.signingBonus) : 0,
      startDate: new Date(dto.startDate),
      expiryDate: new Date(dto.expiryDate),
      terms: dto.terms ?? null,
      status: 'draft',
    });
    const saved = await this.offers.save(offer);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'recruitment.offer.created',
      resource_type: 'recruitment_offer',
      resource_id: saved.id,
      metadata: { offer_number: saved.offerNumber, offered_ctc: saved.offeredCtc },
    });
    await this.emit(actor.organization_id, 'recruitment.offer.created', {
      id: saved.id,
      offer_number: saved.offerNumber,
      application_id: dto.applicationId,
    });

    return saved;
  }

  async listOffers(organizationId: string, query: any = {}) {
    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(200, Math.max(1, parseInt(query.limit ?? '50', 10)));
    const where: any = { organizationId };
    if (query.status && query.status !== 'all') where.status = query.status;
    if (query.applicationId || query.application_id) {
      where.applicationId = query.applicationId || query.application_id;
    }
    const [items, total] = await this.offers.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total, page, limit };
  }

  async updateOfferStatus(actor: RecruitmentActor, id: string, dto: any) {
    const offer = await this.offers.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!offer) throw new NotFoundException('Offer not found');

    offer.status = dto.status;
    if (dto.responseNote !== undefined) offer.responseNote = dto.responseNote;
    if (dto.status === 'accepted' || dto.status === 'rejected' || dto.status === 'withdrawn' || dto.status === 'expired') {
      offer.respondedAt = new Date();
    }

    const saved = await this.offers.save(offer);

    // If accepted, increment job openings filled
    if (dto.status === 'accepted') {
      const job = await this.jobs.findOne({
        where: { id: offer.jobId, organizationId: actor.organization_id },
      });
      if (job) {
        job.openingsFilled = (job.openingsFilled ?? 0) + 1;
        if (job.openingsFilled >= job.openingsCount) {
          job.status = 'filled';
        }
        await this.jobs.save(job);
      }
    }

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'recruitment.offer.status_changed',
      resource_type: 'recruitment_offer',
      resource_id: offer.id,
      metadata: { status: dto.status },
    });
    await this.emit(actor.organization_id, 'recruitment.offer.status_changed', {
      id: offer.id,
      offer_number: offer.offerNumber,
      status: dto.status,
    });

    return saved;
  }

  /* ---------- Stats ---------- */

  async stats(organizationId: string, query: any) {
    const from = query.fromDate ? new Date(query.fromDate) : null;
    const to = query.toDate ? new Date(query.toDate) : null;

    const jobs = await this.jobs.find({ where: { organizationId } });
    const candidates = await this.candidates.find({ where: { organizationId } });
    const applications = await this.applications.find({ where: { organizationId } });
    const interviews = await this.interviews.find({ where: { organizationId } });
    const offers = await this.offers.find({ where: { organizationId } });

    const filterByDate = (items: any[]) => {
      if (!from && !to) return items;
      return items.filter((i) => {
        const d = new Date(i.createdAt);
        if (from && d < from) return false;
        if (to && d > to) return false;
        return true;
      });
    };

    const filteredApps = filterByDate(applications);
    const filteredOffers = filterByDate(offers);
    const filteredInterviews = filterByDate(interviews);

    const statusCounts: Record<string, number> = {};
    for (const a of applications) {
      statusCounts[a.status] = (statusCounts[a.status] ?? 0) + 1;
    }

    const offerStatusCounts: Record<string, number> = {};
    for (const o of offers) {
      offerStatusCounts[o.status] = (offerStatusCounts[o.status] ?? 0) + 1;
    }

    const acceptedOffers = offers.filter((o) => o.status === 'accepted');
    const totalOfferedCtc = acceptedOffers.reduce((sum, o) => sum + (o.offeredCtc ?? 0), 0);

    return {
      jobs: {
        total: jobs.length,
        open: jobs.filter((j) => j.status === 'open').length,
        closed: jobs.filter((j) => j.status === 'closed').length,
        filled: jobs.filter((j) => j.status === 'filled').length,
      },
      candidates: {
        total: candidates.length,
        byStatus: candidates.reduce(
          (acc, c) => ({ ...acc, [c.status]: (acc[c.status] ?? 0) + 1 }),
          {} as Record<string, number>,
        ),
      },
      applications: {
        total: filteredApps.length,
        byStatus: statusCounts,
      },
      interviews: {
        total: filteredInterviews.length,
      },
      offers: {
        total: filteredOffers.length,
        byStatus: offerStatusCounts,
        accepted: acceptedOffers.length,
        total_offered_ctc: totalOfferedCtc,
      },
      conversion: {
        application_to_interview: applications.length
          ? round2((filteredInterviews.length / applications.length) * 100)
          : 0,
        interview_to_offer: filteredInterviews.length
          ? round2((filteredOffers.length / filteredInterviews.length) * 100)
          : 0,
        offer_to_hire: filteredOffers.length
          ? round2((acceptedOffers.length / filteredOffers.length) * 100)
          : 0,
      },
    };
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
