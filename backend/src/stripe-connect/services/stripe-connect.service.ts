import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import Stripe from 'stripe';

import { StripeConnectAccount, StripePayout, StripeMarketplaceTransaction } from '../entities/stripe-entities';
import { AuditService } from '../../audit/audit.service';

@Injectable()
export class StripeConnectService {
  private readonly logger = new Logger(StripeConnectService.name);
  private stripe: Stripe;

  constructor(
    @InjectRepository(StripeConnectAccount)
    private readonly accountRepo: Repository<StripeConnectAccount>,
    @InjectRepository(StripePayout)
    private readonly payoutRepo: Repository<StripePayout>,
    @InjectRepository(StripeMarketplaceTransaction)
    private readonly transactionRepo: Repository<StripeMarketplaceTransaction>,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {
    const secretKey = process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SK;
    if (secretKey) {
      this.stripe = new Stripe(secretKey, { apiVersion: '2024-06-20' as any });
    } else {
      this.stripe = null as any;
    }
  }

  async listAccounts(organizationId: string): Promise<StripeConnectAccount[]> {
    return this.accountRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async getAccount(organizationId: string, id: string): Promise<StripeConnectAccount> {
    const account = await this.accountRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!account) throw new NotFoundException('Stripe Connect account not found');
    return account;
  }

  async createOnboardingLink(
    organizationId: string,
    actorId: string,
    dto: { return_url?: string; refresh_url?: string },
  ): Promise<{ url: string; account_id: string }> {
    const existing = await this.accountRepo.findOne({
      where: { organization_id: organizationId },
    });
    let account: StripeConnectAccount;
    if (existing) {
      account = existing;
    } else {
      account = this.accountRepo.create({
        organization_id: organizationId,
        stripe_account_id: '',
        status: 'pending',
        type: 'express',
        capabilities: {},
        requirements: {},
        business_profile: {},
        settings: {},
      });
      account = await this.accountRepo.save(account);
    }

    if (!this.stripe) {
      throw new BadRequestException('Stripe is not configured');
    }

    const session = await this.stripe.accountLinks.create({
      account: account.stripe_account_id || `acct_pending_${account.id}`,
      return_url: dto.return_url || `${process.env.FRONTEND_URL}/workspace/settings/payments`,
      refresh_url: dto.refresh_url || `${process.env.FRONTEND_URL}/workspace/settings/payments`,
      type: 'account_onboarding',
    });

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'stripe.connect.onboarding.create',
      resource_type: 'stripe_connect_account',
      resource_id: account.id,
      metadata: { url: session.url },
    });

    return { url: session.url, account_id: account.id };
  }

  async getAccountStatus(organizationId: string): Promise<{ has_account: boolean; status?: string; charges_enabled?: boolean; payouts_enabled?: boolean }> {
    const account = await this.accountRepo.findOne({ where: { organization_id: organizationId } });
    if (!account) return { has_account: false };
    return {
      has_account: true,
      status: account.status,
      charges_enabled: account.charges_enabled,
      payouts_enabled: account.payouts_enabled,
    };
  }

  async listPayouts(organizationId: string, { page, limit }: { page?: number; limit?: number }) {
    const p = Math.max(page ?? 1, 1);
    const l = Math.min(limit ?? 20, 100);
    const [items, total] = await this.payoutRepo.findAndCount({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      skip: (p - 1) * l,
      take: l,
    });
    return { items, total, page: p, limit: l };
  }

  async listTransactions(organizationId: string, { page, limit }: { page?: number; limit?: number }) {
    const p = Math.max(page ?? 1, 1);
    const l = Math.min(limit ?? 20, 100);
    const [items, total] = await this.transactionRepo.findAndCount({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      skip: (p - 1) * l,
      take: l,
    });
    return { items, total, page: p, limit: l };
  }

  async getPayoutSummary(organizationId: string) {
    const totalPayouts = await this.payoutRepo.count({ where: { organization_id: organizationId } });
    const totalAmount = await this.payoutRepo
      .createQueryBuilder('payout')
      .select('SUM(payout.amount)', 'total')
      .where('payout.organization_id = :orgId', { orgId: organizationId })
      .getRawOne();
    return {
      total_payouts: totalPayouts,
      total_amount: Number(totalAmount?.total || 0),
    };
  }

  async handleWebhookEvent(event: Stripe.Event, organizationId: string): Promise<void> {
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: null,
      action: 'stripe.webhook.event',
      resource_type: 'stripe_event',
      resource_id: event.id,
      metadata: { type: event.type },
    });
  }
}
