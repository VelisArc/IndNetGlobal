import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { LoyaltyAccount } from './entities/loyalty-account.entity';
import { LoyaltyTransaction } from './entities/loyalty-transaction.entity';
import { LoyaltyTier } from './entities/loyalty-tier.entity';
import { LoyaltyReward } from './entities/loyalty-reward.entity';
import { LoyaltyRedemption } from './entities/loyalty-redemption.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';

export interface EarnPointsInput {
  organization_id: string;
  loyaltyAccountId: string;
  points: number;
  referenceType?: string;
  referenceId?: string;
  description?: string;
  metadata?: Record<string, any>;
  createdBy?: string;
}

export interface SpendPointsInput {
  organization_id: string;
  loyaltyAccountId: string;
  points: number;
  referenceType?: string;
  referenceId?: string;
  description?: string;
  metadata?: Record<string, any>;
  createdBy?: string;
}

export interface RedeemRewardInput {
  organization_id: string;
  loyaltyAccountId: string;
  rewardId: string;
  createdBy?: string;
}

@Injectable()
export class LoyaltyService {
  constructor(
    @InjectRepository(LoyaltyAccount)
    private readonly accountRepo: Repository<LoyaltyAccount>,
    @InjectRepository(LoyaltyTransaction)
    private readonly txnRepo: Repository<LoyaltyTransaction>,
    @InjectRepository(LoyaltyTier)
    private readonly tierRepo: Repository<LoyaltyTier>,
    @InjectRepository(LoyaltyReward)
    private readonly rewardRepo: Repository<LoyaltyReward>,
    @InjectRepository(LoyaltyRedemption)
    private readonly redemptionRepo: Repository<LoyaltyRedemption>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  private async audit(
    organizationId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, any>,
  ): Promise<void> {
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata: metadata || null,
    });
  }

  async getOrCreateAccount(
    organizationId: string,
    customerId: string,
    customerEmail?: string,
  ): Promise<LoyaltyAccount> {
    let account = await this.accountRepo.findOne({
      where: { organization_id: organizationId, customer_id: customerId },
    });
    if (account) return account;

    const baseTier = await this.tierRepo.findOne({
      where: { organization_id: organizationId, min_points: 0 },
      order: { level: 'ASC' },
    });
    account = this.accountRepo.create({
      organization_id: organizationId,
      customer_id: customerId,
      customer_email: customerEmail || null,
      status: 'active',
      current_tier_id: baseTier?.id || null,
    });
    return this.accountRepo.save(account);
  }

  async earnPoints(input: EarnPointsInput): Promise<{
    account: LoyaltyAccount;
    transaction: LoyaltyTransaction;
  }> {
    if (input.points <= 0) {
      throw new BadRequestException('Points must be greater than zero');
    }
    return this.dataSource.transaction(async (manager) => {
      const account = await manager.findOne(LoyaltyAccount, {
        where: { id: input.loyaltyAccountId, organization_id: input.organization_id },
      });
      if (!account) throw new NotFoundException('Loyalty account not found');
      if (account.status !== 'active') {
        throw new BadRequestException('Loyalty account is not active');
      }

      const tier = account.current_tier_id
        ? await manager.findOne(LoyaltyTier, { where: { id: account.current_tier_id } })
        : null;
      const multiplier = tier
        ? Number(tier.points_multiplier || 1)
        : 1;
      const earnedPoints = Math.round(input.points * multiplier);

      const balanceBefore = account.current_balance;
      account.current_balance = balanceBefore + earnedPoints;
      account.lifetime_points_earned = account.lifetime_points_earned + earnedPoints;
      account.updated_at = new Date();
      const savedAccount = await manager.save(LoyaltyAccount, account);

      const transaction = manager.create(LoyaltyTransaction, {
        organization_id: input.organization_id,
        loyalty_account_id: account.id,
        type: 'earn',
        status: 'completed',
        points: earnedPoints,
        balance_before: balanceBefore,
        balance_after: savedAccount.current_balance,
        reference_type: input.referenceType || null,
        reference_id: input.referenceId || null,
        description: input.description || 'Points earned',
        metadata: input.metadata || {},
        created_by: input.createdBy || null,
      });
      const savedTxn = await manager.save(LoyaltyTransaction, transaction);

      await this.auditService.log({
        organization_id: input.organization_id,
        actor_user_id: input.createdBy,
        action: 'loyalty.points.earned',
        resource_type: 'loyalty_account',
        resource_id: account.id,
        metadata: { points: earnedPoints, reference_type: input.referenceType, reference_id: input.referenceId },
      });

      return { account: savedAccount, transaction: savedTxn };
    });
  }

  async spendPoints(input: SpendPointsInput): Promise<{
    account: LoyaltyAccount;
    transaction: LoyaltyTransaction;
  }> {
    if (input.points <= 0) {
      throw new BadRequestException('Points must be greater than zero');
    }
    return this.dataSource.transaction(async (manager) => {
      const account = await manager.findOne(LoyaltyAccount, {
        where: { id: input.loyaltyAccountId, organization_id: input.organization_id },
      });
      if (!account) throw new NotFoundException('Loyalty account not found');
      if (account.status !== 'active') {
        throw new BadRequestException('Loyalty account is not active');
      }
      if (account.current_balance < input.points) {
        throw new BadRequestException('Insufficient loyalty points balance');
      }

      const balanceBefore = account.current_balance;
      account.current_balance = balanceBefore - input.points;
      account.lifetime_points_spent = account.lifetime_points_spent + input.points;
      account.pending_balance = Math.max(0, account.pending_balance - input.points);
      account.updated_at = new Date();
      const savedAccount = await manager.save(LoyaltyAccount, account);

      const transaction = manager.create(LoyaltyTransaction, {
        organization_id: input.organization_id,
        loyalty_account_id: account.id,
        type: 'spend',
        status: 'completed',
        points: -input.points,
        balance_before: balanceBefore,
        balance_after: savedAccount.current_balance,
        reference_type: input.referenceType || null,
        reference_id: input.referenceId || null,
        description: input.description || 'Points spent',
        metadata: input.metadata || {},
        created_by: input.createdBy || null,
      });
      const savedTxn = await manager.save(LoyaltyTransaction, transaction);

      await this.auditService.log({
        organization_id: input.organization_id,
        actor_user_id: input.createdBy,
        action: 'loyalty.points.spent',
        resource_type: 'loyalty_account',
        resource_id: account.id,
        metadata: { points: input.points, reference_type: input.referenceType, reference_id: input.referenceId },
      });

      return { account: savedAccount, transaction: savedTxn };
    });
  }

  async redeemReward(input: RedeemRewardInput): Promise<{
    redemption: LoyaltyRedemption;
    account: LoyaltyAccount;
    transaction: LoyaltyTransaction;
  }> {
    return this.dataSource.transaction(async (manager) => {
      const account = await manager.findOne(LoyaltyAccount, {
        where: { id: input.loyaltyAccountId, organization_id: input.organization_id },
      });
      if (!account) throw new NotFoundException('Loyalty account not found');
      if (account.status !== 'active') {
        throw new BadRequestException('Loyalty account is not active');
      }

      const reward = await manager.findOne(LoyaltyReward, {
        where: { id: input.rewardId, organization_id: input.organization_id },
      });
      if (!reward) throw new NotFoundException('Reward not found');
      if (reward.status !== 'active') {
        throw new BadRequestException('Reward is not available for redemption');
      }
      if (reward.stock_remaining <= 0) {
        throw new ConflictException('Reward is out of stock');
      }
      if (account.current_balance < reward.points_cost) {
        throw new BadRequestException('Insufficient points for this reward');
      }

      const now = new Date();
      if (reward.valid_from && new Date(reward.valid_from) > now) {
        throw new BadRequestException('Reward is not yet valid');
      }
      if (reward.valid_until && new Date(reward.valid_until) < now) {
        throw new BadRequestException('Reward has expired');
      }

      const balanceBefore = account.current_balance;
      account.current_balance = balanceBefore - reward.points_cost;
      account.lifetime_points_spent = account.lifetime_points_spent + reward.points_cost;
      account.updated_at = new Date();
      const savedAccount = await manager.save(LoyaltyAccount, account);

      reward.stock_remaining = Math.max(0, reward.stock_remaining - 1);
      await manager.save(LoyaltyReward, reward);

      const redemption = manager.create(LoyaltyRedemption, {
        organization_id: input.organization_id,
        loyalty_account_id: account.id,
        reward_id: reward.id,
        points_spent: reward.points_cost,
        status: 'fulfilled',
        fulfillment: { reward_name: reward.name, redeemed_at: now.toISOString() },
        created_by: input.createdBy || null,
      });
      const savedRedemption = await manager.save(LoyaltyRedemption, redemption);

      const transaction = manager.create(LoyaltyTransaction, {
        organization_id: input.organization_id,
        loyalty_account_id: account.id,
        type: 'spend',
        status: 'completed',
        points: -reward.points_cost,
        balance_before: balanceBefore,
        balance_after: savedAccount.current_balance,
        reference_type: 'loyalty_redemption',
        reference_id: savedRedemption.id,
        description: `Redeemed reward: ${reward.name}`,
        metadata: { reward_id: reward.id, reward_name: reward.name },
        created_by: input.createdBy || null,
      });
      const savedTxn = await manager.save(LoyaltyTransaction, transaction);

      savedRedemption.transaction_id = savedTxn.id;
      await manager.save(LoyaltyRedemption, savedRedemption);

      await this.auditService.log({
        organization_id: input.organization_id,
        actor_user_id: input.createdBy,
        action: 'loyalty.reward.redeemed',
        resource_type: 'loyalty_redemption',
        resource_id: savedRedemption.id,
        metadata: { reward_id: reward.id, points_spent: reward.points_cost },
      });

      try {
        await this.notificationService.sendInApp(input.loyaltyAccountId, {
          title: 'Reward Redeemed',
          body: `You redeemed "${reward.name}" for ${reward.points_cost} points.`,
          type: 'loyalty_reward_redeemed',
          action: '/workspace/loyalty/rewards',
        });
      } catch {}

      return { redemption: savedRedemption, account: savedAccount, transaction: savedTxn };
    });
  }

  async getAccount(organizationId: string, accountId: string): Promise<LoyaltyAccount> {
    const account = await this.accountRepo.findOne({
      where: { id: accountId, organization_id: organizationId },
    });
    if (!account) throw new NotFoundException('Loyalty account not found');
    return account;
  }

  async listTransactions(
    organizationId: string,
    accountId: string,
    page = 1,
    limit = 20,
  ): Promise<{ transactions: LoyaltyTransaction[]; total: number; page: number; limit: number; totalPages: number }> {
    const [items, total] = await this.txnRepo.findAndCount({
      where: { organization_id: organizationId, loyalty_account_id: accountId },
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      transactions: items,
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async listRewards(organizationId: string): Promise<LoyaltyReward[]> {
    return this.rewardRepo.find({
      where: { organization_id: organizationId, status: 'active' },
      order: { points_cost: 'ASC' },
    });
  }

  async listTiers(organizationId: string): Promise<LoyaltyTier[]> {
    return this.tierRepo.find({
      where: { organization_id: organizationId, status: 'active' },
      order: { min_points: 'ASC' },
    });
  }
}
