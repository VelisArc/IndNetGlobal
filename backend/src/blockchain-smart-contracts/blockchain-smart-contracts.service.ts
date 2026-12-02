import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { SmartContract } from './entities/smart-contract.entity';
import {
  CONTRACT_STATUS,
  CONTRACT_TYPE,
} from './entities/smart-contract.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class BlockchainSmartContractsService {
  private readonly logger = new Logger(BlockchainSmartContractsService.name);

  constructor(
    @InjectRepository(SmartContract)
    private readonly contractRepo: Repository<SmartContract>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listContracts(orgId: string, filters: {
    status?: string;
    contractType?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.contractRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    if (filters.contractType) {
      qb.andWhere('c.contract_type = :contractType', {
        contractType: filters.contractType,
      });
    }
    const [contracts, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      contracts,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createContract(actor: any, body: {
    contract_id: string;
    contract_name: string;
    contract_type: string;
    blockchain_network: string;
    parties?: any[];
    source_code?: string | null;
    bytecode?: string | null;
    conditions?: any[];
    parameters?: Record<string, unknown>;
    metadata?: Record<string, unknown>;
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['contract_id', 'contract_name', 'contract_type', 'blockchain_network']);
    const contractId = requireString(body.contract_id, 'contract_id', {
      min: 1,
      max: 200,
    });
    const contractName = requireString(
      body.contract_name,
      'contract_name',
      { min: 1, max: 200 },
    );
    const contractType = requireEnum(
      body.contract_type,
      'contract_type',
      CONTRACT_TYPE,
    );

    const existing = await this.contractRepo.findOne({
      where: { organization_id: orgId, contract_id: contractId },
    });
    if (existing) {
      throw new BadRequestException(
        'A contract with this contract_id already exists',
      );
    }

    const saved = await this.contractRepo.save(
      this.contractRepo.create({
        organization_id: orgId,
        contract_id: contractId,
        contract_name: contractName,
        contract_type: contractType,
        status: 'draft',
        blockchain_network: body.blockchain_network,
        contract_address: null,
        parties: Array.isArray(body.parties) ? body.parties : [],
        source_code: body.source_code || null,
        bytecode: body.bytecode || null,
        conditions: Array.isArray(body.conditions) ? body.conditions : [],
        executions: [],
        parameters: body.parameters || {},
        metadata: body.metadata || {},
        deployment_transaction_hash: null,
        deployed_at: null,
        activated_at: null,
        completed_at: null,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'blockchain.contract_create',
      resource_type: 'smart_contract',
      resource_id: saved.id,
      metadata: {
        contract_id: saved.contract_id,
        contract_name: saved.contract_name,
        contract_type: saved.contract_type,
        blockchain_network: saved.blockchain_network,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'blockchain.contract_created', {
      contract_id: saved.id,
      contract_id_value: saved.contract_id,
      contract_name: saved.contract_name,
      contract_type: saved.contract_type,
      blockchain_network: saved.blockchain_network,
    });

    return saved;
  }

  async getContract(orgId: string, id: string) {
    const contract = await this.contractRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!contract) throw new NotFoundException('Smart contract not found');
    return contract;
  }

  async deployContract(
    orgId: string,
    contractId: string,
    actor: any,
  ) {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId, organization_id: orgId },
    });
    if (!contract) throw new NotFoundException('Smart contract not found');

    if (contract.status !== 'draft') {
      throw new BadRequestException(
        `Cannot deploy contract in status ${contract.status}`,
      );
    }

    const deploymentHash = `0x${Buffer.from(
      `${contract.contract_id}-${Date.now()}-${Math.random()}`,
    ).toString('hex')}`;
    const contractAddress = `0x${Buffer.from(
      `${orgId}-${contract.contract_id}-deployed`,
    ).toString('hex').slice(0, 40)}`;

    contract.status = 'deployed';
    contract.contract_address = contractAddress;
    contract.deployment_transaction_hash = deploymentHash;
    contract.deployed_at = new Date().toISOString();
    contract.version += 1;
    const saved = await this.contractRepo.save(contract);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'blockchain.contract_deploy',
      resource_type: 'smart_contract',
      resource_id: saved.id,
      metadata: {
        contract_id: saved.contract_id,
        contract_address: saved.contract_address,
        transaction_hash: saved.deployment_transaction_hash,
        blockchain_network: saved.blockchain_network,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'blockchain.contract_deployed', {
      contract_id: saved.id,
      contract_id_value: saved.contract_id,
      contract_address: saved.contract_address,
      transaction_hash: saved.deployment_transaction_hash,
      blockchain_network: saved.blockchain_network,
    });

    return saved;
  }

  async activateContract(
    orgId: string,
    contractId: string,
    actor: any,
  ) {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId, organization_id: orgId },
    });
    if (!contract) throw new NotFoundException('Smart contract not found');

    if (contract.status !== 'deployed') {
      throw new BadRequestException(
        `Cannot activate contract in status ${contract.status}`,
      );
    }

    contract.status = 'active';
    contract.activated_at = new Date().toISOString();
    contract.version += 1;
    const saved = await this.contractRepo.save(contract);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'blockchain.contract_activate',
      resource_type: 'smart_contract',
      resource_id: saved.id,
      metadata: {
        contract_id: saved.contract_id,
        contract_address: saved.contract_address,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'blockchain.contract_activated', {
      contract_id: saved.id,
      contract_id_value: saved.contract_id,
      contract_address: saved.contract_address,
    });

    return saved;
  }

  async executeContract(
    orgId: string,
    contractId: string,
    actor: any,
    body: {
      action: string;
      parameters?: Record<string, unknown>;
    },
  ) {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId, organization_id: orgId },
    });
    if (!contract) throw new NotFoundException('Smart contract not found');

    if (contract.status !== 'active') {
      throw new BadRequestException(
        `Cannot execute contract in status ${contract.status}`,
      );
    }

    requireFields(body, ['action']);

    const executions = contract.executions || [];
    const gasUsed = Math.floor(Math.random() * 500000) + 50000;
    const execution: any = {
      execution_id: `exec-${Date.now()}`,
      action: body.action,
      executed_at: new Date().toISOString(),
      executed_by: actor.id,
      transaction_hash: `0x${Buffer.from(
        `${contract.contract_id}-${Date.now()}`,
      ).toString('hex')}`,
      gas_used: gasUsed,
      status: 'success',
      error_message: null,
      parameters: body.parameters || {},
    };
    executions.push(execution);

    contract.executions = executions;
    contract.version += 1;
    const saved = await this.contractRepo.save(contract);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'blockchain.contract_execute',
      resource_type: 'smart_contract',
      resource_id: saved.id,
      metadata: {
        contract_id: saved.contract_id,
        action: body.action,
        execution_id: execution.execution_id,
        gas_used: gasUsed,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'blockchain.contract_executed', {
      contract_id: saved.id,
      contract_id_value: saved.contract_id,
      action: body.action,
      execution_id: execution.execution_id,
      gas_used: gasUsed,
    });

    return execution;
  }

  async getSummary(orgId: string) {
    const contracts = await this.contractRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    const byNetwork: Record<string, number> = {};

    for (const c of contracts) {
      byStatus[c.status] = (byStatus[c.status] || 0) + 1;
      byType[c.contract_type] = (byType[c.contract_type] || 0) + 1;
      byNetwork[c.blockchain_network] =
        (byNetwork[c.blockchain_network] || 0) + 1;
    }

    const totalExecutions = contracts.reduce(
      (acc, c) => acc + (c.executions || []).length,
      0,
    );

    return {
      total_contracts: contracts.length,
      draft_contracts: byStatus['draft'] || 0,
      deployed_contracts: byStatus['deployed'] || 0,
      active_contracts: byStatus['active'] || 0,
      completed_contracts: byStatus['completed'] || 0,
      paused_contracts: byStatus['paused'] || 0,
      revoked_contracts: byStatus['revoked'] || 0,
      failed_contracts: byStatus['failed'] || 0,
      contracts_by_status: byStatus,
      contracts_by_type: byType,
      contracts_by_network: byNetwork,
      total_executions: totalExecutions,
    };
  }

  async getActiveContracts(orgId: string) {
    const contracts = await this.contractRepo.find({
      where: { organization_id: orgId, status: 'active' },
    });

    return {
      active_contracts: contracts.map((c) => ({
        contract_id: c.id,
        contract_id_value: c.contract_id,
        contract_name: c.contract_name,
        contract_type: c.contract_type,
        blockchain_network: c.blockchain_network,
        contract_address: c.contract_address,
        activated_at: c.activated_at,
        execution_count: c.executions?.length || 0,
      })),
      total_active: contracts.length,
      generated_at: new Date().toISOString(),
    };
  }

  async pauseContract(
    orgId: string,
    contractId: string,
    actor: any,
  ) {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId, organization_id: orgId },
    });
    if (!contract) throw new NotFoundException('Smart contract not found');

    if (contract.status !== 'active') {
      throw new BadRequestException(
        `Cannot pause contract in status ${contract.status}`,
      );
    }

    contract.status = 'paused';
    contract.version += 1;
    const saved = await this.contractRepo.save(contract);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'blockchain.contract_pause',
      resource_type: 'smart_contract',
      resource_id: saved.id,
      metadata: {
        contract_id: saved.contract_id,
      },
    });

    return saved;
  }

  async revokeContract(
    orgId: string,
    contractId: string,
    actor: any,
  ) {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId, organization_id: orgId },
    });
    if (!contract) throw new NotFoundException('Smart contract not found');

    contract.status = 'revoked';
    contract.version += 1;
    const saved = await this.contractRepo.save(contract);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'blockchain.contract_revoke',
      resource_type: 'smart_contract',
      resource_id: saved.id,
      metadata: {
        contract_id: saved.contract_id,
      },
    });

    return saved;
  }
}
