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
import { AuditService } from '../audit/audit.service';
import {
  optionalUuid,
  parseBoundedInt,
  pickDefined,
  requireEnum,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  CREDIT_ACCOUNT_STATUSES,
  CREDIT_HOLD_STATES,
  CREDIT_RISK_RATINGS,
  CREDIT_TXN_TYPES,
  CreditAccount,
  CreditAccountStatus,
  CreditHold,
  CreditHoldStatus,
  CreditPolicy,
  CreditPolicyStatus,
  CREDIT_POLICY_STATUSES,
  CreditReview,
  CreditReviewStatus,
  CREDIT_REVIEW_STATUSES,
  CreditTransaction,
  CreditTxnType,
} from './entities';
import {
  availableCredit,
  checkCharge,
  CreditDecision,
  reviewRequired,
  riskRating,
  round2,
  shouldAutoHold,
  shouldAutoRelease,
  utilizationPct,
} from './credit-math.util';

const CURRENCY_RE = /^[A-Z]{3}$/;
const MAX_ROWS = 500;

const ACCOUNT_TRANSITIONS: Record<CreditAccountStatus, CreditAccountStatus[]> = {
  draft: ['active', 'closed'],
  active: ['suspended', 'closed'],
  suspended: ['active', 'closed'],
  closed: [],
};

const REVIEW_TRANSITIONS: Record<CreditReviewStatus, CreditReviewStatus[]> = {
  pending: ['approved', 'rejected'],
  approved: [],
  rejected: [],
};

export interface CreditActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * B2B credit control: organisation policy, per-customer credit accounts,
 * an append-only exposure ledger, holds, and limit reviews. Every write is
 * scoped to the caller's organisation, audited and emitted as a domain event.
 */
@Injectable()
export class CreditService {
  private readonly logger = new Logger(CreditService.name);

  constructor(
    @InjectRepository(CreditPolicy)
    private readonly policies: Repository<CreditPolicy>,
    @InjectRepository(CreditAccount)
    private readonly accounts: Repository<CreditAccount>,
    @InjectRepository(CreditHold)
    private readonly holds: Repository<CreditHold>,
    @InjectRepository(CreditReview)
    private readonly reviews: Repository<CreditReview>,
    @InjectRepository(CreditTransaction)
    private readonly txns: Repository<CreditTransaction>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ---------------------------------------------------------------- helpers

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  private async emit(
    org: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`Credit event ${topic} dispatch failed: ${String(error)}`);
    }
  }

  private async log(
    actor: CreditActor,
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
      this.logger.warn(`Credit audit ${action} failed: ${String(error)}`);
    }
  }

  private async policyOrFail(org: string, id: string): Promise<CreditPolicy> {
    requireUuid(id, 'policy_id');
    const policy = await this.policies.findOne({ where: { id, organization_id: org } });
    if (!policy) throw new NotFoundException('Credit policy not found');
    return policy;
  }

  private async accountOrFail(org: string, id: string): Promise<CreditAccount> {
    requireUuid(id, 'account_id');
    const account = await this.accounts.findOne({
      where: { id, organization_id: org },
    });
    if (!account) throw new NotFoundException('Credit account not found');
    return account;
  }

  private async holdOrFail(org: string, id: string): Promise<CreditHold> {
    requireUuid(id, 'hold_id');
    const hold = await this.holds.findOne({ where: { id, organization_id: org } });
    if (!hold) throw new NotFoundException('Credit hold not found');
    return hold;
  }

  private async reviewOrFail(org: string, id: string): Promise<CreditReview> {
    requireUuid(id, 'review_id');
    const review = await this.reviews.findOne({
      where: { id, organization_id: org },
    });
    if (!review) throw new NotFoundException('Credit review not found');
    return review;
  }

  /** The active policy for an org, or a sensible default when none exists. */
  private async activePolicy(org: string): Promise<CreditPolicy | null> {
    return this.policies.findOne({
      where: { organization_id: org, status: 'active' },
      order: { created_at: 'DESC' },
    });
  }

  private requireTransition(
    map: Record<string, string[]>,
    from: string,
    to: string,
    label: string,
  ): void {
    const allowed = map[from] ?? [];
    if (!allowed.includes(to)) {
      throw new BadRequestException(
        `Cannot transition ${label} from ${from} to ${to}`,
      );
    }
  }

  // ---------------------------------------------------------------- summary

  async summary(org: string) {
    const accounts = await this.accounts.find({
      where: { organization_id: org },
      take: MAX_ROWS,
    });
    const totalLimit = accounts.reduce((s, a) => s + Number(a.credit_limit), 0);
    const totalExposure = accounts.reduce((s, a) => s + Number(a.current_exposure), 0);
    const byStatus = accounts.reduce<Record<string, number>>((acc, a) => {
      acc[a.status] = (acc[a.status] ?? 0) + 1;
      return acc;
    }, {});
    const byRisk = accounts.reduce<Record<string, number>>((acc, a) => {
      acc[a.risk_rating] = (acc[a.risk_rating] ?? 0) + 1;
      return acc;
    }, {});
    const held = accounts.filter((a) => a.hold_state !== 'none').length;
    const pendingReviews = await this.reviews.count({
      where: { organization_id: org, status: 'pending' },
    });
    const activeHolds = await this.holds.count({
      where: { organization_id: org, status: 'active' },
    });
    const policy = await this.activePolicy(org);
    return {
      account_count: accounts.length,
      total_limit: round2(totalLimit),
      total_exposure: round2(totalExposure),
      total_available: round2(Math.max(0, totalLimit - totalExposure)),
      utilization_pct: utilizationPct(totalExposure, totalLimit),
      held_accounts: held,
      pending_reviews: pendingReviews,
      active_holds: activeHolds,
      by_status: byStatus,
      by_risk: byRisk,
      policy: policy
        ? {
            id: policy.id,
            name: policy.name,
            currency: policy.currency,
            auto_hold_threshold_pct: Number(policy.auto_hold_threshold_pct),
            review_required_over_pct: Number(policy.review_required_over_pct),
            grace_days: policy.grace_days,
          }
        : null,
    };
  }

  // ---------------------------------------------------------------- policies

  async listPolicies(org: string, status?: CreditPolicyStatus) {
    const where: Record<string, unknown> = { organization_id: org };
    if (status) where.status = status;
    return this.policies.find({ where, order: { created_at: 'DESC' } });
  }

  async createPolicy(actor: CreditActor, body: LooseBody) {
    const name = requireString(body.name, 'name', { min: 2, max: 240, required: true });
    const currency = requireString(body.currency ?? 'INR', 'currency', { max: 3 })!;
    if (!CURRENCY_RE.test(currency)) {
      throw new BadRequestException('currency must be a 3-letter ISO code');
    }
    const autoHold = requireNumber(body.auto_hold_threshold_pct ?? 90, 'auto_hold_threshold_pct', {
      min: 1,
      max: 100,
    })!;
    const reviewOver = requireNumber(body.review_required_over_pct ?? 100, 'review_required_over_pct', {
      min: 1,
      max: 100,
    })!;
    if (reviewOver < autoHold) {
      throw new BadRequestException(
        'review_required_over_pct must be >= auto_hold_threshold_pct',
      );
    }
    const policy = await this.policies.save(
      this.policies.create({
        organization_id: actor.organization_id,
        name,
        currency,
        auto_hold_threshold_pct: autoHold,
        review_required_over_pct: reviewOver,
        grace_days: parseBoundedInt(body.grace_days, 0, 0, 365),
        default_payment_terms_days: parseBoundedInt(
          body.default_payment_terms_days,
          30,
          0,
          365,
        ),
        status: 'draft',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'credit_policy.created', 'credit_policy', policy.id, {
      name: policy.name,
    });
    await this.emit(actor.organization_id, 'credit.policy.created', {
      policy_id: policy.id,
      name: policy.name,
    });
    return policy;
  }

  async updatePolicy(actor: CreditActor, id: string, body: LooseBody) {
    const policy = await this.policyOrFail(actor.organization_id, id);
    if (policy.status === 'active') {
      throw new ConflictException('Deactivate the policy before editing it');
    }
    const patch = pickDefined<CreditPolicy>(body, [
      'name',
      'currency',
      'auto_hold_threshold_pct',
      'review_required_over_pct',
      'grace_days',
      'default_payment_terms_days',
    ]);
    if (patch.currency && !CURRENCY_RE.test(patch.currency)) {
      throw new BadRequestException('currency must be a 3-letter ISO code');
    }
    const autoHold = Number(patch.auto_hold_threshold_pct ?? policy.auto_hold_threshold_pct);
    const reviewOver = Number(patch.review_required_over_pct ?? policy.review_required_over_pct);
    if (reviewOver < autoHold) {
      throw new BadRequestException(
        'review_required_over_pct must be >= auto_hold_threshold_pct',
      );
    }
    Object.assign(policy, patch);
    const saved = await this.policies.save(policy);
    await this.log(actor, 'credit_policy.updated', 'credit_policy', saved.id, patch);
    return saved;
  }

  async activatePolicy(actor: CreditActor, id: string) {
    const policy = await this.policyOrFail(actor.organization_id, id);
    if (policy.status === 'active') return policy;
    // Only one active policy per org.
    await this.policies.update(
      { organization_id: actor.organization_id, status: 'active' },
      { status: 'inactive' },
    );
    policy.status = 'active';
    const saved = await this.policies.save(policy);
    await this.log(actor, 'credit_policy.activated', 'credit_policy', saved.id, {});
    await this.emit(actor.organization_id, 'credit.policy.activated', {
      policy_id: saved.id,
    });
    return saved;
  }

  // ---------------------------------------------------------------- accounts

  async listAccounts(
    org: string,
    filters: { status?: CreditAccountStatus; risk?: string; hold?: string },
  ) {
    const qb = this.accounts
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org })
      .orderBy('a.created_at', 'DESC')
      .take(MAX_ROWS);
    if (filters.status) qb.andWhere('a.status = :status', { status: filters.status });
    if (filters.risk) qb.andWhere('a.risk_rating = :risk', { risk: filters.risk });
    if (filters.hold) qb.andWhere('a.hold_state = :hold', { hold: filters.hold });
    const accounts = await qb.getMany();
    return accounts.map((a) => this.withDerived(a));
  }

  private withDerived(a: CreditAccount) {
    return {
      ...a,
      credit_limit: Number(a.credit_limit),
      current_exposure: Number(a.current_exposure),
      available_credit: availableCredit(Number(a.credit_limit), Number(a.current_exposure)),
      utilization_pct: utilizationPct(Number(a.current_exposure), Number(a.credit_limit)),
    };
  }

  async getAccount(org: string, id: string) {
    return this.withDerived(await this.accountOrFail(org, id));
  }

  async createAccount(actor: CreditActor, body: LooseBody) {
    const customerId = requireString(body.customer_id, 'customer_id', { required: true })!;
    requireUuid(customerId, 'customer_id');
    const customerName = requireString(body.customer_name ?? '', 'customer_name', { max: 240 })!;
    const policy = await this.activePolicy(actor.organization_id);
    const currency = requireString(body.currency ?? policy?.currency ?? 'INR', 'currency', {
      max: 3,
    })!;
    if (!CURRENCY_RE.test(currency)) {
      throw new BadRequestException('currency must be a 3-letter ISO code');
    }
    const limit = requireNumber(body.credit_limit, 'credit_limit', {
      min: 0,
      required: true,
    })!;
    const existing = await this.accounts.findOne({
      where: { organization_id: actor.organization_id, customer_id: customerId },
    });
    if (existing) {
      throw new ConflictException('This customer already has a credit account');
    }
    const account = await this.accounts.save(
      this.accounts.create({
        organization_id: actor.organization_id,
        account_number: await this.nextNumber(
          this.accounts,
          actor.organization_id,
          'account_number',
          'CRACC',
        ),
        customer_id: customerId,
        customer_name: customerName,
        currency,
        credit_limit: limit,
        current_exposure: 0,
        payment_terms_days: parseBoundedInt(
          body.payment_terms_days,
          policy?.default_payment_terms_days ?? 30,
          0,
          365,
        ),
        risk_rating: 'low',
        status: 'draft',
        hold_state: 'none',
        notes: requireString(body.notes ?? '', 'notes', { max: 2000 })!,
        created_by: actor.id,
      }),
    );
    await this.recordTxn(actor, account, 'adjustment', 0, 'account opened', '', null);
    await this.log(actor, 'credit_account.created', 'credit_account', account.id, {
      customer_id: customerId,
      credit_limit: limit,
    });
    await this.emit(actor.organization_id, 'credit.account.created', {
      account_id: account.id,
      customer_id: customerId,
    });
    return this.withDerived(account);
  }

  async updateAccount(actor: CreditActor, id: string, body: LooseBody) {
    const account = await this.accountOrFail(actor.organization_id, id);
    const patch = pickDefined<CreditAccount>(body, [
      'customer_name',
      'payment_terms_days',
      'notes',
    ]);
    if (patch.customer_name !== undefined) {
      requireString(patch.customer_name, 'customer_name', { max: 240 });
    }
    if (patch.payment_terms_days !== undefined) {
      if (
        !Number.isInteger(Number(patch.payment_terms_days)) ||
        Number(patch.payment_terms_days) < 0
      ) {
        throw new BadRequestException('payment_terms_days must be an integer >= 0');
      }
    }
    Object.assign(account, patch);
    const saved = await this.accounts.save(account);
    await this.log(actor, 'credit_account.updated', 'credit_account', saved.id, patch);
    return this.withDerived(saved);
  }

  async transitionAccount(
    actor: CreditActor,
    id: string,
    to: CreditAccountStatus,
    body: LooseBody = {},
  ) {
    const account = await this.accountOrFail(actor.organization_id, id);
    const target = requireEnum(to, 'status', CREDIT_ACCOUNT_STATUSES);
    this.requireTransition(ACCOUNT_TRANSITIONS, account.status, target, 'account');
    if (target === 'closed' && Number(account.current_exposure) > 0) {
      throw new BadRequestException(
        'Cannot close an account with outstanding exposure',
      );
    }
    account.status = target;
    const saved = await this.accounts.save(account);
    await this.log(actor, `credit_account.${target}`, 'credit_account', saved.id, {
      reason: requireString(body.reason ?? '', 'reason', { max: 500 })!,
    });
    await this.emit(actor.organization_id, `credit.account.${target}`, {
      account_id: saved.id,
      status: target,
    });
    return this.withDerived(saved);
  }

  // ------------------------------------------------------------- exposure ops

  private async recordTxn(
    actor: CreditActor,
    account: CreditAccount,
    type: CreditTxnType,
    amount: number,
    note: string,
    referenceType: string,
    referenceId: string | null,
  ): Promise<CreditTransaction> {
    return this.txns.save(
      this.txns.create({
        organization_id: actor.organization_id,
        txn_number: await this.nextNumber(
          this.txns,
          actor.organization_id,
          'txn_number',
          'CRTXN',
        ),
        account_id: account.id,
        txn_type: type,
        amount: round2(amount),
        exposure_after: round2(account.current_exposure),
        reference_type: referenceType,
        reference_id: referenceId,
        note,
        created_by: actor.id,
      }),
    );
  }

  /**
   * Check whether a charge of `amount` may proceed (order-placement gate).
   * Pure decision — no writes.
   */
  async checkChargeAvailability(
    org: string,
    accountId: string,
    amount: number,
  ): Promise<CreditDecision> {
    const account = await this.accountOrFail(org, accountId);
    const policy = await this.activePolicy(org);
    const threshold = policy ? Number(policy.auto_hold_threshold_pct) : 90;
    return checkCharge({
      status: account.status,
      holdState: account.hold_state,
      limit: Number(account.credit_limit),
      exposure: Number(account.current_exposure),
      amount,
      autoHoldThresholdPct: threshold,
    });
  }

  /**
   * Post a charge (e.g. a confirmed sales order). Atomically raises exposure,
   * appends the ledger entry and auto-holds the account when the policy
   * threshold is crossed.
   */
  async charge(
    actor: CreditActor,
    accountId: string,
    body: LooseBody,
  ) {
    const amount = requireNumber(body.amount, 'amount', { min: 0.01, required: true })!;
    const referenceType = requireString(body.reference_type ?? '', 'reference_type', {
      max: 40,
    })!;
    optionalUuid(body.reference_id, 'reference_id');
    return this.dataSource.transaction(async (manager) => {
      const accounts = manager.getRepository(CreditAccount);
      const account = await accounts.findOne({
        where: { id: accountId, organization_id: actor.organization_id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) throw new NotFoundException('Credit account not found');
      const policy = await this.activePolicy(actor.organization_id);
      const threshold = policy ? Number(policy.auto_hold_threshold_pct) : 90;
      const decision = checkCharge({
        status: account.status,
        holdState: account.hold_state,
        limit: Number(account.credit_limit),
        exposure: Number(account.current_exposure),
        amount,
        autoHoldThresholdPct: threshold,
      });
      if (!decision.approved) {
        throw new BadRequestException(`Credit check failed: ${decision.reason}`);
      }
      account.current_exposure = decision.exposure_after;
      if (decision.auto_hold_triggered && account.hold_state === 'none') {
        account.hold_state = 'auto_hold';
        await manager.getRepository(CreditHold).save(
          manager.getRepository(CreditHold).create({
            organization_id: actor.organization_id,
            hold_number: await this.nextNumber(this.holds, actor.organization_id, 'hold_number', 'CRHOLD'),
            account_id: account.id,
            hold_type: 'auto',
            reason: `Auto-hold: utilization reached ${decision.utilization_after_pct}% (threshold ${threshold}%)`,
            status: 'active',
            placed_by: actor.id,
          }),
        );
      }
      const saved = await accounts.save(account);
      await this.recordTxn(
        actor,
        saved,
        'charge',
        amount,
        requireString(body.note ?? '', 'note', { max: 500 })!,
        referenceType,
        (body.reference_id as string) ?? null,
      );
      await this.log(actor, 'credit.charge', 'credit_account', saved.id, {
        amount,
        exposure_after: saved.current_exposure,
        reference_type: referenceType,
      });
      await this.emit(actor.organization_id, 'credit.charged', {
        account_id: saved.id,
        amount,
        exposure: Number(saved.current_exposure),
        auto_hold: saved.hold_state === 'auto_hold',
      });
      return this.withDerived(saved);
    });
  }

  /**
   * Post a payment against the account. Lowers exposure and releases an
   * auto hold once utilization falls below the hysteresis band.
   */
  async payment(actor: CreditActor, accountId: string, body: LooseBody) {
    const amount = requireNumber(body.amount, 'amount', { min: 0.01, required: true })!;
    const referenceType = requireString(body.reference_type ?? 'payment', 'reference_type', {
      max: 40,
    })!;
    optionalUuid(body.reference_id, 'reference_id');
    return this.dataSource.transaction(async (manager) => {
      const accounts = manager.getRepository(CreditAccount);
      const account = await accounts.findOne({
        where: { id: accountId, organization_id: actor.organization_id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) throw new NotFoundException('Credit account not found');
      const newExposure = round2(Math.max(0, Number(account.current_exposure) - amount));
      account.current_exposure = newExposure;
      const policy = await this.activePolicy(actor.organization_id);
      const threshold = policy ? Number(policy.auto_hold_threshold_pct) : 90;
      if (
        account.hold_state === 'auto_hold' &&
        shouldAutoRelease(newExposure, Number(account.credit_limit), threshold)
      ) {
        account.hold_state = 'none';
        await manager
          .getRepository(CreditHold)
          .update(
            { organization_id: actor.organization_id, account_id: account.id, status: 'active', hold_type: 'auto' },
            { status: 'released', released_at: new Date(), released_by: actor.id, release_reason: 'Utilization back below threshold after payment' },
          );
      }
      const saved = await accounts.save(account);
      await this.recordTxn(
        actor,
        saved,
        'payment',
        -amount,
        requireString(body.note ?? '', 'note', { max: 500 })!,
        referenceType,
        (body.reference_id as string) ?? null,
      );
      await this.log(actor, 'credit.payment', 'credit_account', saved.id, {
        amount,
        exposure_after: saved.current_exposure,
      });
      await this.emit(actor.organization_id, 'credit.payment', {
        account_id: saved.id,
        amount,
        exposure: Number(saved.current_exposure),
        hold_released: saved.hold_state === 'none',
      });
      return this.withDerived(saved);
    });
  }

  /** Manual signed adjustment (e.g. write-off or correction). */
  async adjust(actor: CreditActor, accountId: string, body: LooseBody) {
    const delta = requireNumber(body.amount, 'amount', { required: true })!;
    if (delta === 0) throw new BadRequestException('amount must be non-zero');
    return this.dataSource.transaction(async (manager) => {
      const accounts = manager.getRepository(CreditAccount);
      const account = await accounts.findOne({
        where: { id: accountId, organization_id: actor.organization_id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) throw new NotFoundException('Credit account not found');
      const newExposure = round2(Math.max(0, Number(account.current_exposure) + delta));
      if (newExposure < 0) throw new BadRequestException('Adjustment exceeds exposure');
      account.current_exposure = newExposure;
      const saved = await accounts.save(account);
      await this.recordTxn(
        actor,
        saved,
        'adjustment',
        delta,
        requireString(body.note, 'note', { required: true, max: 500 })!,
        'manual',
        null,
      );
      await this.log(actor, 'credit.adjustment', 'credit_account', saved.id, { delta });
      return this.withDerived(saved);
    });
  }

  // ------------------------------------------------------------------- holds

  async listHolds(org: string, filters: { accountId?: string; status?: CreditHoldStatus }) {
    const qb = this.holds
      .createQueryBuilder('h')
      .where('h.organization_id = :org', { org })
      .orderBy('h.created_at', 'DESC')
      .take(MAX_ROWS);
    if (filters.accountId) {
      requireUuid(filters.accountId, 'account_id');
      qb.andWhere('h.account_id = :accountId', { accountId: filters.accountId });
    }
    if (filters.status) qb.andWhere('h.status = :status', { status: filters.status });
    return qb.getMany();
  }

  async placeHold(actor: CreditActor, accountId: string, body: LooseBody) {
    const account = await this.accountOrFail(actor.organization_id, accountId);
    if (account.hold_state !== 'none') {
      throw new ConflictException(`Account already has a ${account.hold_state}`);
    }
    const reason = requireString(body.reason, 'reason', { min: 3, max: 500, required: true })!;
    return this.dataSource.transaction(async (manager) => {
      const hold = await manager.getRepository(CreditHold).save(
        manager.getRepository(CreditHold).create({
          organization_id: actor.organization_id,
          hold_number: await this.nextNumber(this.holds, actor.organization_id, 'hold_number', 'CRHOLD'),
          account_id: account.id,
          hold_type: 'manual',
          reason,
          status: 'active',
          placed_by: actor.id,
        }),
      );
      await manager.getRepository(CreditAccount).update(
        { id: account.id, organization_id: actor.organization_id },
        { hold_state: 'manual_hold' },
      );
      await this.recordTxn(actor, account, 'hold', 0, reason, 'manual', null);
      await this.log(actor, 'credit_hold.placed', 'credit_hold', hold.id, { account_id: account.id, reason });
      await this.emit(actor.organization_id, 'credit.hold.placed', {
        account_id: account.id,
        hold_id: hold.id,
      });
      return hold;
    });
  }

  async releaseHold(actor: CreditActor, holdId: string, body: LooseBody) {
    const hold = await this.holdOrFail(actor.organization_id, holdId);
    if (hold.status !== 'active') {
      throw new ConflictException('Hold is not active');
    }
    const reason = requireString(body.reason ?? '', 'reason', { max: 500 })!;
    return this.dataSource.transaction(async (manager) => {
      hold.status = 'released';
      hold.released_at = new Date();
      hold.released_by = actor.id;
      hold.release_reason = reason;
      const saved = await manager.getRepository(CreditHold).save(hold);
      const account = await manager.getRepository(CreditAccount).findOne({
        where: { id: hold.account_id, organization_id: actor.organization_id },
      });
      if (account && account.hold_state === (hold.hold_type === 'auto' ? 'auto_hold' : 'manual_hold')) {
        // Only clear the flag if no other active hold remains.
        const other = await manager.getRepository(CreditHold).count({
          where: { organization_id: actor.organization_id, account_id: account.id, status: 'active' },
        });
        if (other === 0) {
          account.hold_state = 'none';
          await manager.getRepository(CreditAccount).save(account);
          await this.recordTxn(actor, account, 'release', 0, reason, 'manual', null);
        }
      }
      await this.log(actor, 'credit_hold.released', 'credit_hold', saved.id, { reason });
      await this.emit(actor.organization_id, 'credit.hold.released', {
        hold_id: saved.id,
        account_id: hold.account_id,
      });
      return saved;
    });
  }

  // ----------------------------------------------------------------- reviews

  async listReviews(org: string, filters: { accountId?: string; status?: CreditReviewStatus }) {
    const qb = this.reviews
      .createQueryBuilder('r')
      .where('r.organization_id = :org', { org })
      .orderBy('r.created_at', 'DESC')
      .take(MAX_ROWS);
    if (filters.accountId) {
      requireUuid(filters.accountId, 'account_id');
      qb.andWhere('r.account_id = :accountId', { accountId: filters.accountId });
    }
    if (filters.status) qb.andWhere('r.status = :status', { status: filters.status });
    return qb.getMany();
  }

  async createReview(actor: CreditActor, accountId: string, body: LooseBody) {
    const account = await this.accountOrFail(actor.organization_id, accountId);
    const requested = requireNumber(body.requested_limit, 'requested_limit', {
      min: 0,
      required: true,
    })!;
    const reason = requireString(body.reason ?? '', 'reason', { max: 1000 })!;
    const review = await this.reviews.save(
      this.reviews.create({
        organization_id: actor.organization_id,
        review_number: await this.nextNumber(
          this.reviews,
          actor.organization_id,
          'review_number',
          'CRREV',
        ),
        account_id: account.id,
        current_limit: Number(account.credit_limit),
        requested_limit: requested,
        reason,
        status: 'pending',
        requested_by: actor.id,
      }),
    );
    await this.log(actor, 'credit_review.created', 'credit_review', review.id, {
      account_id: account.id,
      requested_limit: requested,
    });
    await this.emit(actor.organization_id, 'credit.review.created', {
      review_id: review.id,
      account_id: account.id,
    });
    return review;
  }

  /**
   * Decide a pending review. Approval applies the new limit atomically and
   * writes a limit_change ledger entry so the exposure history stays
   * replayable.
   */
  async decideReview(actor: CreditActor, reviewId: string, body: LooseBody) {
    const decision = requireEnum(body.status, 'status', ['approved', 'rejected'] as const);
    const note = requireString(body.decision_note ?? '', 'decision_note', { max: 1000 })!;
    return this.dataSource.transaction(async (manager) => {
      const reviews = manager.getRepository(CreditReview);
      const review = await reviews.findOne({
        where: { id: reviewId, organization_id: actor.organization_id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!review) throw new NotFoundException('Credit review not found');
      this.requireTransition(REVIEW_TRANSITIONS, review.status, decision, 'review');
      review.status = decision;
      review.decision_note = note;
      review.decided_by = actor.id;
      review.decided_at = new Date();
      const saved = await reviews.save(review);
      if (decision === 'approved') {
        const accounts = manager.getRepository(CreditAccount);
        const account = await accounts.findOne({
          where: { id: review.account_id, organization_id: actor.organization_id },
          lock: { mode: 'pessimistic_write' },
        });
        if (account) {
          account.credit_limit = review.requested_limit;
          account.last_review_at = new Date().toISOString().slice(0, 10);
          const savedAccount = await accounts.save(account);
          review.applied_at = new Date();
          await reviews.save(review);
          await this.recordTxn(
            actor,
            savedAccount,
            'limit_change',
            round2(Number(review.requested_limit) - Number(review.current_limit)),
            `Limit changed ${review.current_limit} -> ${review.requested_limit} by review ${review.review_number}`,
            'review',
            review.id,
          );
          await this.emit(actor.organization_id, 'credit.limit.changed', {
            account_id: account.id,
            old_limit: Number(review.current_limit),
            new_limit: Number(review.requested_limit),
            review_id: review.id,
          });
        }
      }
      await this.log(actor, `credit_review.${decision}`, 'credit_review', saved.id, {
        account_id: review.account_id,
        note,
      });
      await this.emit(actor.organization_id, `credit.review.${decision}`, {
        review_id: saved.id,
        account_id: review.account_id,
      });
      return saved;
    });
  }

  // ------------------------------------------------------------- transactions

  async listTransactions(org: string, accountId: string) {
    requireUuid(accountId, 'account_id');
    await this.accountOrFail(org, accountId);
    return this.txns.find({
      where: { organization_id: org, account_id: accountId },
      order: { created_at: 'ASC' },
      take: MAX_ROWS,
    });
  }

  /**
   * Recompute risk ratings for all active accounts of an org (e.g. from a
   * scheduled job) using the latest ledger state. Returns the updated
   * accounts. `aging` carries the org-level days-past-due inputs per account
   * when available.
   */
  async refreshRisk(
    actor: CreditActor,
    body: LooseBody,
  ) {
    const inputs: Record<string, { daysPastDue: number; breachedPromises: number }> =
      body.inputs && typeof body.inputs === 'object' ? body.inputs : {};
    const accounts = await this.accounts.find({
      where: { organization_id: actor.organization_id, status: 'active' },
      take: MAX_ROWS,
    });
    const activeHolds = await this.holds.find({
      where: { organization_id: actor.organization_id, status: 'active' },
    });
    const holdCountByAccount = activeHolds.reduce<Record<string, number>>((acc, h) => {
      acc[h.account_id] = (acc[h.account_id] ?? 0) + 1;
      return acc;
    }, {});
    const updated: CreditAccount[] = [];
    for (const account of accounts) {
      const input = inputs[account.id] ?? { daysPastDue: 0, breachedPromises: 0 };
      const rating = riskRating({
        daysPastDue: input.daysPastDue,
        utilizationPct: utilizationPct(
          Number(account.current_exposure),
          Number(account.credit_limit),
        ),
        activeHoldCount: holdCountByAccount[account.id] ?? 0,
        breachedPromises: input.breachedPromises,
      });
      if (rating !== account.risk_rating) {
        account.risk_rating = rating;
        updated.push(await this.accounts.save(account));
      } else {
        updated.push(account);
      }
    }
    await this.log(actor, 'credit.risk.refreshed', 'credit_account', 'bulk', {
      updated: updated.length,
    });
    return updated.map((a) => this.withDerived(a));
  }

  /** True when a review is mandatory for this account right now. */
  async reviewNeeded(org: string, accountId: string): Promise<boolean> {
    const account = await this.accountOrFail(org, accountId);
    const policy = await this.activePolicy(org);
    if (!policy) return false;
    return reviewRequired(
      Number(account.current_exposure),
      Number(account.credit_limit),
      Number(policy.review_required_over_pct),
    );
  }
}
