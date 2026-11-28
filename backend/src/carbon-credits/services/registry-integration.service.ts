import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RegistryAccountEntity, RegistryType, AccountStatus } from '../entities/registry-account.entity';
import { CarbonProjectEntity } from '../entities/carbon-project.entity';
import { CarbonCreditEntity, CreditStatus } from '../entities/carbon-credit.entity';
import { CarbonTransactionEntity, TransactionType, TransactionStatus } from '../entities/carbon-transaction.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface RegistryConfig {
  type: RegistryType;
  baseUrl: string;
  apiVersion: string;
  endpoints: {
    projects: string;
    credits: string;
    transactions: string;
    accounts: string;
    transfers: string;
    retirements: string;
  };
  auth: {
    type: 'api_key' | 'oauth2' | 'basic';
    tokenUrl?: string;
    scope?: string;
  };
  rateLimit: { requests: number; windowMs: number };
}

@Injectable()
export class RegistryIntegrationService {
  private readonly logger = new Logger(RegistryIntegrationService.name);
  private registryConfigs: Map<RegistryType, RegistryConfig> = new Map();
  private httpClients: Map<RegistryType, any> = new Map(); // In reality, use HttpService

  constructor(
    @InjectRepository(RegistryAccountEntity)
    private readonly accountRepo: Repository<RegistryAccountEntity>,
    @InjectRepository(CarbonProjectEntity)
    private readonly projectRepo: Repository<CarbonProjectEntity>,
    @InjectRepository(CarbonCreditEntity)
    private readonly creditRepo: Repository<CarbonCreditEntity>,
    @InjectRepository(CarbonTransactionEntity)
    private readonly transactionRepo: Repository<CarbonTransactionEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.initializeRegistryConfigs();
  }

  private initializeRegistryConfigs(): void {
    this.registryConfigs.set(RegistryType.VCS, {
      type: RegistryType.VCS,
      baseUrl: 'https://registry.verra.org/api',
      apiVersion: 'v1',
      endpoints: {
        projects: '/projects',
        credits: '/credits',
        transactions: '/transactions',
        accounts: '/accounts',
        transfers: '/transfers',
        retirements: '/retirements',
      },
      auth: { type: 'api_key' },
      rateLimit: { requests: 100, windowMs: 60000 },
    });

    this.registryConfigs.set(RegistryType.GOLD_STANDARD, {
      type: RegistryType.GOLD_STANDARD,
      baseUrl: 'https://registry.goldstandard.org/api',
      apiVersion: 'v1',
      endpoints: {
        projects: '/projects',
        credits: '/credits',
        transactions: '/transactions',
        accounts: '/accounts',
        transfers: '/transfers',
        retirements: '/retirements',
      },
      auth: { type: 'api_key' },
      rateLimit: { requests: 50, windowMs: 60000 },
    });

    this.registryConfigs.set(RegistryType.CAR, {
      type: RegistryType.CAR,
      baseUrl: 'https://thereserve.apx.com/api',
      apiVersion: 'v1',
      endpoints: {
        projects: '/projects',
        credits: '/credits',
        transactions: '/transactions',
        accounts: '/accounts',
        transfers: '/transfers',
        retirements: '/retirements',
      },
      auth: { type: 'oauth2', tokenUrl: 'https://thereserve.apx.com/oauth/token' },
      rateLimit: { requests: 30, windowMs: 60000 },
    });

    this.registryConfigs.set(RegistryType.ACR, {
      type: RegistryType.ACR,
      baseUrl: 'https://acr2.apx.com/api',
      apiVersion: 'v1',
      endpoints: {
        projects: '/projects',
        credits: '/credits',
        transactions: '/transactions',
        accounts: '/accounts',
        transfers: '/transfers',
        retirements: '/retirements',
      },
      auth: { type: 'oauth2', tokenUrl: 'https://acr2.apx.com/oauth/token' },
      rateLimit: { requests: 30, windowMs: 60000 },
    });
  }

  async registerAccount(data: {
    organizationId: string;
    registry: RegistryType;
    accountId: string;
    accountName: string;
    accountHolderName?: string;
    accountHolderEmail?: string;
    apiKeyRef?: string;
    apiSecretRef?: string;
  }): Promise<RegistryAccountEntity> {
    const config = this.registryConfigs.get(data.registry);
    if (!config) throw new Error(`Unsupported registry: ${data.registry}`);

    const account = this.accountRepo.create({
      organization_id: data.organizationId,
      registry: data.registry,
      account_id: data.accountId,
      account_name: data.accountName,
      account_holder_name: data.accountHolderName,
      account_holder_email: data.accountHolderEmail,
      status: AccountStatus.PENDING_VERIFICATION,
      api_credentials: data.apiKeyRef ? {
        api_key_ref: data.apiKeyRef,
        api_secret_ref: data.apiSecretRef,
        endpoint: config.baseUrl,
        rate_limit_rps: config.rateLimit.requests,
      } : undefined,
      permissions: {
        can_transfer: true,
        can_retire: true,
        can_list: true,
        can_view_holdings: true,
        can_view_transactions: true,
      },
    });

    const saved = await this.accountRepo.save(account);

    // Attempt to verify connection
    this.verifyAccountConnection(saved.id).catch(err => {
      this.logger.error(`Account verification failed: ${err.message}`);
    });

    return saved;
  }

  async verifyAccountConnection(accountId: string): Promise<boolean> {
    const account = await this.accountRepo.findOne({ where: { id: accountId } });
    if (!account) throw new Error(`Account ${accountId} not found`);

    try {
      // In real implementation, make API call to registry
      // const response = await this.makeRequest(account, 'GET', '/accounts/me');

      // Simulate successful verification
      account.status = AccountStatus.ACTIVE;
      account.last_sync_at = new Date();
      await this.accountRepo.save(account);

      this.eventEmitter.emit('carbon.registry.account_verified', {
        accountId: account.id,
        registry: account.registry,
      });

      return true;
    } catch (error) {
      account.status = AccountStatus.SUSPENDED;
      account.last_sync_error = error.message;
      account.sync_failure_count++;
      await this.accountRepo.save(account);

      this.eventEmitter.emit('carbon.registry.account_verification_failed', {
        accountId: account.id,
        error: error.message,
      });

      return false;
    }
  }

  async syncAccountHoldings(accountId: string): Promise<{
    synced: number;
    errors: number;
  }> {
    const account = await this.accountRepo.findOne({ where: { id: accountId } });
    if (!account) throw new Error(`Account ${accountId} not found`);

    if (account.status !== AccountStatus.ACTIVE) {
      throw new Error(`Account ${accountId} is not active`);
    }

    try {
      // In real implementation, fetch holdings from registry API
      // const holdings = await this.makeRequest(account, 'GET', '/holdings');

      // Simulate holdings
      const mockHoldings = [
        {
          project_id: 'VCS-1234',
          vintage: 2023,
          quantity_tco2e: 1000,
          status: 'held' as const,
          last_updated: new Date(),
        },
      ];

      account.holdings = mockHoldings;
      account.last_sync_at = new Date();
      account.last_sync_error = null;
      account.sync_failure_count = 0;
      await this.accountRepo.save(account);

      this.eventEmitter.emit('carbon.registry.holdings_synced', {
        accountId: account.id,
        count: mockHoldings.length,
      });

      return { synced: mockHoldings.length, errors: 0 };
    } catch (error) {
      account.last_sync_error = error.message;
      account.sync_failure_count++;
      await this.accountRepo.save(account);

      this.eventEmitter.emit('carbon.registry.sync_failed', {
        accountId: account.id,
        error: error.message,
      });

      return { synced: 0, errors: 1 };
    }
  }

  async transferCredits(data: {
    fromAccountId: string;
    toAccountId: string;
    creditIds: string[];
    quantityTco2e: number;
    reason?: string;
  }): Promise<CarbonTransactionEntity> {
    const fromAccount = await this.accountRepo.findOne({ where: { id: data.fromAccountId } });
    const toAccount = await this.accountRepo.findOne({ where: { id: data.toAccountId } });

    if (!fromAccount || !toAccount) throw new Error('Account not found');
    if (fromAccount.registry !== toAccount.registry) {
      throw new Error('Cross-registry transfers not supported directly');
    }

    // In real implementation, call registry transfer API
    // const result = await this.makeRequest(fromAccount, 'POST', '/transfers', { ... });

    const transaction = this.transactionRepo.create({
      organization_id: fromAccount.organization_id,
      counterparty_id: toAccount.organization_id,
      type: TransactionType.TRANSFER,
      status: TransactionStatus.CONFIRMED,
      quantity_tco2e: data.quantityTco2e,
      price_per_tonne_usd: 0,
      total_value_usd: 0,
      settlement_type: 'immediate' as any,
      registry_details: {
        from_account: fromAccount.account_id,
        to_account: toAccount.account_id,
        registry: fromAccount.registry,
        transfer_type: 'account_to_account',
      },
      payment_details: {
        method: 'platform_balance',
        reference: `transfer_${Date.now()}`,
        status: 'completed',
        fees_usd: 0,
      },
      fees: {
        platform_fee_usd: 0,
        registry_fee_usd: 0,
        broker_fee_usd: 0,
        total_fees_usd: 0,
      },
    });

    const saved = await this.transactionRepo.save(transaction);

    // Update credit statuses
    await this.creditRepo
      .createQueryBuilder()
      .update(CarbonCreditEntity)
      .set({ status: CreditStatus.TRANSFERRING })
      .where('id IN (:...ids)', { ids: data.creditIds })
      .execute();

    // Simulate completion
    setTimeout(async () => {
      await this.creditRepo
        .createQueryBuilder()
        .update(CarbonCreditEntity)
        .set({ status: CreditStatus.HELD, owner_account_id: data.toAccountId })
        .where('id IN (:...ids)', { ids: data.creditIds })
        .execute();

      transaction.status = TransactionStatus.SETTLED;
      transaction.settled_at = new Date();
      await this.transactionRepo.save(transaction);
    }, 5000);

    this.eventEmitter.emit('carbon.credits.transferred', {
      transactionId: saved.id,
      fromAccount: fromAccount.id,
      toAccount: toAccount.id,
      quantity: data.quantityTco2e,
    });

    return saved;
  }

  async retireCredits(data: {
    accountId: string;
    creditIds: string[];
    quantityTco2e: number;
    beneficiaryName: string;
    beneficiaryType: string;
    purpose: string;
    publicMessage?: string;
  }): Promise<CarbonTransactionEntity> {
    const account = await this.accountRepo.findOne({ where: { id: data.accountId } });
    if (!account) throw new Error(`Account ${data.accountId} not found`);

    // In real implementation, call registry retirement API
    // const result = await this.makeRequest(account, 'POST', '/retirements', { ... });

    const transaction = this.transactionRepo.create({
      organization_id: account.organization_id,
      type: TransactionType.RETIREMENT,
      status: TransactionStatus.CONFIRMED,
      quantity_tco2e: data.quantityTco2e,
      price_per_tonne_usd: 0,
      total_value_usd: 0,
      settlement_type: 'immediate' as any,
      registry_details: {
        from_account: account.account_id,
        to_account: 'retirement',
        registry: account.registry,
        transfer_type: 'retirement',
      },
      payment_details: {
        method: 'platform_balance',
        reference: `retirement_${Date.now()}`,
        status: 'completed',
        fees_usd: 0,
      },
      fees: {
        platform_fee_usd: 0,
        registry_fee_usd: 0,
        broker_fee_usd: 0,
        total_fees_usd: 0,
      },
    });

    const saved = await this.transactionRepo.save(transaction);

    // Update credit statuses
    await this.creditRepo
      .createQueryBuilder()
      .update(CarbonCreditEntity)
      .set({ status: CreditStatus.RETIRED })
      .where('id IN (:...ids)', { ids: data.creditIds })
      .execute();

    this.eventEmitter.emit('carbon.credits.retired', {
      transactionId: saved.id,
      accountId: account.id,
      quantity: data.quantityTco2e,
      beneficiary: data.beneficiaryName,
    });

    return saved;
  }

  async getAccountHoldings(accountId: string): Promise<RegistryAccountEntity['holdings']> {
    const account = await this.accountRepo.findOne({ where: { id: accountId } });
    return account?.holdings || [];
  }

  async getAccounts(organizationId: string, registry?: RegistryType): Promise<RegistryAccountEntity[]> {
    const query = this.accountRepo.createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId: organizationId });

    if (registry) {
      query.andWhere('a.registry = :registry', { registry });
    }

    return query.orderBy('a.created_at', 'DESC').getMany();
  }

  async getProjectsFromRegistry(registry: RegistryType, filters?: {
    country?: string;
    type?: string;
    status?: string;
  }): Promise<any[]> {
    throw new ServiceUnavailableException(`Project listing is not configured for registry ${registry}`);
  }

  private async makeRequest(
    account: RegistryAccountEntity,
    method: string,
    endpoint: string,
    data?: any
  ): Promise<any> {
    throw new ServiceUnavailableException(
      `Registry API integration is not configured for ${account.registry}; credentials and an adapter are required`,
    );
  }
}
