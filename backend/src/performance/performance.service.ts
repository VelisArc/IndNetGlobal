import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  PerformanceFeedback,
  PerformanceKeyResult,
  PerformanceObjective,
  PerformanceReview,
  PerformanceReviewCycle,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';

export interface PerformanceActor {
  id: string;
  organization_id: string;
}

/** Performance management & OKR engine: objectives, key results, review cycles, reviews, 360 feedback. */
@Injectable()
export class PerformanceService {
  private readonly logger = new Logger(PerformanceService.name);

  constructor(
    @InjectRepository(PerformanceObjective)
    private readonly objectives: Repository<PerformanceObjective>,
    @InjectRepository(PerformanceKeyResult)
    private readonly keyResults: Repository<PerformanceKeyResult>,
    @InjectRepository(PerformanceReviewCycle)
    private readonly reviewCycles: Repository<PerformanceReviewCycle>,
    @InjectRepository(PerformanceReview)
    private readonly reviews: Repository<PerformanceReview>,
    @InjectRepository(PerformanceFeedback)
    private readonly feedback: Repository<PerformanceFeedback>,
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

  /* ---------- Objectives ---------- */

  async listObjectives(organizationId: string, query: any) {
    const qb = this.objectives.createQueryBuilder('o').where(
      'o.organization_id = :orgId',
      { orgId: organizationId },
    );

    if (query.status) qb.andWhere('o.status = :status', { status: query.status });
    if (query.type) qb.andWhere('o.objective_type = :type', { type: query.type });
    if (query.ownerId) qb.andWhere('o.owner_id = :ownerId', { ownerId: query.ownerId });
    if (query.cycleId) qb.andWhere('o.cycle_id = :cycleId', { cycleId: query.cycleId });
    if (query.search) {
      qb.andWhere('o.title ILIKE :search', { search: `%${query.search}%` });
    }

    qb.orderBy('o.created_at', 'DESC');

    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(200, Math.max(1, parseInt(query.limit ?? '50', 10)));
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async createObjective(actor: PerformanceActor, dto: any) {
    const last = await this.objectives.findOne({
      where: { organizationId: actor.organization_id },
      order: { createdAt: 'DESC' },
    });
    const seq = last ? parseInt(last.objectiveKey.replace(/^OBJ-/, ''), 10) + 1 : 1;
    const objectiveKey = `OBJ-${String(seq).padStart(6, '0')}`;

    const objective = this.objectives.create({
      organizationId: actor.organization_id,
      objectiveKey,
      title: dto.title,
      description: dto.description ?? null,
      objectiveType: dto.objectiveType,
      status: 'draft',
      ownerId: actor.id,
      ownerName: actor.id,
      parentId: dto.parentId ?? null,
      cycleId: dto.cycleId ?? null,
      targetValue: dto.targetValue ? Number(dto.targetValue) : 0,
      currentValue: 0,
      weight: dto.weight ?? 100,
      startDate: new Date(dto.startDate),
      endDate: new Date(dto.endDate),
      dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      tags: dto.tags ?? [],
    });
    const saved = await this.objectives.save(objective);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'performance.objective.created',
      resource_type: 'performance_objective',
      resource_id: saved.id,
      metadata: { objective_key: saved.objectiveKey, title: saved.title },
    });
    await this.emit(actor.organization_id, 'performance.objective.created', {
      id: saved.id,
      objective_key: saved.objectiveKey,
      title: saved.title,
    });

    return saved;
  }

  async updateObjective(actor: PerformanceActor, id: string, dto: any) {
    const objective = await this.objectives.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!objective) throw new NotFoundException('Objective not found');

    if (dto.title !== undefined) objective.title = dto.title;
    if (dto.status !== undefined) objective.status = dto.status;
    if (dto.currentValue !== undefined) objective.currentValue = Number(dto.currentValue);
    if (dto.dueDate !== undefined) objective.dueDate = dto.dueDate ? new Date(dto.dueDate) : null;

    const saved = await this.objectives.save(objective);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'performance.objective.updated',
      resource_type: 'performance_objective',
      resource_id: objective.id,
      metadata: dto,
    });
    await this.emit(actor.organization_id, 'performance.objective.updated', {
      id: objective.id,
      changes: dto,
    });

    return saved;
  }

  /* ---------- Key Results ---------- */

  async listKeyResults(organizationId: string, objectiveId: string) {
    return this.keyResults.find({
      where: { organizationId, objectiveId },
      order: { createdAt: 'ASC' },
    });
  }

  async createKeyResult(actor: PerformanceActor, dto: any) {
    const objective = await this.objectives.findOne({
      where: { id: dto.objectiveId, organizationId: actor.organization_id },
    });
    if (!objective) throw new NotFoundException('Objective not found');

    const keyResult = this.keyResults.create({
      organizationId: actor.organization_id,
      objectiveId: dto.objectiveId,
      title: dto.title,
      description: dto.description ?? null,
      status: 'not_started',
      targetValue: Number(dto.targetValue),
      currentValue: 0,
      unit: 'number',
      weight: dto.weight ?? 100,
      isBinary: dto.isBinary ?? false,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
    });
    const saved = await this.keyResults.save(keyResult);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'performance.key_result.created',
      resource_type: 'performance_key_result',
      resource_id: saved.id,
      metadata: { objective_id: dto.objectiveId, title: saved.title },
    });
    await this.emit(actor.organization_id, 'performance.key_result.created', {
      id: saved.id,
      objective_id: dto.objectiveId,
      title: saved.title,
    });

    return saved;
  }

  async updateKeyResult(actor: PerformanceActor, id: string, dto: any) {
    const kr = await this.keyResults.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!kr) throw new NotFoundException('Key result not found');

    if (dto.title !== undefined) kr.title = dto.title;
    if (dto.currentValue !== undefined) kr.currentValue = Number(dto.currentValue);
    if (dto.status !== undefined) kr.status = dto.status;
    if (dto.dueDate !== undefined) kr.dueDate = dto.dueDate ? new Date(dto.dueDate) : null;

    const saved = await this.keyResults.save(kr);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'performance.key_result.updated',
      resource_type: 'performance_key_result',
      resource_id: kr.id,
      metadata: dto,
    });
    await this.emit(actor.organization_id, 'performance.key_result.updated', {
      id: kr.id,
      changes: dto,
    });

    return saved;
  }

  /* ---------- Review Cycles ---------- */

  async listReviewCycles(organizationId: string) {
    return this.reviewCycles.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async createReviewCycle(actor: PerformanceActor, dto: any) {
    const last = await this.reviewCycles.findOne({
      where: { organizationId: actor.organization_id },
      order: { createdAt: 'DESC' },
    });
    const seq = last ? parseInt(last.cycleKey.replace(/^CYCLE-/, ''), 10) + 1 : 1;
    const cycleKey = `CYCLE-${String(seq).padStart(6, '0')}`;

    // If this is default, unset others
    if (dto.isDefault) {
      await this.reviewCycles.update(
        { organizationId: actor.organization_id },
        { isDefault: false },
      );
    }

    const cycle = this.reviewCycles.create({
      organizationId: actor.organization_id,
      cycleKey,
      name: dto.name,
      description: dto.description ?? null,
      status: 'draft',
      startDate: new Date(dto.startDate),
      endDate: new Date(dto.endDate),
      selfAssessmentDue: dto.selfAssessmentDue ? new Date(dto.selfAssessmentDue) : null,
      managerReviewDue: dto.managerReviewDue ? new Date(dto.managerReviewDue) : null,
      hrReviewDue: dto.hrReviewDue ? new Date(dto.hrReviewDue) : null,
      isDefault: dto.isDefault ?? false,
    });
    const saved = await this.reviewCycles.save(cycle);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'performance.review_cycle.created',
      resource_type: 'performance_review_cycle',
      resource_id: saved.id,
      metadata: { cycle_key: saved.cycleKey, name: saved.name },
    });
    await this.emit(actor.organization_id, 'performance.review_cycle.created', {
      id: saved.id,
      cycle_key: saved.cycleKey,
      name: saved.name,
    });

    return saved;
  }

  async updateReviewCycle(actor: PerformanceActor, id: string, dto: any) {
    const cycle = await this.reviewCycles.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!cycle) throw new NotFoundException('Review cycle not found');

    if (dto.isDefault) {
      await this.reviewCycles.update(
        { organizationId: actor.organization_id },
        { isDefault: false },
      );
    }

    if (dto.name !== undefined) cycle.name = dto.name;
    if (dto.status !== undefined) cycle.status = dto.status;
    if (dto.selfAssessmentDue !== undefined)
      cycle.selfAssessmentDue = dto.selfAssessmentDue ? new Date(dto.selfAssessmentDue) : null;
    if (dto.managerReviewDue !== undefined)
      cycle.managerReviewDue = dto.managerReviewDue ? new Date(dto.managerReviewDue) : null;
    if (dto.hrReviewDue !== undefined)
      cycle.hrReviewDue = dto.hrReviewDue ? new Date(dto.hrReviewDue) : null;
    if (dto.isDefault !== undefined) cycle.isDefault = dto.isDefault;

    const saved = await this.reviewCycles.save(cycle);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'performance.review_cycle.updated',
      resource_type: 'performance_review_cycle',
      resource_id: cycle.id,
      metadata: dto,
    });
    await this.emit(actor.organization_id, 'performance.review_cycle.updated', {
      id: cycle.id,
      changes: dto,
    });

    return saved;
  }

  /* ---------- Reviews ---------- */

  async listReviews(organizationId: string, query: any) {
    const qb = this.reviews.createQueryBuilder('r').where(
      'r.organization_id = :orgId',
      { orgId: organizationId },
    );

    if (query.reviewCycleId) qb.andWhere('r.review_cycle_id = :cycleId', { cycleId: query.reviewCycleId });
    if (query.revieweeId) qb.andWhere('r.reviewee_id = :revieweeId', { revieweeId: query.revieweeId });
    if (query.status) qb.andWhere('r.status = :status', { status: query.status });

    qb.orderBy('r.created_at', 'DESC');

    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(200, Math.max(1, parseInt(query.limit ?? '50', 10)));
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async createReview(actor: PerformanceActor, dto: any) {
    const cycle = await this.reviewCycles.findOne({
      where: { id: dto.reviewCycleId, organizationId: actor.organization_id },
    });
    if (!cycle) throw new NotFoundException('Review cycle not found');

    const existing = await this.reviews.findOne({
      where: {
        organizationId: actor.organization_id,
        reviewCycleId: dto.reviewCycleId,
        revieweeId: dto.revieweeId,
      },
    });
    if (existing) throw new BadRequestException('Review already exists for this reviewee in this cycle');

    const review = this.reviews.create({
      organizationId: actor.organization_id,
      reviewCycleId: dto.reviewCycleId,
      revieweeId: dto.revieweeId,
      revieweeName: dto.revieweeName,
      reviewerId: dto.reviewerId ?? null,
      reviewerName: dto.reviewerName ?? null,
      status: 'self_assessment',
    });
    const saved = await this.reviews.save(review);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'performance.review.created',
      resource_type: 'performance_review',
      resource_id: saved.id,
      metadata: { review_cycle_id: dto.reviewCycleId, reviewee_id: dto.revieweeId },
    });
    await this.emit(actor.organization_id, 'performance.review.created', {
      id: saved.id,
      review_cycle_id: dto.reviewCycleId,
      reviewee_id: dto.revieweeId,
    });

    return saved;
  }

  async updateReview(actor: PerformanceActor, id: string, dto: any) {
    const review = await this.reviews.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!review) throw new NotFoundException('Review not found');

    if (dto.selfRating !== undefined) review.selfRating = dto.selfRating;
    if (dto.selfComments !== undefined) review.selfComments = dto.selfComments;
    if (dto.managerRating !== undefined) review.managerRating = dto.managerRating;
    if (dto.managerComments !== undefined) review.managerComments = dto.managerComments;
    if (dto.finalRating !== undefined) review.finalRating = dto.finalRating;
    if (dto.hrComments !== undefined) review.hrComments = dto.hrComments;
    if (dto.status !== undefined) {
      review.status = dto.status;
      if (dto.status === 'finalized') review.finalizedAt = new Date();
      if (dto.status === 'manager_review' || dto.status === 'hr_review' || dto.status === 'finalized')
        review.submittedAt = new Date();
    }

    const saved = await this.reviews.save(review);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'performance.review.updated',
      resource_type: 'performance_review',
      resource_id: review.id,
      metadata: dto,
    });
    await this.emit(actor.organization_id, 'performance.review.updated', {
      id: review.id,
      status: dto.status,
    });

    return saved;
  }

  /* ---------- Feedback ---------- */

  async createFeedback(actor: PerformanceActor, dto: any) {
    const review = await this.reviews.findOne({
      where: { id: dto.reviewId, organizationId: actor.organization_id },
    });
    if (!review) throw new NotFoundException('Review not found');

    const fb = this.feedback.create({
      organizationId: actor.organization_id,
      reviewId: dto.reviewId,
      fromId: dto.fromId,
      fromName: dto.fromName,
      feedbackType: dto.feedbackType,
      visibility: dto.visibility ?? 'attributed',
      rating: dto.rating ?? null,
      comments: dto.comments,
    });
    const saved = await this.feedback.save(fb);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'performance.feedback.created',
      resource_type: 'performance_feedback',
      resource_id: saved.id,
      metadata: { review_id: dto.reviewId, feedback_type: dto.feedbackType },
    });
    await this.emit(actor.organization_id, 'performance.feedback.created', {
      id: saved.id,
      review_id: dto.reviewId,
      feedback_type: dto.feedbackType,
    });

    return saved;
  }

  async listFeedback(organizationId: string, reviewId: string) {
    return this.feedback.find({
      where: { organizationId, reviewId },
      order: { createdAt: 'ASC' },
    });
  }

  /* ---------- Stats ---------- */

  async stats(organizationId: string, query: any) {
    const objectives = await this.objectives.find({ where: { organizationId } });
    const keyResults = await this.keyResults.find({ where: { organizationId } });
    const cycles = await this.reviewCycles.find({ where: { organizationId } });
    const reviews = await this.reviews.find({ where: { organizationId } });

    const objByStatus = objectives.reduce(
      (acc, o) => ({ ...acc, [o.status]: (acc[o.status] ?? 0) + 1 }),
      {} as Record<string, number>,
    );
    const krByStatus = keyResults.reduce(
      (acc, k) => ({ ...acc, [k.status]: (acc[k.status] ?? 0) + 1 }),
      {} as Record<string, number>,
    );
    const reviewByStatus = reviews.reduce(
      (acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }),
      {} as Record<string, number>,
    );

    // Average objective progress
    let totalProgress = 0;
    let progressCount = 0;
    for (const obj of objectives) {
      const krs = keyResults.filter((k) => k.objectiveId === obj.id);
      if (krs.length) {
        const avg = krs.reduce((sum, k) => {
          const pct = k.targetValue ? Math.min(100, (k.currentValue / k.targetValue) * 100) : 0;
          return sum + pct;
        }, 0) / krs.length;
        totalProgress += avg;
        progressCount++;
      }
    }
    const avgObjectiveProgress = progressCount ? round2(totalProgress / progressCount) : 0;

    return {
      objectives: {
        total: objectives.length,
        byStatus: objByStatus,
        active: objectives.filter((o) => o.status === 'active').length,
        completed: objectives.filter((o) => o.status === 'completed').length,
        average_progress: avgObjectiveProgress,
      },
      key_results: {
        total: keyResults.length,
        byStatus: krByStatus,
        achieved: keyResults.filter((k) => k.status === 'achieved').length,
        at_risk: keyResults.filter((k) => k.status === 'at_risk').length,
      },
      review_cycles: {
        total: cycles.length,
        open: cycles.filter((c) => c.status === 'open').length,
        closed: cycles.filter((c) => c.status === 'closed').length,
      },
      reviews: {
        total: reviews.length,
        byStatus: reviewByStatus,
        finalized: reviews.filter((r) => r.status === 'finalized').length,
      },
    };
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
