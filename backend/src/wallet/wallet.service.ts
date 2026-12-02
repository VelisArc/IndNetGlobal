import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { CustomerWallet } from './entities/customer-wallet.entity';
import { WalletTransaction } from './entities/wallet-transaction.entity';
import { AuditService } from '../audit/audit.service';

export interface CreditWalletInput {
  organization_id: string;
  customerWalletId: string;
  amountMinorUnits: number;
  referenceType?: string;
  referenceId?: string;
  description?: string;
  metadata?: Record<string, any>;
  createdBy?: string;
}

export interface DebitWalletInput {
  organization_id: string;
  customerWalletId: string;
  amountMinorUnits: number;
  referenceType?: string;
  referenceId?: string;
  description?: string;
  metadata?: Record<string, any>;
  createdBy?: string;
}

@Injectable()
export class WalletService {
  constructor(
    @InjectRepository(CustomerWallet)
    private readonly walletRepo: Repository<CustomerWallet>,
    @InjectRepository(WalletTransaction)
    private readonly txnRepo: Repository<WalletTransaction>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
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

  async getOrCreateWallet(
    organizationId: string,
    customerId: string,
    customerEmail?: string,
    currency = 'INR',
  ): Promise<CustomerWallet> {
    let wallet = await this.walletRepo.findOne({
      where: { organization_id: organizationId, customer_id: customerId },
    });
    if (wallet) return wallet;
    wallet = this.walletRepo.create({
      organization_id: organizationId,
      customer_id: customerId,
      customer_email: customerEmail || null,
      currency,
      status: 'active',
    });
    return this.walletRepo.save(wallet);
  }

  async creditWallet(input: CreditWalletInput): Promise<{
    wallet: CustomerWallet;
    transaction: WalletTransaction;
  }> {
    if (!input.amountMinorUnits || input.amountMinorUnits <= 0) {
      throw new BadRequestException('Amount must be greater than zero');
    }
    return this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(CustomerWallet, {
        where: {
          id: input.customerWalletId,
          organization_id: input.organization_id,
        },
      });
      if (!wallet) throw new NotFoundException('Wallet not found');
      if (wallet.status !== 'active') {
        throw new BadRequestException('Wallet is not active');
      }

      const balanceBefore = Number(wallet.balance_minor_units || 0);
      wallet.balance_minor_units = balanceBefore + input.amountMinorUnits;
      wallet.lifetime_credited_minor_units =
        Number(wallet.lifetime_credited_minor_units || 0) +
        input.amountMinorUnits;
      wallet.updated_at = new Date();
      const savedWallet = await manager.save(CustomerWallet, wallet);

      const transaction = manager.create(WalletTransaction, {
        organization_id: input.organization_id,
        customer_wallet_id: wallet.id,
        type: 'credit',
        status: 'completed',
        amount_minor_units: input.amountMinorUnits,
        balance_before_minor_units: balanceBefore,
        balance_after_minor_units: savedWallet.balance_minor_units,
        reference_type: input.referenceType || null,
        reference_id: input.referenceId || null,
        description: input.description || 'Wallet credited',
        metadata: input.metadata || {},
        created_by: input.createdBy || null,
      });
      const savedTxn = await manager.save(WalletTransaction, transaction);

      await this.auditService.log({
        organization_id: input.organization_id,
        actor_user_id: input.createdBy,
        action: 'wallet.credited',
        resource_type: 'customer_wallet',
        resource_id: wallet.id,
        metadata: {
          amount_minor_units: input.amountMinorUnits,
          reference_type: input.referenceType,
          reference_id: input.referenceId,
        },
      });

      return { wallet: savedWallet, transaction: savedTxn };
    });
  }

  async debitWallet(input: DebitWalletInput): Promise<{
    wallet: CustomerWallet;
    transaction: WalletTransaction;
  }> {
    if (!input.amountMinorUnits || input.amountMinorUnits <= 0) {
      throw new BadRequestException('Amount must be greater than zero');
    }
    return this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(CustomerWallet, {
        where: {
          id: input.customerWalletId,
          organization_id: input.organization_id,
        },
      });
      if (!wallet) throw new NotFoundException('Wallet not found');
      if (wallet.status !== 'active') {
        throw new BadRequestException('Wallet is not active');
      }
      const balanceBefore = Number(wallet.balance_minor_units || 0);
      if (balanceBefore < input.amountMinorUnits) {
        throw new BadRequestException('Insufficient wallet balance');
      }

      wallet.balance_minor_units = balanceBefore - input.amountMinorUnits;
      wallet.lifetime_debited_minor_units =
        Number(wallet.lifetime_debited_minor_units || 0) +
        input.amountMinorUnits;
      wallet.updated_at = new Date();
      const savedWallet = await manager.save(CustomerWallet, wallet);

      const transaction = manager.create(WalletTransaction, {
        organization_id: input.organization_id,
        customer_wallet_id: wallet.id,
        type: 'debit',
        status: 'completed',
        amount_minor_units: -input.amountMinorUnits,
        balance_before_minor_units: balanceBefore,
        balance_after_minor_units: savedWallet.balance_minor_units,
        reference_type: input.referenceType || null,
        reference_id: input.referenceId || null,
        description: input.description || 'Wallet debited',
        metadata: input.metadata || {},
        created_by: input.createdBy || null,
      });
      const savedTxn = await manager.save(WalletTransaction, transaction);

      await this.auditService.log({
        organization_id: input.organization_id,
        actor_user_id: input.createdBy,
        action: 'wallet.debited',
        resource_type: 'customer_wallet',
        resource_id: wallet.id,
        metadata: {
          amount_minor_units: input.amountMinorUnits,
          reference_type: input.referenceType,
          reference_id: input.referenceId,
        },
      });

      return { wallet: savedWallet, transaction: savedTxn };
    });
  }

  async getWallet(
    organizationId: string,
    walletId: string,
  ): Promise<CustomerWallet> {
    const wallet = await this.walletRepo.findOne({
      where: { id: walletId, organization_id: organizationId },
    });
    if (!wallet) throw new NotFoundException('Wallet not found');
    return wallet;
  }

  async listTransactions(
    organizationId: string,
    walletId: string,
    page = 1,
    limit = 20,
  ): Promise<{
    transactions: WalletTransaction[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const [items, total] = await this.txnRepo.findAndCount({
      where: {
        organization_id: organizationId,
        customer_wallet_id: walletId,
      },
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
}
