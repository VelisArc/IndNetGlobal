import {
  BadRequestException,
  ConflictException,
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
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import {
  ProcurementSavingsInitiative,
  ProcurementSavingsRealization,
  ProcurementShouldCostStudy,
  SAVINGS_CATEGORIES,
  SAVINGS_STATUSES,
  SAVINGS_TYPES,
  SAVINGS_PRIORITIES,
  SAVINGS_RECURRENCES,
  REALIZATION_STATUSES,
  SHOULD_COST_STATUSES,
} from './entities';
import {
  computeSavingsPipeline,
  computeSavingsProgress,
  computeSavingsRate,
  computeShouldCost,
  computeVerificationRate,
  round,
  validateInitiative,
} from './procurement-savings-math.util';

@Injectable()
export class ProcurementSavingsService {
  private readonly logger = new Logger(ProcurementSavingsService.name);

  constructor(
    @InjectRepository(ProcurementSavingsInitiative)
    private readonly initiativeRepo: Repository<ProcurementSavingsInitiative>,
    @InjectRepository(ProcurementSavingsRealization)
    private readonly realizationRepo: Repository<ProcurementSavingsRealization>,
    @InjectRepository(ProcurementShouldCostStudy)
    private readonly shouldCostRepo: Repository<ProcurementShouldCostStudy>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actorName(actor: any): string {
    return (
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
      actor?.email ||
      'Workspace member'
    );
  }

  private async nextCode(orgId: string, prefix: string): Promise<string> {
    const count = await this.initiativeRepo.count({ where: { organization_id: orgId } });
    const seq = (count + 1).toString().padStart(4, '0');
    const year = new Date().getFullYear();
    return `${prefix}-${year}-${seq}`;
  }

  // ------------------------------------------------------------------
  // Initiatives
  // ------------------------------------------------------------------

  async listInitiatives(
    orgId: string,
    filters: {
      status?: string;
      category?: string;
      savings_type?: string;
      priority?: string;
      q?: string;
      owner_id?: string;
    } = {},
  ): Promise<ProcurementSavingsInitiative[]> {
    const qb = this.initiativeRepo
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId });
    if (filters.status && (SAVINGS_STATUSES as readonly string[]).includes(filters.status)) {
      qb.andWhere('i.status = :status', { status: filters.status });
    }
    if (filters.category && (SAVINGS_CATEGORIES as readonly string[]).includes(filters.category)) {
      qb.andWhere('i.category = :category', { category: filters.category });
    }
    if (filters.savings_type && (SAVINGS_TYPES as readonly string[]).includes(filters.savings_type)) {
      qb.andWhere('i.savings_type = :type', { type: filters.savings_type });
    }
    if (filters.priority && (SAVINGS_PRIORITIES as readonly string[]).includes(filters.priority)) {
      qb.andWhere('i.priority = :priority', { priority: filters.priority });
    }
    if (filters.owner_id) {
      qb.andWhere('i.owner_id = :ownerId', { ownerId: filters.owner_id });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(i.code) LIKE :term OR LOWER(i.title) LIKE :term OR LOWER(i.spend_category) LIKE :term OR LOWER(i.supplier_name) LIKE :term OR LOWER(i.department) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('i.created_at', 'DESC').take(500).getMany();
  }

  async getInitiative(orgId: string, id: string): Promise<ProcurementSavingsInitiative> {
    const initiative = await this.initiativeRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!initiative) throw new NotFoundException('Savings initiative not found');
    return initiative;
  }

  async createInitiative(actor: any, body: any): Promise<ProcurementSavingsInitiative> {
    const orgId = actor.organization_id;
    requireFields(body, ['title']);
    const title = requireString(body.title, 'title', { min: 3, max: 250 })!;
    const category = body.category
      ? requireEnum(body.category, 'category', SAVINGS_CATEGORIES)
      : 'cost_reduction';
    const savingsType = body.savings_type
      ? requireEnum(body.savings_type, 'savings_type', SAVINGS_TYPES)
      : 'hard';
    const priority = body.priority
      ? requireEnum(body.priority, 'priority', SAVINGS_PRIORITIES)
      : 'medium';
    const status = body.status
      ? requireEnum(body.status, 'status', SAVINGS_STATUSES)
      : 'identified';
    const recurrence = body.recurrence
      ? requireEnum(body.recurrence, 'recurrence', SAVINGS_RECURRENCES)
      : 'one_time';

    const errors = validateInitiative({
      title,
      category,
      savings_type: savingsType,
      priority,
      status,
      baseline_amount: body.baseline_amount,
      target_amount: body.target_amount,
    });
    if (errors.length) throw new BadRequestException(errors.join('; '));

    const baseline = requireNumber(body.baseline_amount, 'baseline_amount', { min: 0, max: 1e12 }) ?? 0;
    const target = requireNumber(body.target_amount, 'target_amount', { min: 0, max: 1e12 }) ?? 0;

    const code =
      requireString(body.code, 'code', { min: 3, max: 60 }) ||
      (await this.nextCode(orgId, 'SAV'));

    const duplicate = await this.initiativeRepo.findOne({
      where: { organization_id: orgId, code },
    });
    if (duplicate) throw new ConflictException(`A savings initiative with code ${code} already exists`);

    const startDate = optionalDate(body.start_date, 'start_date');
    const targetDate = optionalDate(body.target_date, 'target_date');
    if (startDate && targetDate && targetDate < startDate) {
      throw new BadRequestException('target_date must be on or after start_date');
    }

    const saved = await this.initiativeRepo.save(
      this.initiativeRepo.create({
        organization_id: orgId,
        code,
        title,
        description: String(body.description || '').trim(),
        category,
        status,
        savings_type: savingsType,
        priority,
        baseline_amount: round(baseline, 2),
        target_amount: round(target, 2),
        realized_amount: 0,
        verified_amount: 0,
        currency: String(body.currency || 'USD').trim().slice(0, 10) || 'USD',
        start_date: startDate ?? null,
        target_date: targetDate ?? null,
        realized_date: null,
        spend_category: String(body.spend_category || '').trim().slice(0, 120),
        supplier_name: String(body.supplier_name || '').trim().slice(0, 200),
        department: String(body.department || '').trim().slice(0, 120),
        annualized: Boolean(body.annualized),
        recurrence,
        owner_id: actor.id || null,
        owner_name: this.actorName(actor),
        notes: String(body.notes || '').trim(),
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'procurement_savings.initiative_create',
      resource_type: 'procurement_savings_initiative',
      resource_id: saved.id,
      metadata: { code: saved.code, category: saved.category, target_amount: saved.target_amount },
    });

    await this.webhooks?.dispatchEvent(orgId, 'procurement_savings.initiative_created', {
      initiative_id: saved.id,
      code: saved.code,
      title: saved.title,
      category: saved.category,
      target_amount: saved.target_amount,
    });

    return saved;
  }

  async updateInitiative(actor: any, id: string, body: any): Promise<ProcurementSavingsInitiative> {
    const orgId = actor.organization_id;
    const initiative = await this.getInitiative(orgId, id);

    if (body.version !== undefined && Number(body.version) !== initiative.version) {
      throw new ConflictException('Savings initiative was updated by another member; refresh and retry');
    }

    if (body.title !== undefined) {
      initiative.title = requireString(body.title, 'title', { min: 3, max: 250 })!;
    }
    if (body.description !== undefined) initiative.description = String(body.description).trim();
    if (body.category !== undefined) initiative.category = requireEnum(body.category, 'category', SAVINGS_CATEGORIES);
    if (body.status !== undefined) initiative.status = requireEnum(body.status, 'status', SAVINGS_STATUSES);
    if (body.savings_type !== undefined) initiative.savings_type = requireEnum(body.savings_type, 'savings_type', SAVINGS_TYPES);
    if (body.priority !== undefined) initiative.priority = requireEnum(body.priority, 'priority', SAVINGS_PRIORITIES);
    if (body.recurrence !== undefined) initiative.recurrence = requireEnum(body.recurrence, 'recurrence', SAVINGS_RECURRENCES);
    if (body.baseline_amount !== undefined) {
      initiative.baseline_amount = round(
        requireNumber(body.baseline_amount, 'baseline_amount', { min: 0, max: 1e12, required: true })!,
        2,
      );
    }
    if (body.target_amount !== undefined) {
      initiative.target_amount = round(
        requireNumber(body.target_amount, 'target_amount', { min: 0, max: 1e12, required: true })!,
        2,
      );
    }
    if (body.currency !== undefined) initiative.currency = String(body.currency).trim().slice(0, 10) || initiative.currency;
    if (body.start_date !== undefined) initiative.start_date = optionalDate(body.start_date, 'start_date') ?? null;
    if (body.target_date !== undefined) initiative.target_date = optionalDate(body.target_date, 'target_date') ?? null;
    if (body.realized_date !== undefined) initiative.realized_date = optionalDate(body.realized_date, 'realized_date') ?? null;
    if (body.spend_category !== undefined) initiative.spend_category = String(body.spend_category).trim().slice(0, 120);
    if (body.supplier_name !== undefined) initiative.supplier_name = String(body.supplier_name).trim().slice(0, 200);
    if (body.department !== undefined) initiative.department = String(body.department).trim().slice(0, 120);
    if (body.annualized !== undefined) initiative.annualized = Boolean(body.annualized);
    if (body.notes !== undefined) initiative.notes = String(body.notes).trim();
    if (body.owner_name !== undefined) initiative.owner_name = String(body.owner_name).trim().slice(0, 200);

    // Auto-set realized_date when transitioning to realized/verified
    if ((initiative.status === 'realized' || initiative.status === 'verified') && !initiative.realized_date) {
      initiative.realized_date = new Date();
    }

    initiative.version = (initiative.version || 1) + 1;
    const saved = await this.initiativeRepo.save(initiative);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'procurement_savings.initiative_update',
      resource_type: 'procurement_savings_initiative',
      resource_id: saved.id,
      metadata: { code: saved.code, status: saved.status },
    });

    return saved;
  }

  async deleteInitiative(actor: any, id: string): Promise<{ removed: boolean }> {
    const orgId = actor.organization_id;
    const initiative = await this.getInitiative(orgId, id);
    // Remove realizations first
    await this.realizationRepo.delete({ organization_id: orgId, initiative_id: id });
    await this.initiativeRepo.remove(initiative);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'procurement_savings.initiative_delete',
      resource_type: 'procurement_savings_initiative',
      resource_id: id,
      metadata: { code: initiative.code },
    });
    return { removed: true };
  }

  // ------------------------------------------------------------------
  // Realizations
  // ------------------------------------------------------------------

  async listRealizations(orgId: string, initiativeId?: string): Promise<ProcurementSavingsRealization[]> {
    const qb = this.realizationRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId });
    if (initiativeId) qb.andWhere('r.initiative_id = :initiativeId', { initiativeId });
    return qb.orderBy('r.realization_date', 'DESC').take(500).getMany();
  }

  async createRealization(actor: any, body: any): Promise<ProcurementSavingsRealization> {
    const orgId = actor.organization_id;
    requireFields(body, ['initiative_id', 'amount']);
    optionalUuid(body.initiative_id, 'initiative_id');
    const initiative = await this.getInitiative(orgId, body.initiative_id);

    const amount = requireNumber(body.amount, 'amount', { min: 0, max: 1e12, required: true })!;
    const realizationDate = optionalDate(body.realization_date, 'realization_date') ?? new Date();

    const saved = await this.realizationRepo.save(
      this.realizationRepo.create({
        organization_id: orgId,
        initiative_id: initiative.id,
        realization_date: realizationDate,
        amount: round(amount, 2),
        currency: String(body.currency || initiative.currency || 'USD').trim().slice(0, 10) || 'USD',
        description: String(body.description || '').trim(),
        evidence: String(body.evidence || '').trim(),
        status: 'pending',
        created_by: actor.id || null,
        created_by_name: this.actorName(actor),
      }),
    );

    // Update initiative realized_amount
    const realizations = await this.realizationRepo.find({
      where: { organization_id: orgId, initiative_id: initiative.id },
    });
    const totalRealized = realizations
      .filter((r) => r.status === 'verified' || r.status === 'pending')
      .reduce((sum, r) => sum + Number(r.amount), 0);
    initiative.realized_amount = round(totalRealized, 2);
    if (initiative.status === 'approved' || initiative.status === 'in_progress') {
      initiative.status = 'in_progress';
    }
    await this.initiativeRepo.save(initiative);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'procurement_savings.realization_create',
      resource_type: 'procurement_savings_realization',
      resource_id: saved.id,
      metadata: { initiative_id: initiative.id, amount: saved.amount },
    });

    return saved;
  }

  async verifyRealization(actor: any, id: string, body: any): Promise<ProcurementSavingsRealization> {
    const orgId = actor.organization_id;
    const realization = await this.realizationRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!realization) throw new NotFoundException('Savings realization not found');

    const status = body.status
      ? requireEnum(body.status, 'status', REALIZATION_STATUSES)
      : 'verified';
    if (status === 'rejected' && !String(body.verification_notes || '').trim()) {
      throw new BadRequestException('verification_notes is required when rejecting');
    }

    realization.status = status;
    realization.verified_by = actor.id || null;
    realization.verified_by_name = this.actorName(actor);
    realization.verified_at = new Date();
    realization.verification_notes = String(body.verification_notes || '').trim();

    const saved = await this.realizationRepo.save(realization);

    // Recompute initiative realized & verified amounts
    const initiative = await this.getInitiative(orgId, realization.initiative_id);
    const realizations = await this.realizationRepo.find({
      where: { organization_id: orgId, initiative_id: initiative.id },
    });
    initiative.realized_amount = round(
      realizations
        .filter((r) => r.status !== 'rejected')
        .reduce((sum, r) => sum + Number(r.amount), 0),
      2,
    );
    initiative.verified_amount = round(
      realizations
        .filter((r) => r.status === 'verified')
        .reduce((sum, r) => sum + Number(r.amount), 0),
      2,
    );
    if (initiative.verified_amount >= initiative.target_amount && initiative.target_amount > 0) {
      initiative.status = 'verified';
      if (!initiative.realized_date) initiative.realized_date = new Date();
    } else if (initiative.realized_amount > 0) {
      initiative.status = 'in_progress';
    }
    await this.initiativeRepo.save(initiative);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'procurement_savings.realization_verify',
      resource_type: 'procurement_savings_realization',
      resource_id: saved.id,
      metadata: { status: saved.status, amount: saved.amount },
    });

    return saved;
  }

  async deleteRealization(actor: any, id: string): Promise<{ removed: boolean }> {
    const orgId = actor.organization_id;
    const realization = await this.realizationRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!realization) throw new NotFoundException('Savings realization not found');
    const initiativeId = realization.initiative_id;
    await this.realizationRepo.remove(realization);

    const initiative = await this.getInitiative(orgId, initiativeId);
    const realizations = await this.realizationRepo.find({
      where: { organization_id: orgId, initiative_id: initiativeId },
    });
    initiative.realized_amount = round(
      realizations
        .filter((r) => r.status !== 'rejected')
        .reduce((sum, r) => sum + Number(r.amount), 0),
      2,
    );
    initiative.verified_amount = round(
      realizations
        .filter((r) => r.status === 'verified')
        .reduce((sum, r) => sum + Number(r.amount), 0),
      2,
    );
    await this.initiativeRepo.save(initiative);

    return { removed: true };
  }

  // ------------------------------------------------------------------
  // Should-cost studies
  // ------------------------------------------------------------------

  async listShouldCostStudies(
    orgId: string,
    filters: { status?: string; q?: string } = {},
  ): Promise<ProcurementShouldCostStudy[]> {
    const qb = this.shouldCostRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId });
    if (filters.status && (SHOULD_COST_STATUSES as readonly string[]).includes(filters.status)) {
      qb.andWhere('s.status = :status', { status: filters.status });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(s.study_code) LIKE :term OR LOWER(s.title) LIKE :term OR LOWER(s.product_name) LIKE :term OR LOWER(s.sku) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('s.created_at', 'DESC').take(200).getMany();
  }

  async getShouldCostStudy(orgId: string, id: string): Promise<ProcurementShouldCostStudy> {
    const study = await this.shouldCostRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!study) throw new NotFoundException('Should-cost study not found');
    return study;
  }

  async createShouldCostStudy(actor: any, body: any): Promise<ProcurementShouldCostStudy> {
    const orgId = actor.organization_id;
    requireFields(body, ['title', 'should_cost']);
    const title = requireString(body.title, 'title', { min: 3, max: 250 })!;
    const shouldCost = requireNumber(body.should_cost, 'should_cost', { min: 0, max: 1e12, required: true })!;
    const actualCost = requireNumber(body.actual_cost, 'actual_cost', { min: 0, max: 1e12 }) ?? 0;
    const targetCost = requireNumber(body.target_cost, 'target_cost', { min: 0, max: 1e12 }) ?? 0;

    const components = Array.isArray(body.components) ? body.components : [];
    const result = computeShouldCost({ shouldCost, actualCost, components });

    const code =
      requireString(body.study_code, 'study_code', { min: 3, max: 60 }) ||
      `SCS-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-5)}`;

    const duplicate = await this.shouldCostRepo.findOne({
      where: { organization_id: orgId, study_code: code },
    });
    if (duplicate) throw new ConflictException(`A should-cost study with code ${code} already exists`);

    const status = body.status
      ? requireEnum(body.status, 'status', SHOULD_COST_STATUSES)
      : 'draft';

    const saved = await this.shouldCostRepo.save(
      this.shouldCostRepo.create({
        organization_id: orgId,
        study_code: code,
        title,
        product_name: String(body.product_name || '').trim().slice(0, 200),
        sku: String(body.sku || '').trim().slice(0, 120),
        target_cost: round(targetCost, 4),
        should_cost: round(shouldCost, 4),
        actual_cost: round(actualCost, 4),
        variance: result.variance,
        variance_pct: result.variancePct,
        currency: String(body.currency || 'USD').trim().slice(0, 10) || 'USD',
        components: components.map((c: any) => ({
          name: String(c.name || '').trim().slice(0, 120),
          cost: round(Number(c.cost) || 0, 4),
          source: String(c.source || '').trim().slice(0, 120),
        })),
        status,
        owner_id: actor.id || null,
        owner_name: this.actorName(actor),
        notes: String(body.notes || '').trim(),
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'procurement_savings.should_cost_create',
      resource_type: 'procurement_should_cost_study',
      resource_id: saved.id,
      metadata: { study_code: saved.study_code, variance: saved.variance },
    });

    return saved;
  }

  async updateShouldCostStudy(actor: any, id: string, body: any): Promise<ProcurementShouldCostStudy> {
    const orgId = actor.organization_id;
    const study = await this.getShouldCostStudy(orgId, id);

    if (body.version !== undefined && Number(body.version) !== study.version) {
      throw new ConflictException('Should-cost study was updated by another member; refresh and retry');
    }

    if (body.title !== undefined) study.title = requireString(body.title, 'title', { min: 3, max: 250 })!;
    if (body.product_name !== undefined) study.product_name = String(body.product_name).trim().slice(0, 200);
    if (body.sku !== undefined) study.sku = String(body.sku).trim().slice(0, 120);
    if (body.status !== undefined) study.status = requireEnum(body.status, 'status', SHOULD_COST_STATUSES);
    if (body.target_cost !== undefined) study.target_cost = round(requireNumber(body.target_cost, 'target_cost', { min: 0, max: 1e12, required: true })!, 4);
    if (body.should_cost !== undefined) study.should_cost = round(requireNumber(body.should_cost, 'should_cost', { min: 0, max: 1e12, required: true })!, 4);
    if (body.actual_cost !== undefined) study.actual_cost = round(requireNumber(body.actual_cost, 'actual_cost', { min: 0, max: 1e12, required: true })!, 4);
    if (body.currency !== undefined) study.currency = String(body.currency).trim().slice(0, 10) || study.currency;
    if (body.components !== undefined) {
      study.components = (Array.isArray(body.components) ? body.components : []).map((c: any) => ({
        name: String(c.name || '').trim().slice(0, 120),
        cost: round(Number(c.cost) || 0, 4),
        source: String(c.source || '').trim().slice(0, 120),
      }));
    }
    if (body.notes !== undefined) study.notes = String(body.notes).trim();

    const result = computeShouldCost({
      shouldCost: study.should_cost,
      actualCost: study.actual_cost,
      components: study.components,
    });
    study.variance = result.variance;
    study.variance_pct = result.variancePct;

    study.version = (study.version || 1) + 1;
    const saved = await this.shouldCostRepo.save(study);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'procurement_savings.should_cost_update',
      resource_type: 'procurement_should_cost_study',
      resource_id: saved.id,
      metadata: { study_code: saved.study_code, variance: saved.variance },
    });

    return saved;
  }

  async deleteShouldCostStudy(actor: any, id: string): Promise<{ removed: boolean }> {
    const orgId = actor.organization_id;
    const study = await this.getShouldCostStudy(orgId, id);
    await this.shouldCostRepo.remove(study);
    return { removed: true };
  }

  // ------------------------------------------------------------------
  // Dashboard / summary
  // ------------------------------------------------------------------

  async getSummary(orgId: string) {
    const [initiatives, realizations, studies] = await Promise.all([
      this.initiativeRepo.find({ where: { organization_id: orgId } }),
      this.realizationRepo.find({ where: { organization_id: orgId } }),
      this.shouldCostRepo.find({ where: { organization_id: orgId } }),
    ]);

    const pipeline = computeSavingsPipeline(
      initiatives.map((i) => ({
        status: i.status,
        category: i.category,
        savings_type: i.savings_type,
        target_amount: Number(i.target_amount),
        realized_amount: Number(i.realized_amount),
        verified_amount: Number(i.verified_amount),
        baseline_amount: Number(i.baseline_amount),
      })),
    );

    const totalBaseline = pipeline.baseline;
    const totalTarget = pipeline.target;
    const totalRealized = pipeline.realized;
    const totalVerified = pipeline.verified;

    const progress = computeSavingsProgress({
      baseline: totalBaseline,
      target: totalTarget,
      realized: totalRealized,
      verified: totalVerified,
    });

    const byStatus: Record<string, number> = {};
    for (const s of SAVINGS_STATUSES) byStatus[s] = initiatives.filter((i) => i.status === s).length;

    const byCategory: Record<string, number> = {};
    for (const c of SAVINGS_CATEGORIES) byCategory[c] = initiatives.filter((i) => i.category === c).length;

    const byType: Record<string, number> = {};
    for (const t of SAVINGS_TYPES) byType[t] = initiatives.filter((i) => i.savings_type === t).length;

    const byPriority: Record<string, number> = {};
    for (const p of SAVINGS_PRIORITIES) byPriority[p] = initiatives.filter((i) => i.priority === p).length;

    const realizedRate = computeSavingsRate(totalRealized, totalBaseline);
    const verifiedRate = computeVerificationRate(totalRealized, totalVerified);

    const pendingRealizations = realizations.filter((r) => r.status === 'pending').length;
    const verifiedRealizations = realizations.filter((r) => r.status === 'verified').length;
    const rejectedRealizations = realizations.filter((r) => r.status === 'rejected').length;

    const favorableStudies = studies.filter((s) => {
      const r = computeShouldCost({ shouldCost: Number(s.should_cost), actualCost: Number(s.actual_cost) });
      return r.verdict === 'favorable';
    }).length;

    return {
      initiatives: {
        total: initiatives.length,
        by_status: byStatus,
        by_category: byCategory,
        by_type: byType,
        by_priority: byPriority,
      },
      savings: {
        baseline: round(totalBaseline, 2),
        target: round(totalTarget, 2),
        realized: round(totalRealized, 2),
        verified: round(totalVerified, 2),
        remaining_to_target: progress.remainingToTarget,
        progress_pct: progress.progressPct,
        verified_pct: progress.verifiedPct,
        savings_rate_pct: realizedRate,
        verification_rate_pct: verifiedRate,
        on_track: progress.onTrack,
        over_achieved: progress.overAchieved,
        shortfall: progress.shortfall,
      },
      pipeline,
      realizations: {
        total: realizations.length,
        pending: pendingRealizations,
        verified: verifiedRealizations,
        rejected: rejectedRealizations,
      },
      should_cost: {
        studies: studies.length,
        favorable: favorableStudies,
        draft: studies.filter((s) => s.status === 'draft').length,
        approved: studies.filter((s) => s.status === 'approved').length,
      },
      weighted_score: 0,
    };
  }

  async getInitiativeProgress(orgId: string, id: string) {
    const initiative = await this.getInitiative(orgId, id);
    const realizations = await this.listRealizations(orgId, id);
    const progress = computeSavingsProgress({
      baseline: Number(initiative.baseline_amount),
      target: Number(initiative.target_amount),
      realized: Number(initiative.realized_amount),
      verified: Number(initiative.verified_amount),
    });
    return {
      initiative,
      realizations,
      progress,
      savings_rate_pct: computeSavingsRate(Number(initiative.realized_amount), Number(initiative.baseline_amount)),
      verification_rate_pct: computeVerificationRate(Number(initiative.realized_amount), Number(initiative.verified_amount)),
    };
  }
}
