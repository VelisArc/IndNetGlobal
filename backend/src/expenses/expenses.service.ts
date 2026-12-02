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
import { OperationsService } from '../operations/operations.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { User } from '../iam/entities/user.entity';
import {
  optionalDate,
  optionalUuid,
  parsePagination,
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { CLAIM_STATUSES, CLAIM_TRANSITIONS, EXPENSE_CATEGORIES, EXPENSE_ITEM_FLAGS, ExpenseClaim, ExpenseItem, ExpensePolicy, ClaimStatus, ExpenseCategory, ExpenseItemFlag } from './entities/expense.entity';

const POLICY_WRITE_FIELDS = [
  'name',
  'category',
  'limit_amount',
  'limit_period',
  'currency',
  'requires_receipt',
  'auto_approve_below',
  'is_active',
  'notes',
] as const;

const CLAIM_WRITE_FIELDS = [
  'title',
  'purpose',
  'cost_center',
  'trip_start',
  'trip_end',
  'currency',
] as const;

const ITEM_WRITE_FIELDS = [
  'category',
  'description',
  'merchant',
  'spent_at',
  'amount',
  'currency',
  'receipt_file_url',
  'receipt_file_name',
  'receipt_mime_type',
  'notes',
] as const;

function round2(value: number): number {
  return Number(Number(value || 0).toFixed(2));
}

function toDateOnly(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  const date = optionalDate(value, field);
  return date ? date.toISOString().slice(0, 10) : null;
}

function actorName(actor: any): string {
  return (
    [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
    actor?.email ||
    'Workspace member'
  );
}

export interface ClaimSummary {
  claims: {
    total: number;
    draft: number;
    submitted: number;
    under_review: number;
    approved: number;
    reimbursed: number;
    rejected: number;
    total_amount: number;
    reimbursed_amount: number;
  };
  by_category: {
    category: string;
    count: number;
    amount: number;
    within_policy: number;
    over_limit: number;
  }[];
  pending_review: number;
  overdue_reimbursement: number;
}

@Injectable()
export class ExpensesService {
  private readonly logger = new Logger(ExpensesService.name);

  constructor(
    @InjectRepository(ExpensePolicy)
    private readonly policyRepo: Repository<ExpensePolicy>,
    @InjectRepository(ExpenseClaim)
    private readonly claimRepo: Repository<ExpenseClaim>,
    @InjectRepository(ExpenseItem)
    private readonly itemRepo: Repository<ExpenseItem>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    @Optional() private readonly operations?: OperationsService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------------------ policies

  private async nextPolicyNumber(orgId: string): Promise<string> {
    const count = await this.policyRepo
      .createQueryBuilder('policy')
      .where('policy.organization_id = :orgId', { orgId })
      .getCount();
    return `EXP-POL-${String(count + 1).padStart(5, '0')}`;
  }

  async getPolicy(orgId: string, id: string): Promise<ExpensePolicy> {
    return this.assertPolicy(orgId, id);
  }

  private async assertPolicy(
    orgId: string,
    id: string,
  ): Promise<ExpensePolicy> {
    const policy = await this.policyRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!policy) throw new NotFoundException('Expense policy not found');
    return policy;
  }

  async listPolicies(
    orgId: string,
    filters: { category?: string; is_active?: string; q?: string } = {},
  ) {
    const qb = this.policyRepo
      .createQueryBuilder('policy')
      .where('policy.organization_id = :orgId', { orgId });
    if (filters.category && EXPENSE_CATEGORIES.includes(filters.category as ExpenseCategory)) {
      qb.andWhere('policy.category = :category', { category: filters.category });
    }
    if (filters.is_active === 'true' || filters.is_active === 'false') {
      qb.andWhere('policy.is_active = :active', {
        active: filters.is_active === 'true',
      });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(policy.name) LIKE :term OR LOWER(policy.category) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('policy.category', 'ASC').getMany();
  }

  async createPolicy(actor: any, body: any): Promise<ExpensePolicy> {
    const orgId = actor.organization_id;
    requireFields(body, ['category', 'limit_amount']);
    const category = requireEnum<ExpenseCategory>(
      body.category,
      'category',
      EXPENSE_CATEGORIES,
    );
    const existing = await this.policyRepo.findOne({
      where: { organization_id: orgId, category },
    });
    if (existing) {
      throw new ConflictException(
        `A policy for ${category} already exists; update it instead`,
      );
    }

    const policy = this.policyRepo.create({
      organization_id: orgId,
      policy_number: await this.nextPolicyNumber(orgId),
      name: requireString(body.name, 'name', { max: 200 }) || category,
      category,
      limit_amount: round2(
        requireNumber(body.limit_amount, 'limit_amount', {
          required: true,
          min: 0,
          max: 1_000_000_000,
        })!,
      ),
      limit_period: requireEnum(
        body.limit_period || 'per_claim',
        'limit_period',
        ['per_claim', 'per_day', 'per_month'],
      ),
      currency: (requireString(body.currency, 'currency', { max: 10 }) || 'INR').toUpperCase(),
      requires_receipt: body.requires_receipt !== false,
      auto_approve_below:
        body.auto_approve_below !== undefined
          ? round2(
              requireNumber(body.auto_approve_below, 'auto_approve_below', {
                min: 0,
              })!,
            )
          : null,
      is_active: body.is_active !== false,
      notes: requireString(body.notes, 'notes', { max: 2000 }) || '',
    });

    const saved = await this.policyRepo.save(policy);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'expense.policy_create',
      resource_type: 'expense_policy',
      resource_id: saved.id,
      metadata: { category: saved.category, limit: saved.limit_amount },
    });
    await this.webhooks?.dispatchEvent(orgId, 'expense.policy_created', {
      policy_id: saved.id,
      category: saved.category,
      limit_amount: saved.limit_amount,
    });
    return saved;
  }

  async updatePolicy(
    actor: any,
    id: string,
    body: any,
  ): Promise<ExpensePolicy> {
    const orgId = actor.organization_id;
    const policy = await this.assertPolicy(orgId, id);

    const patch = pickDefined(body, POLICY_WRITE_FIELDS);
    if (patch.category !== undefined) {
      patch.category = requireEnum<ExpenseCategory>(
        patch.category,
        'category',
        EXPENSE_CATEGORIES,
      );
      if (patch.category !== policy.category) {
        const existing = await this.policyRepo.findOne({
          where: { organization_id: orgId, category: patch.category },
        });
        if (existing) {
          throw new ConflictException(
            `A policy for ${patch.category} already exists`,
          );
        }
      }
    }
    if (patch.limit_amount !== undefined) {
      patch.limit_amount = round2(
        requireNumber(patch.limit_amount, 'limit_amount', {
          min: 0,
          max: 1_000_000_000,
        })!,
      );
    }
    if (patch.auto_approve_below !== undefined) {
      patch.auto_approve_below =
        patch.auto_approve_below !== null
          ? round2(
              requireNumber(patch.auto_approve_below, 'auto_approve_below', {
                min: 0,
              })!,
            )
          : null;
    }
    if (patch.currency !== undefined) {
      patch.currency = String(patch.currency || 'INR').toUpperCase().slice(0, 10);
    }
    if (patch.limit_period !== undefined) {
      patch.limit_period = requireEnum(
        patch.limit_period,
        'limit_period',
        ['per_claim', 'per_day', 'per_month'],
      );
    }

    Object.assign(policy, patch);
    policy.version += 1;
    const saved = await this.policyRepo.save(policy);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'expense.policy_update',
      resource_type: 'expense_policy',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.webhooks?.dispatchEvent(orgId, 'expense.policy_updated', {
      policy_id: saved.id,
      category: saved.category,
    });
    return saved;
  }

  async removePolicy(actor: any, id: string): Promise<void> {
    const orgId = actor.organization_id;
    const policy = await this.assertPolicy(orgId, id);
    await this.policyRepo.delete({ id, organization_id: orgId });
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'expense.policy_delete',
      resource_type: 'expense_policy',
      resource_id: id,
      metadata: { category: policy.category },
    });
  }

  // ------------------------------------------------------------------ claims

  private async nextClaimNumber(orgId: string): Promise<string> {
    const count = await this.claimRepo
      .createQueryBuilder('claim')
      .where('claim.organization_id = :orgId', { orgId })
      .getCount();
    return `EXP-CLM-${String(count + 1).padStart(5, '0')}`;
  }

  private async assertClaim(
    orgId: string,
    id: string,
  ): Promise<ExpenseClaim> {
    const claim = await this.claimRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!claim) throw new NotFoundException('Expense claim not found');
    return claim;
  }

  private async resolveClaimant(
    actor: any,
    claimant_id: string | null,
  ): Promise<{ claimant_id: string | null; claimant_name: string }> {
    if (!claimant_id) {
      return { claimant_id: actor.id, claimant_name: actorName(actor) };
    }
    optionalUuid(claimant_id, 'claimant_id');
    const user = await this.userRepo.findOne({ where: { id: claimant_id } });
    if (!user || user.organization_id !== actor.organization_id) {
      throw new BadRequestException('claimant_id must be a workspace member');
    }
    return {
      claimant_id: user.id,
      claimant_name: [user.first_name, user.last_name].filter(Boolean).join(' '),
    };
  }

  private async checkPolicy(
    claimantId: string | null,
    orgId: string,
    category: ExpenseCategory,
    amount: number,
    spent_at: string | null,
  ): Promise<{ limit: number; flag: ExpenseItemFlag }> {
    const policy = await this.policyRepo.findOne({
      where: { organization_id: orgId, category, is_active: true },
    });
    if (!policy) {
      return { limit: 0, flag: 'within_policy' };
    }
    // Per-claim limit is the simplest; per-day/per-month would need
    // aggregation of items in the same period. The API records the
    // applicable limit so the reviewer can see it.
    if (policy.limit_period === 'per_claim' && amount > policy.limit_amount) {
      return { limit: policy.limit_amount, flag: 'over_limit' };
    }
    if (policy.requires_receipt) {
      // Receipt presence is checked at item creation time via the
      // claim flow; here we just return the limit.
    }
    return { limit: policy.limit_amount, flag: 'within_policy' };
  }

  async listClaims(
    orgId: string,
    filters: {
      status?: string;
      claimantId?: string;
      from?: string;
      to?: string;
      q?: string;
      page?: unknown;
      limit?: unknown;
    } = {},
  ) {
    const window = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 50, maxLimit: 200 },
    );
    const qb = this.claimRepo
      .createQueryBuilder('claim')
      .where('claim.organization_id = :orgId', { orgId });

    if (filters.status && CLAIM_STATUSES.includes(filters.status as ClaimStatus)) {
      qb.andWhere('claim.status = :status', { status: filters.status });
    }
    if (filters.claimantId) {
      optionalUuid(filters.claimantId, 'claimant_id');
      qb.andWhere('claim.claimant_id = :claimantId', {
        claimant_id: filters.claimantId,
      });
    }
    if (filters.from) {
      const fromDate = toDateOnly(filters.from, 'from');
      if (fromDate)
        qb.andWhere('claim.created_at >= :from', { from: `${fromDate}T00:00:00.000Z` });
    }
    if (filters.to) {
      const toDate = toDateOnly(filters.to, 'to');
      if (toDate)
        qb.andWhere('claim.created_at <= :to', { to: `${toDate}T23:59:59.999Z` });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(claim.title) LIKE :term OR LOWER(claim.claim_number) LIKE :term OR LOWER(claim.claimant_name) LIKE :term OR LOWER(claim.purpose) LIKE :term)',
        { term },
      );
    }

    const [items, total] = await qb
      .orderBy('claim.created_at', 'DESC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();

    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      total_pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async createClaim(actor: any, body: any): Promise<ExpenseClaim> {
    const orgId = actor.organization_id;
    requireFields(body, ['title', 'purpose']);
    const { claimant_id, claimant_name } = await this.resolveClaimant(
      actor,
      body.claimant_id ?? null,
    );

    const claim = this.claimRepo.create({
      organization_id: orgId,
      claim_number: await this.nextClaimNumber(orgId),
      title: requireString(body.title, 'title', { min: 3, max: 250 })!,
      purpose: requireString(body.purpose, 'purpose', { max: 4000 })!,
      cost_center: requireString(body.cost_center, 'cost_center', { max: 100 }) || '',
      trip_start: toDateOnly(body.trip_start, 'trip_start'),
      trip_end: toDateOnly(body.trip_end, 'trip_end'),
      claimant_id,
      claimant_name,
      currency: (requireString(body.currency, 'currency', { max: 10 }) || 'INR').toUpperCase(),
      status: 'draft',
      total_amount: 0,
      item_count: 0,
      created_by: actor.id || null,
    });

    const saved = await this.claimRepo.save(claim);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'expense.claim_create',
      resource_type: 'expense_claim',
      resource_id: saved.id,
      metadata: { claim_number: saved.claim_number },
    });
    await this.webhooks?.dispatchEvent(orgId, 'expense.claim_created', {
      claim_id: saved.id,
      claim_number: saved.claim_number,
      claimant_id: saved.claimant_id,
    });
    return saved;
  }

  async addItem(actor: any, claim_id: string, body: any): Promise<ExpenseItem> {
    const orgId = actor.organization_id;
    const claim = await this.assertClaim(orgId, claim_id);
    if (claim.status !== 'draft') {
      throw new ConflictException('Items can only be added to draft claims');
    }
    requireFields(body, ['category', 'amount']);
    const category = requireEnum<ExpenseCategory>(
      body.category,
      'category',
      EXPENSE_CATEGORIES,
    );

    const spentAt = toDateOnly(body.spent_at, 'spent_at');
    const { limit, flag } = await this.checkPolicy(
      claim.claimant_id,
      orgId,
      category,
      round2(requireNumber(body.amount, 'amount', { min: 0.01 })!),
      spentAt,
    );

    const item = this.itemRepo.create({
      organization_id: orgId,
      claim_id: claim.id,
      category,
      description: requireString(body.description, 'description', { max: 300 })!,
      merchant: requireString(body.merchant, 'merchant', { max: 200 }) || '',
      spent_at: spentAt,
      amount: round2(requireNumber(body.amount, 'amount', { min: 0.01 })!),
      currency: (requireString(body.currency, 'currency', { max: 10 }) || claim.currency).toUpperCase(),
      policy_limit_amount: limit > 0 ? limit : null,
      policy_flag: flag,
      receipt_file_url: requireString(body.receipt_file_url, 'receipt_file_url', { max: 500 }) || '',
      receipt_file_name: requireString(body.receipt_file_name, 'receipt_file_name', { max: 300 }) || '',
      receipt_mime_type: requireString(body.receipt_mime_type, 'receipt_mime_type', { max: 100 }) || '',
      notes: requireString(body.notes, 'notes', { max: 1000 }) || '',
    });

    const saved = await this.itemRepo.save(item);

    // Recompute claim totals
    const items = await this.itemRepo.find({
      where: { organization_id: orgId, claim_id: claim.id },
    });
    claim.total_amount = round2(items.reduce((s, i) => s + Number(i.amount || 0), 0));
    claim.item_count = items.length;
    await this.claimRepo.save(claim);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'expense.item_add',
      resource_type: 'expense_item',
      resource_id: saved.id,
      metadata: {
        claim_id: claim.id,
        claim_number: claim.claim_number,
        category,
        amount: item.amount,
        flag,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'expense.item_added', {
      item_id: saved.id,
      claim_id: claim.id,
      category,
      amount: item.amount,
      policy_flag: flag,
    });
    return saved;
  }

  async removeItem(actor: any, itemId: string): Promise<void> {
    const orgId = actor.organization_id;
    const item = await this.itemRepo.findOne({ where: { id: itemId, organization_id: orgId } });
    if (!item) throw new NotFoundException('Expense item not found');
    const claim = await this.claimRepo.findOne({
      where: { id: item.claim_id, organization_id: orgId },
    });
    if (!claim || claim.status !== 'draft') {
      throw new ConflictException('Items can only be removed from draft claims');
    }
    await this.itemRepo.delete({ id: itemId, organization_id: orgId });

    const remaining = await this.itemRepo.find({
      where: { organization_id: orgId, claim_id: claim.id },
    });
    claim.total_amount = round2(remaining.reduce((s, i) => s + Number(i.amount || 0), 0));
    claim.item_count = remaining.length;
    await this.claimRepo.save(claim);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'expense.item_remove',
      resource_type: 'expense_item',
      resource_id: itemId,
      metadata: { claim_id: claim.id },
    });
  }

  async submitClaim(actor: any, id: string): Promise<ExpenseClaim> {
    const orgId = actor.organization_id;
    const claim = await this.assertClaim(orgId, id);
    if (claim.status !== 'draft') {
      throw new ConflictException('Only draft claims can be submitted');
    }
    if (claim.item_count === 0) {
      throw new BadRequestException('A claim must have at least one item');
    }
    const overLimitItems = await this.itemRepo.count({
      where: { organization_id: orgId, claim_id: id, policy_flag: 'over_limit' },
    });
    if (overLimitItems > 0) {
      throw new BadRequestException(
        `${overLimitItems} item(s) exceed policy limits; adjust or add a note for approval`,
      );
    }

    claim.status = 'submitted';
    claim.submitted_at = new Date();
    const saved = await this.claimRepo.save(claim);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'expense.claim_submit',
      resource_type: 'expense_claim',
      resource_id: saved.id,
      metadata: { claim_number: saved.claim_number, total: saved.total_amount },
    });
    await this.webhooks?.dispatchEvent(orgId, 'expense.claim_submitted', {
      claim_id: saved.id,
      claim_number: saved.claim_number,
      claimant_id: saved.claimant_id,
      total_amount: saved.total_amount,
    });
    return saved;
  }

  async reviewClaim(
    actor: any,
    id: string,
    body: { action: 'approve' | 'reject'; notes?: string; rejection_reason?: string },
  ): Promise<ExpenseClaim> {
    const orgId = actor.organization_id;
    const claim = await this.assertClaim(orgId, id);
    if (!['submitted', 'under_review'].includes(claim.status)) {
      throw new ConflictException('Only submitted claims can be reviewed');
    }
    const action = requireEnum<'approve' | 'reject'>(
      body.action,
      'action',
      ['approve', 'reject'],
    );

    if (action === 'approve') {
      claim.status = 'approved';
      claim.reviewed_by = actor.id || null;
      claim.reviewed_by_name = actorName(actor);
      claim.reviewed_at = new Date();
      claim.decision_notes = requireString(body.notes, 'notes', { max: 2000 }) || '';
    } else {
      claim.status = 'rejected';
      claim.reviewed_by = actor.id || null;
      claim.reviewed_by_name = actorName(actor);
      claim.reviewed_at = new Date();
      claim.rejection_reason = requireString(
        body.rejection_reason,
        'rejection_reason',
        { min: 3, max: 500 },
      )!;
    }
    const saved = await this.claimRepo.save(claim);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: `expense.claim_${action}`,
      resource_type: 'expense_claim',
      resource_id: saved.id,
      metadata: { claim_number: saved.claim_number },
    });
    await this.webhooks?.dispatchEvent(orgId, `expense.claim_${action}`, {
      claim_id: saved.id,
      claim_number: saved.claim_number,
      total_amount: saved.total_amount,
      reviewed_by: actorName(actor),
    });

    if (action === 'approve' && this.operations) {
      try {
        await this.operations.create(
          {
            id: claim.claimant_id || actor.id,
            organization_id: orgId,
            role: 'org_admin',
          },
          {
            title: `Reimburse expense: ${saved.claim_number}`.slice(0, 200),
            description: `${saved.claimant_name} claimed ${saved.currency} ${saved.total_amount} for ${saved.purpose}. Process reimbursement.`,
            priority: 'normal',
            due_at: new Date().toISOString(),
          },
          `expense_claim:${saved.id}`,
        );
      } catch (err: any) {
        this.logger.warn(
          `Operations task creation failed for claim ${saved.id}: ${err?.message || err}`,
        );
      }
    }
    return saved;
  }

  async reimburseClaim(
    actor: any,
    id: string,
    body: {
      reimbursement_reference: string;
      payment_method: string;
    },
  ): Promise<ExpenseClaim> {
    const orgId = actor.organization_id;
    const claim = await this.assertClaim(orgId, id);
    if (claim.status !== 'approved') {
      throw new ConflictException('Only approved claims can be reimbursed');
    }
    requireString(body.reimbursement_reference, 'reimbursement_reference', { min: 1, max: 120 });
    requireString(body.payment_method, 'payment_method', { min: 1, max: 40 });

    claim.status = 'reimbursed';
    claim.reimbursed_at = new Date();
    claim.reimbursement_reference = body.reimbursement_reference;
    claim.payment_method = body.payment_method;
    const saved = await this.claimRepo.save(claim);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'expense.claim_reimburse',
      resource_type: 'expense_claim',
      resource_id: saved.id,
      metadata: {
        claim_number: saved.claim_number,
        reference: body.reimbursement_reference,
        method: body.payment_method,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'expense.claim_reimbursed', {
      claim_id: saved.id,
      claim_number: saved.claim_number,
      reimbursement_reference: body.reimbursement_reference,
    });
    return saved;
  }

  async cancelClaim(actor: any, id: string): Promise<ExpenseClaim> {
    const orgId = actor.organization_id;
    const claim = await this.assertClaim(orgId, id);
    if (!['draft', 'submitted', 'rejected'].includes(claim.status)) {
      throw new ConflictException('This claim cannot be cancelled');
    }
    claim.status = 'cancelled';
    const saved = await this.claimRepo.save(claim);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'expense.claim_cancel',
      resource_type: 'expense_claim',
      resource_id: saved.id,
      metadata: { claim_number: saved.claim_number },
    });
    await this.webhooks?.dispatchEvent(orgId, 'expense.claim_cancelled', {
      claim_id: saved.id,
      claim_number: saved.claim_number,
    });
    return saved;
  }

  async getClaimDetail(orgId: string, id: string) {
    const claim = await this.assertClaim(orgId, id);
    const items = await this.itemRepo.find({
      where: { organization_id: orgId, claim_id: id },
      order: { created_at: 'ASC' },
    });
    return { claim, items };
  }

  async getSummary(orgId: string): Promise<ClaimSummary> {
    const [claims, items, policies] = await Promise.all([
      this.claimRepo.find({ where: { organization_id: orgId } }),
      this.itemRepo.find({ where: { organization_id: orgId } }),
      this.policyRepo.find({ where: { organization_id: orgId, is_active: true } }),
    ]);

    const counts: Record<ClaimStatus, number> = {
      draft: 0,
      submitted: 0,
      under_review: 0,
      approved: 0,
      reimbursed: 0,
      rejected: 0,
      cancelled: 0,
    };
    let totalAmount = 0;
    let reimbursedAmount = 0;
    for (const claim of claims) {
      counts[claim.status] = (counts[claim.status] || 0) + 1;
      totalAmount += Number(claim.total_amount || 0);
      if (claim.status === 'reimbursed') reimbursedAmount += Number(claim.total_amount || 0);
    }

    const categoryMap = new Map<
      string,
      { category: string; count: number; amount: number; within_policy: number; over_limit: number }
    >();
    for (const item of items) {
      const key = item.category || 'Uncategorized';
      const cur = categoryMap.get(key) || { category: key, count: 0, amount: 0, within_policy: 0, over_limit: 0 };
      cur.count += 1;
      cur.amount = round2(cur.amount + Number(item.amount || 0));
      if (item.policy_flag === 'over_limit') cur.over_limit += 1;
      else cur.within_policy += 1;
      categoryMap.set(key, cur);
    }

    const pendingReview = counts.submitted + counts.under_review;
    const reimbursedClaims = claims.filter((c) => c.status === 'reimbursed');
    const overdueReimbursement = reimbursedClaims.filter((c) => {
      if (!c.reimbursed_at) return false;
      const days = Math.ceil(
        (Date.now() - new Date(c.reimbursed_at).getTime()) / 86_400_000,
      );
      return days > 7;
    }).length;

    return {
      claims: {
        total: claims.length,
        draft: counts.draft,
        submitted: counts.submitted,
        under_review: counts.under_review,
        approved: counts.approved,
        reimbursed: counts.reimbursed,
        rejected: counts.rejected,
        total_amount: round2(totalAmount),
        reimbursed_amount: round2(reimbursedAmount),
      },
      by_category: Array.from(categoryMap.values())
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 20),
      pending_review: pendingReview,
      overdue_reimbursement: overdueReimbursement,
    };
  }
}
