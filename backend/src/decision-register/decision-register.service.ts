import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import {
  DECISION_CATEGORY,
  DECISION_IMPACT,
  DECISION_REVIEW_OUTCOME,
  DECISION_STATUS,
  DecisionOption,
  DecisionRecord,
  DecisionReview,
} from './entities';

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Statuses a decision may move into. */
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  proposed: ['under_review', 'approved', 'rejected', 'archived'],
  under_review: ['approved', 'rejected', 'proposed', 'archived'],
  approved: ['superseded', 'archived'],
  rejected: ['archived'],
  superseded: ['archived'],
  archived: [],
};

@Injectable()
export class DecisionRegisterService {
  private readonly logger = new Logger(DecisionRegisterService.name);

  constructor(
    @InjectRepository(DecisionRecord)
    private readonly decisionRepo: Repository<DecisionRecord>,
    @InjectRepository(DecisionOption)
    private readonly optionRepo: Repository<DecisionOption>,
    @InjectRepository(DecisionReview)
    private readonly reviewRepo: Repository<DecisionReview>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------------------- records

  async listDecisions(
    orgId: string,
    filters: {
      status?: string;
      category?: string;
      impact?: string;
      owner_user_id?: string;
      needs_review?: boolean;
      page: number;
      limit: number;
    },
  ) {
    const qb = this.decisionRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('d.status = :status', { status: filters.status });
    if (filters.category) qb.andWhere('d.category = :category', { category: filters.category });
    if (filters.impact) qb.andWhere('d.impact = :impact', { impact: filters.impact });
    if (filters.owner_user_id) {
      qb.andWhere('d.owner_user_id = :owner', { owner: filters.owner_user_id });
    }
    if (filters.needs_review) {
      qb.andWhere('d.review_due_date < :now', { now: new Date() });
      qb.andWhere('d.status = :approved', { approved: 'approved' });
    }
    const [decisions, total] = await qb
      .orderBy('d.decision_date', 'DESC', 'NULLS LAST')
      .addOrderBy('d.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return { decisions, total, page: filters.page, limit: filters.limit };
  }

  async getDecision(orgId: string, id: string) {
    const decision = await this.decisionRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!decision) throw new NotFoundException(`Decision ${id} not found`);
    const [options, reviews] = await Promise.all([
      this.optionRepo.find({
        where: { organization_id: orgId, decision_id: id },
        order: { score: 'DESC' },
      }),
      this.reviewRepo.find({
        where: { organization_id: orgId, decision_id: id },
        order: { created_at: 'ASC' },
      }),
    ]);
    return {
      ...decision,
      options,
      review_records: reviews,
      ranked_options: this.rankOptions(options),
      review_tally: this.tally(reviews),
    };
  }

  async createDecision(actor: any, body: any) {
    requireFields(body, ['title']);
    const orgId = actor.organization_id;
    const title = requireString(body.title, 'title', { required: true, min: 3, max: 240 });
    const reference = requireString(body.reference, 'reference', { max: 40 });
    if (reference) {
      const clash = await this.decisionRepo.findOne({
        where: { organization_id: orgId, reference },
      });
      if (clash) {
        throw new BadRequestException(`Reference ${reference} is already in use`);
      }
    }
    const saved = await this.decisionRepo.save(
      this.decisionRepo.create({
        organization_id: orgId,
        reference: reference || null,
        title,
        question: requireString(body.question, 'question', { max: 2000 }) || null,
        context: requireString(body.context, 'context', { max: 8000 }) || null,
        decision: requireString(body.decision, 'decision', { max: 8000 }) || null,
        rationale: requireString(body.rationale, 'rationale', { max: 8000 }) || null,
        consequences: requireString(body.consequences, 'consequences', { max: 8000 }) || null,
        status: 'proposed',
        category: requireEnum(body.category || 'operational', 'category', DECISION_CATEGORY),
        impact: requireEnum(body.impact || 'medium', 'impact', DECISION_IMPACT),
        owner_user_id: requireString(body.owner_user_id, 'owner_user_id', { max: 120 }) || null,
        decision_date: body.decision_date ? optionalDate(body.decision_date, 'decision_date') : null,
        review_due_date: body.review_due_date ? optionalDate(body.review_due_date, 'review_due_date') : null,
        outcome: null,
        outcome_score: 0,
        superseded_by: null,
        stakeholders: Array.isArray(body.stakeholders)
          ? body.stakeholders.filter((s: unknown) => typeof s === 'string')
          : [],
        linked_records: [],
        metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : {},
        tags: Array.isArray(body.tags)
          ? body.tags.filter((t: unknown) => typeof t === 'string').slice(0, 30)
          : [],
        created_by: actor?.id || null,
      }),
    );
    await this.audit(actor, orgId, 'decision.create', saved.id, { title: saved.title });
    return saved;
  }

  async updateDecision(orgId: string, id: string, actor: any, body: any) {
    const decision = await this.assertDecision(orgId, id);
    if (body.title !== undefined) {
      decision.title = requireString(body.title, 'title', { required: true, min: 3, max: 240 });
    }
    if (body.question !== undefined) {
      decision.question = requireString(body.question, 'question', { max: 2000 }) || null;
    }
    if (body.context !== undefined) {
      decision.context = requireString(body.context, 'context', { max: 8000 }) || null;
    }
    if (body.decision !== undefined) {
      decision.decision = requireString(body.decision, 'decision', { max: 8000 }) || null;
    }
    if (body.rationale !== undefined) {
      decision.rationale = requireString(body.rationale, 'rationale', { max: 8000 }) || null;
    }
    if (body.consequences !== undefined) {
      decision.consequences = requireString(body.consequences, 'consequences', { max: 8000 }) || null;
    }
    if (body.category !== undefined) {
      decision.category = requireEnum(body.category, 'category', DECISION_CATEGORY);
    }
    if (body.impact !== undefined) {
      decision.impact = requireEnum(body.impact, 'impact', DECISION_IMPACT);
    }
    if (body.owner_user_id !== undefined) {
      decision.owner_user_id = requireString(body.owner_user_id, 'owner_user_id', { max: 120 }) || null;
    }
    if (body.review_due_date !== undefined) {
      decision.review_due_date = optionalDate(body.review_due_date, 'review_due_date') || null;
    }
    if (body.stakeholders !== undefined) {
      decision.stakeholders = Array.isArray(body.stakeholders)
        ? body.stakeholders.filter((s: unknown) => typeof s === 'string')
        : [];
    }
    if (body.metadata !== undefined) {
      decision.metadata = body.metadata && typeof body.metadata === 'object' ? body.metadata : {};
    }
    if (body.tags !== undefined) {
      decision.tags = Array.isArray(body.tags)
        ? body.tags.filter((t: unknown) => typeof t === 'string').slice(0, 30)
        : [];
    }
    const saved = await this.decisionRepo.save(decision);
    await this.audit(actor, orgId, 'decision.update', id, {});
    return saved;
  }

  async changeStatus(orgId: string, id: string, actor: any, body: any) {
    const decision = await this.assertDecision(orgId, id);
    requireFields(body, ['status']);
    const next = requireEnum(body.status, 'status', DECISION_STATUS);
    const allowed = ALLOWED_TRANSITIONS[decision.status] || [];
    if (!allowed.includes(next)) {
      throw new BadRequestException(
        `Cannot move from ${decision.status} to ${next}. Allowed: ${allowed.join(', ')}`,
      );
    }
    if (next === 'approved' && decision.status === 'proposed') {
      throw new BadRequestException(
        'A decision must move through under_review before it can be approved',
      );
    }
    // A decision cannot be approved without at least one recorded review.
    if (next === 'approved') {
      const reviews = await this.reviewRepo.find({
        where: { organization_id: orgId, decision_id: id },
      });
      if (!reviews.length) {
        throw new BadRequestException('Cannot approve a decision with no reviews recorded');
      }
    }
    const previous = decision.status;
    decision.status = next;
    if (next === 'approved' && !decision.decision_date) {
      decision.decision_date = new Date();
    }
    const saved = await this.decisionRepo.save(decision);
    await this.audit(actor, orgId, 'decision.status_change', id, { from: previous, to: next });
    await this.dispatch(orgId, 'decision.status_changed', {
      decision_id: id,
      from: previous,
      to: next,
    });
    return saved;
  }

  async supersede(orgId: string, id: string, actor: any, body: any) {
    const original = await this.assertDecision(orgId, id);
    if (original.status === 'superseded') {
      throw new BadRequestException('This decision has already been superseded');
    }
    requireFields(body, ['title']);
    const successor = await this.decisionRepo.save(
      this.decisionRepo.create({
        ...original,
        id: undefined,
        status: 'proposed',
        decision_date: null,
        outcome: null,
        outcome_score: 0,
        created_by: actor?.id || null,
        title: requireString(body.title, 'title', { required: true, min: 3, max: 240 }),
        decision: requireString(body.decision, 'decision', { max: 8000 }) || null,
        rationale: requireString(body.rationale, 'rationale', { max: 4000 }) || null,
      }),
    );
    original.status = 'superseded';
    original.superseded_by = successor.id;
    await this.decisionRepo.save(original);
    await this.audit(actor, orgId, 'decision.superseded', id, { successor_id: successor.id });
    await this.dispatch(orgId, 'decision.superseded', {
      decision_id: id,
      successor_id: successor.id,
    });
    return { successor, superseded: original };
  }

  async archiveDecision(orgId: string, id: string, actor: any) {
    const decision = await this.assertDecision(orgId, id);
    decision.status = 'archived';
    const saved = await this.decisionRepo.save(decision);
    await this.audit(actor, orgId, 'decision.archive', id, {});
    return saved;
  }

  // --------------------------------------------------------------------- options

  async addOption(orgId: string, id: string, actor: any, body: any) {
    await this.assertDecision(orgId, id);
    requireFields(body, ['title']);
    const benefit = requireNumber(body.benefit_score, 'benefit_score') ?? 0;
    const cost = requireNumber(body.cost_score, 'cost_score') ?? 0;
    const risk = requireNumber(body.risk_score, 'risk_score') ?? 0;
    const option = await this.optionRepo.save(
      this.optionRepo.create({
        organization_id: orgId,
        decision_id: id,
        title: requireString(body.title, 'title', { required: true, min: 3, max: 240 }),
        description: requireString(body.description, 'description', { max: 4000 }) || null,
        pros: requireString(body.pros, 'pros', { max: 4000 }) || null,
        cons: requireString(body.cons, 'cons', { max: 4000 }) || null,
        benefit_score: benefit,
        cost_score: cost,
        risk_score: risk,
        score: 0,
        selected: false,
        metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : {},
      }),
    );
    await this.recomputeScores(orgId, id);
    const saved = await this.optionRepo.findOne({ where: { id: option.id } });
    await this.audit(actor, orgId, 'decision.option_add', id, { option_id: option.id });
    return saved;
  }

  async updateOption(
    orgId: string,
    id: string,
    optionId: string,
    actor: any,
    body: any,
  ) {
    await this.assertDecision(orgId, id);
    const option = await this.assertOption(orgId, id, optionId);
    if (body.title !== undefined) {
      option.title = requireString(body.title, 'title', { required: true, min: 3, max: 240 });
    }
    if (body.description !== undefined) {
      option.description = requireString(body.description, 'description', { max: 4000 }) || null;
    }
    if (body.pros !== undefined) {
      option.pros = requireString(body.pros, 'pros', { max: 4000 }) || null;
    }
    if (body.cons !== undefined) {
      option.cons = requireString(body.cons, 'cons', { max: 4000 }) || null;
    }
    if (body.benefit_score !== undefined) {
      option.benefit_score = requireNumber(body.benefit_score, 'benefit_score') ?? 0;
    }
    if (body.cost_score !== undefined) {
      option.cost_score = requireNumber(body.cost_score, 'cost_score') ?? 0;
    }
    if (body.risk_score !== undefined) {
      option.risk_score = requireNumber(body.risk_score, 'risk_score') ?? 0;
    }
    await this.optionRepo.save(option);
    await this.recomputeScores(orgId, id);
    const saved = await this.optionRepo.findOne({ where: { id: optionId } });
    await this.audit(actor, orgId, 'decision.option_update', id, { option_id: optionId });
    return saved;
  }

  async selectOption(orgId: string, id: string, optionId: string, actor: any) {
    const decision = await this.assertDecision(orgId, id);
    const option = await this.assertOption(orgId, id, optionId);
    await this.optionRepo.update(
      { organization_id: orgId, decision_id: id },
      { selected: false },
    );
    option.selected = true;
    await this.optionRepo.save(option);
    decision.decision = option.title;
    await this.decisionRepo.save(decision);
    await this.audit(actor, orgId, 'decision.option_select', id, { option_id: optionId });
    return this.getDecision(orgId, id);
  }

  /**
   * Recompute the weighted composite score for every option of a decision:
   * score = benefit - cost - risk, scaled so the best option equals 100 and the
   * worst 0. Deterministic, so two reviewers agreeing on the inputs agree on the
   * ranking.
   */
  private async recomputeScores(orgId: string, decisionId: string) {
    const options = await this.optionRepo.find({
      where: { organization_id: orgId, decision_id: decisionId },
    });
    if (!options.length) return;
    const values = options.map(
      (option) =>
        (option.benefit_score || 0) - (option.cost_score || 0) - (option.risk_score || 0),
    );
    const max = Math.max(...values);
    const min = Math.min(...values);
    const range = max - min;
    for (let i = 0; i < options.length; i += 1) {
      options[i].score = range > 0
        ? round2(((values[i] - min) / range) * 100)
        : max !== 0
          ? 100
          : 0;
      await this.optionRepo.save(options[i]);
    }
  }

  // --------------------------------------------------------------------- reviews

  async addReview(orgId: string, id: string, actor: any, body: any) {
    await this.assertDecision(orgId, id);
    requireFields(body, ['outcome']);
    const outcome = requireEnum(body.outcome, 'outcome', DECISION_REVIEW_OUTCOME);
    const submitted = body.submitted_by || actor?.id;
    const duplicate = await this.reviewRepo.findOne({
      where: { organization_id: orgId, decision_id: id, reviewer_user_id: submitted },
    });
    if (duplicate) {
      throw new BadRequestException('This reviewer has already reviewed this decision');
    }
    const review = await this.reviewRepo.save(
      this.reviewRepo.create({
        organization_id: orgId,
        decision_id: id,
        option_id: requireString(body.option_id, 'option_id', { max: 120 }) || null,
        reviewer_user_id: requireString(submitted, 'submitted_by', { max: 120 }) || null,
        outcome,
        comments: requireString(body.comments, 'comments', { max: 4000 }) || null,
      }),
    );
    await this.audit(actor, orgId, 'decision.review_add', id, {
      review_id: review.id,
      outcome,
    });
    return review;
  }

  // ------------------------------------------------------------------ analytics

  async listReviews(orgId: string, id: string) {
    await this.assertDecision(orgId, id);
    return this.reviewRepo.find({
      where: { organization_id: orgId, decision_id: id },
      order: { created_at: 'DESC' },
    });
  }

  async getSummary(orgId: string) {
    const decisions = await this.decisionRepo.find({ where: { organization_id: orgId } });
    const byStatus: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    const byImpact: Record<string, number> = {};
    let needsReview = 0;
    let superseded = 0;
    let reviewed = 0;
    const now = new Date();

    for (const decision of decisions) {
      byStatus[decision.status] = (byStatus[decision.status] || 0) + 1;
      byCategory[decision.category] = (byCategory[decision.category] || 0) + 1;
      byImpact[decision.impact] = (byImpact[decision.impact] || 0) + 1;
      if (decision.status === 'superseded') superseded += 1;
      if (decision.review_due_date && decision.review_due_date < now && decision.status === 'approved') {
        needsReview += 1;
      }
      if (decision.outcome_score !== 0 || decision.outcome) reviewed += 1;
    }
    const closed = decisions.length - (byStatus.proposed || 0) - (byStatus.under_review || 0);
    const degenerative = decisions.length
      ? round2((superseded / decisions.length) * 100)
      : 0;
    return {
      total: decisions.length,
      by_status: byStatus,
      by_category: byCategory,
      by_impact: byImpact,
      needs_review: needsReview,
      reviewed_outcomes: reviewed,
      decision_rate: decisions.length ? round2((closed / decisions.length) * 100) : 0,
      overturn_rate: degenerative,
    };
  }

  async listDueForReview(orgId: string) {
    return this.decisionRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId })
      .andWhere('d.status = :approved', { approved: 'approved' })
      .andWhere('d.review_due_date IS NOT NULL')
      .andWhere('d.review_due_date <= :now', { now: new Date() })
      .orderBy('d.review_due_date', 'ASC')
      .take(200)
      .getMany();
  }

  async recordOutcome(
    orgId: string,
    id: string,
    actor: any,
    body: { outcome?: string; outcome_score?: number },
  ) {
    const decision = await this.assertDecision(orgId, id);
    if (decision.status !== 'approved') {
      throw new BadRequestException('Only approved decisions can record an outcome');
    }
    decision.outcome = requireString(body.outcome || '', 'outcome', { max: 4000 }) || null;
    const score = requireNumber(body.outcome_score, 'outcome_score', {
      min: -1,
      max: 1,
    });
    decision.outcome_score = score === undefined ? 0 : score;
    const saved = await this.decisionRepo.save(decision);
    await this.audit(actor, orgId, 'decision.outcome_record', id, {
      outcome_score: decision.outcome_score,
    });
    return saved;
  }

  async linkDecisions(orgId: string, id: string, actor: any, body: any) {
    const decision = await this.assertDecision(orgId, id);
    requireFields(body, ['decision_id']);
    const targetId = String(body.decision_id);
    if (targetId === id) {
      throw new BadRequestException('A decision cannot link to itself');
    }
    await this.assertDecision(orgId, targetId);
    if (!decision.linked_records.includes(targetId)) {
      decision.linked_records = [...decision.linked_records, targetId];
    }
    const saved = await this.decisionRepo.save(decision);
    await this.audit(actor, orgId, 'decision.link', id, { target: targetId });
    return saved;
  }

  // -------------------------------------------------------------------- helpers

  private rankOptions(options: DecisionOption[]) {
    return [...options].sort((a, b) => (b.score || 0) - (a.score || 0));
  }

  private tally(reviews: DecisionReview[]) {
    const result: Record<string, number> = {};
    for (const review of reviews) {
      result[review.outcome] = (result[review.outcome] || 0) + 1;
    }
    return result;
  }

  private async assertDecision(orgId: string, id: string): Promise<DecisionRecord> {
    const decision = await this.decisionRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!decision) throw new NotFoundException(`Decision ${id} not found`);
    return decision;
  }

  private async assertOption(
    orgId: string,
    decisionId: string,
    optionId: string,
  ): Promise<DecisionOption> {
    const option = await this.optionRepo.findOne({
      where: { id: optionId, organization_id: orgId, decision_id: decisionId },
    });
    if (!option) throw new NotFoundException(`Option ${optionId} not found`);
    return option;
  }

  private async audit(actor: any, orgId: string, action: string, resourceId: string, metadata: Record<string, unknown>) {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id || null,
      action,
      resource_type: 'decision_record',
      resource_id: resourceId,
      metadata,
    });
  }

  private async dispatch(orgId: string, event: string, data: Record<string, unknown>) {
    try {
      await this.webhooks?.dispatchEvent(orgId, event, data);
    } catch (error) {
      this.logger.warn(`Webhook ${event} failed: ${error}`);
    }
  }
}