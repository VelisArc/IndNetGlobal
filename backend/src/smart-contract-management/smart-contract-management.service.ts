import {
  Injectable,
  Inject,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { SmartContract, ContractStatus } from './entities/smart-contract.entity';
import { ContractDeployment, DeploymentStatus, Network } from './entities/contract-deployment.entity';
import { ContractExecution, ExecutionStatus } from './entities/contract-execution.entity';
import { ContractAudit, AuditStatus, AuditSeverity } from './entities/contract-audit.entity';

export interface ContractSummary {
  total_contracts: number;
  by_status: Record<ContractStatus, number>;
  deployed_contracts: number;
  active_contracts: number;
  failed_contracts: number;
}

export interface DeploymentSummary {
  total_deployments: number;
  by_status: Record<DeploymentStatus, number>;
  by_network: Record<Network, number>;
  verified_deployments: number;
  failed_deployments: number;
}

export interface ExecutionSummary {
  total_executions: number;
  by_status: Record<ExecutionStatus, number>;
  successful_executions: number;
  failed_executions: number;
}

export interface AuditSummary {
  total_audits: number;
  by_status: Record<AuditStatus, number>;
  critical_findings: number;
  high_findings: number;
}

@Injectable()
export class SmartContractManagementService {
  private readonly logger = new Logger(SmartContractManagementService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(SmartContract)
    private readonly contractRepo: Repository<SmartContract>,
    @InjectRepository(ContractDeployment)
    private readonly deploymentRepo: Repository<ContractDeployment>,
    @InjectRepository(ContractExecution)
    private readonly executionRepo: Repository<ContractExecution>,
    @InjectRepository(ContractAudit)
    private readonly auditRepo: Repository<ContractAudit>,
    private readonly audit: AuditService,
    @Inject(WebhooksService) private readonly webhooks?: WebhooksService,
  ) {}

  private async log(
    orgId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`SCM audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    orgId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch (error) {
      this.logger.warn(`SCM event ${topic} failed: ${String(error)}`);
    }
  }

  // ============================================================
  // Smart Contracts
  // ============================================================

  async createContract(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<SmartContract> {
    const existing = await this.contractRepo.findOne({
      where: { contract_code: dto.contract_code, organization_id: orgId, is_active: true },
    });
    if (existing) {
      throw new ConflictException(`Contract code ${dto.contract_code} already exists`);
    }

    const contract = this.contractRepo.create({
      organization_id: orgId,
      name: dto.name,
      description: dto.description || null,
      contract_code: dto.contract_code,
      contract_type: dto.contract_type,
      language: dto.language,
      source_code: dto.source_code,
      compiler_version: dto.compiler_version || null,
      constructor_args: dto.constructor_args || {},
      network: dto.network || null,
      parties: dto.parties || [],
      metadata: dto.metadata || {},
      tags: dto.tags || [],
      status: ContractStatus.DRAFT,
      created_by: actorId || '',
      created_by_name: '',
    } as any);

    const saved: SmartContract = await this.contractRepo.save(contract);
    await this.log(orgId, actorId, 'scm.contract.created', 'scm_smart_contract', saved.id, {
      contract_code: saved.contract_code,
      type: saved.contract_type,
    });
    await this.emit(orgId, 'scm.contract.created', {
      contract_id: saved.id,
      contract_code: saved.contract_code,
      status: saved.status,
    });
    return saved;
  }

  async listContracts(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: ContractStatus;
      contract_type?: string;
      language?: string;
      network?: string;
      search?: string;
      tag?: string;
      is_active?: boolean;
    },
  ): Promise<{ contracts: SmartContract[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.contractRepo.createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('c.status = :status', { status: query.status });
    if (query.contract_type) {
      qb.andWhere('c.contract_type = :type', { type: query.contract_type });
    }
    if (query.language) qb.andWhere('c.language = :language', { language: query.language });
    if (query.network) qb.andWhere('c.network = :network', { network: query.network });
    if (query.tag) qb.andWhere('c.tags @> :tag', { tag: JSON.stringify([query.tag]) });
    if (query.is_active !== undefined) {
      qb.andWhere('c.is_active = :isActive', { isActive: query.is_active });
    }
    if (query.search) {
      qb.andWhere('(c.name ILIKE :search OR c.contract_code ILIKE :search OR c.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { contracts: items, total };
  }

  async getContract(orgId: string, id: string): Promise<SmartContract> {
    const contract = await this.contractRepo.findOne({
      where: { id, organization_id: orgId, is_active: true },
    });
    if (!contract) throw new NotFoundException('Smart contract not found');
    return contract;
  }

  async updateContract(
    orgId: string,
    id: string,
    dto: any,
    actorId?: string,
  ): Promise<SmartContract> {
    const contract = await this.getContract(orgId, id);

    const allowed = [
      'name', 'description', 'source_code', 'compiler_version', 'constructor_args',
      'network', 'parties', 'metadata', 'tags',
    ];
    for (const key of allowed) {
      if (dto[key] !== undefined) {
        (contract as any)[key] = dto[key];
      }
    }

    const saved = await this.contractRepo.save(contract);
    await this.log(orgId, actorId, 'scm.contract.updated', 'scm_smart_contract', id, {
      changes: Object.keys(dto),
    });
    return saved;
  }

  async deleteContract(orgId: string, id: string, actorId?: string): Promise<{ deleted: boolean }> {
    const contract = await this.getContract(orgId, id);
    contract.isActive = false;
    await this.contractRepo.save(contract);
    await this.log(orgId, actorId, 'scm.contract.deleted', 'scm_smart_contract', id, {
      contract_code: contract.contract_code,
    });
    return { deleted: true };
  }

  async getContractSummary(orgId: string): Promise<ContractSummary> {
    const contracts = await this.contractRepo.find({
      where: { organization_id: orgId, is_active: true },
    });

    const byStatus: Record<ContractStatus, number> = {
      draft: 0,
      pending_deployment: 0,
      deployed: 0,
      active: 0,
      paused: 0,
      completed: 0,
      terminated: 0,
      failed: 0,
    };

    let deployedCount = 0;
    let activeCount = 0;
    let failedCount = 0;

    for (const c of contracts) {
      byStatus[c.status] = (byStatus[c.status] || 0) + 1;
      if (c.status === ContractStatus.DEPLOYED || c.status === ContractStatus.ACTIVE) deployedCount++;
      if (c.status === ContractStatus.ACTIVE) activeCount++;
      if (c.status === ContractStatus.FAILED) failedCount++;
    }

    return {
      total_contracts: contracts.length,
      by_status: byStatus,
      deployed_contracts: deployedCount,
      active_contracts: activeCount,
      failed_contracts: failedCount,
    };
  }

  async compileContract(orgId: string, id: string, actorId?: string): Promise<SmartContract> {
    const contract = await this.getContract(orgId, id);

    // Simulate compilation
    contract.compiledBytecode = `0x${Buffer.from(contract.source_code).toString('hex')}`;
    contract.abi = JSON.stringify([
      { type: 'function', name: 'execute', inputs: [], outputs: [] },
      { type: 'event', name: 'Executed', inputs: [] },
    ]);
    contract.status = ContractStatus.PENDING_DEPLOYMENT;
    contract.compilerVersion = '0.8.20';

    const saved = await this.contractRepo.save(contract);
    await this.log(orgId, actorId, 'scm.contract.compiled', 'scm_smart_contract', id, {
      contract_code: contract.contract_code,
    });
    await this.emit(orgId, 'scm.contract.compiled', {
      contract_id: saved.id,
      contract_code: saved.contract_code,
      status: saved.status,
    });
    return saved;
  }

  // ============================================================
  // Contract Deployments
  // ============================================================

  async deployContract(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<ContractDeployment> {
    const contract = await this.getContract(orgId, dto.contract_id);

    const deployment = this.deploymentRepo.create({
      organization_id: orgId,
      contract_id: dto.contract_id,
      contract_name: contract.name,
      status: DeploymentStatus.PENDING,
      network: dto.network,
      deployer_address: dto.deployer_address || null,
      constructor_args: dto.constructor_args || {},
    } as any);

    const saved: ContractDeployment = await this.deploymentRepo.save(deployment);
    await this.log(orgId, actorId, 'scm.deployment.created', 'scm_contract_deployment', saved.id, {
      contract_id: dto.contract_id,
      network: dto.network,
    });
    await this.emit(orgId, 'scm.deployment.created', {
      deployment_id: saved.id,
      contract_id: dto.contract_id,
      status: saved.status,
    });
    return saved;
  }

  async listDeployments(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: DeploymentStatus;
      network?: Network;
      contract_id?: string;
      search?: string;
    },
  ): Promise<{ deployments: ContractDeployment[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.deploymentRepo.createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('d.status = :status', { status: query.status });
    if (query.network) qb.andWhere('d.network = :network', { network: query.network });
    if (query.contract_id) qb.andWhere('d.contract_id = :contractId', { contractId: query.contract_id });
    if (query.search) {
      qb.andWhere('(d.contract_name ILIKE :search)', { search: `%${query.search}%` });
    }

    const [items, total] = await qb
      .orderBy('d.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { deployments: items, total };
  }

  async getDeploymentSummary(orgId: string): Promise<DeploymentSummary> {
    const deployments = await this.deploymentRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<DeploymentStatus, number> = {
      pending: 0,
      deploying: 0,
      deployed: 0,
      failed: 0,
      verified: 0,
      reverted: 0,
    };
    const byNetwork: Record<Network, number> = {
      ethereum_mainnet: 0,
      ethereum_sepolia: 0,
      polygon_mainnet: 0,
      polygon_amoy: 0,
      bsc_mainnet: 0,
      bsc_testnet: 0,
      arbitrum_one: 0,
      arbitrum_sepolia: 0,
      optimism: 0,
      local: 0,
    };

    let verifiedCount = 0;
    let failedCount = 0;

    for (const d of deployments) {
      byStatus[d.status] = (byStatus[d.status] || 0) + 1;
      byNetwork[d.network] = (byNetwork[d.network] || 0) + 1;
      if (d.status === DeploymentStatus.VERIFIED) verifiedCount++;
      if (d.status === DeploymentStatus.FAILED) failedCount++;
    }

    return {
      total_deployments: deployments.length,
      by_status: byStatus,
      by_network: byNetwork,
      verified_deployments: verifiedCount,
      failed_deployments: failedCount,
    };
  }

  // ============================================================
  // Contract Executions
  // ============================================================

  async executeContract(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<ContractExecution> {
    const contract = await this.getContract(orgId, dto.contract_id);

    const execution = this.executionRepo.create({
      organization_id: orgId,
      contract_id: dto.contract_id,
      contract_name: contract.name,
      contract_address: contract.contractAddress,
      function_name: dto.function_name,
      function_args: dto.function_args || [],
      status: ExecutionStatus.PENDING,
      executed_by: actorId || null,
      events: [],
    } as any);

    const saved: ContractExecution = await this.executionRepo.save(execution);
    await this.log(orgId, actorId, 'scm.execution.created', 'scm_contract_execution', saved.id, {
      contract_id: dto.contract_id,
      function: dto.function_name,
    });
    await this.emit(orgId, 'scm.execution.created', {
      execution_id: saved.id,
      contract_id: dto.contract_id,
      function_name: saved.function_name,
      status: saved.status,
    });
    return saved;
  }

  async listExecutions(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: ExecutionStatus;
      contract_id?: string;
      function_name?: string;
      search?: string;
    },
  ): Promise<{ executions: ContractExecution[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.executionRepo.createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('e.status = :status', { status: query.status });
    if (query.contract_id) qb.andWhere('e.contract_id = :contractId', { contractId: query.contract_id });
    if (query.function_name) {
      qb.andWhere('e.function_name = :functionName', { functionName: query.function_name });
    }
    if (query.search) {
      qb.andWhere('(e.function_name ILIKE :search OR e.contract_name ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { executions: items, total };
  }

  async getExecutionSummary(orgId: string): Promise<ExecutionSummary> {
    const executions = await this.executionRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<ExecutionStatus, number> = {
      pending: 0,
      executing: 0,
      success: 0,
      failed: 0,
      reverted: 0,
      timeout: 0,
    };

    let successCount = 0;
    let failedCount = 0;

    for (const e of executions) {
      byStatus[e.status] = (byStatus[e.status] || 0) + 1;
      if (e.status === ExecutionStatus.SUCCESS) successCount++;
      if (e.status === ExecutionStatus.FAILED) failedCount++;
    }

    return {
      total_executions: executions.length,
      by_status: byStatus,
      successful_executions: successCount,
      failed_executions: failedCount,
    };
  }

  // ============================================================
  // Contract Audits
  // ============================================================

  async createAudit(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<ContractAudit> {
    const contract = await this.contractRepo.findOne({
      where: { id: dto.contract_id, organization_id: orgId, is_active: true },
    });
    if (!contract) throw new NotFoundException('Smart contract not found');

    const findings = dto.findings || [];
    const criticalCount = findings.filter((f: any) => f.severity === 'critical').length;
    const highCount = findings.filter((f: any) => f.severity === 'high').length;
    const mediumCount = findings.filter((f: any) => f.severity === 'medium').length;
    const lowCount = findings.filter((f: any) => f.severity === 'low').length;
    const infoCount = findings.filter((f: any) => f.severity === 'info').length;

    const audit = this.auditRepo.create({
      organization_id: orgId,
      contract_id: dto.contract_id,
      contract_name: contract.name,
      contract_address: contract.contractAddress,
      audit_type: dto.audit_type,
      status: AuditStatus.IN_PROGRESS,
      auditor: dto.auditor || null,
      summary: dto.summary || null,
      findings,
      critical_count: criticalCount,
      high_count: highCount,
      medium_count: mediumCount,
      low_count: lowCount,
      info_count: infoCount,
      report_url: dto.report_url || null,
      metadata: dto.metadata || {},
      started_at: new Date(),
    } as any);

    const saved: ContractAudit = await this.auditRepo.save(audit);
    await this.log(orgId, actorId, 'scm.audit.created', 'scm_contract_audit', saved.id, {
      contract_id: dto.contract_id,
      type: dto.audit_type,
      critical_findings: criticalCount,
    });
    await this.emit(orgId, 'scm.audit.created', {
      audit_id: saved.id,
      contract_id: dto.contract_id,
      status: saved.status,
    });
    return saved;
  }

  async listAudits(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: AuditStatus;
      audit_type?: string;
      contract_id?: string;
      auditor?: string;
      search?: string;
    },
  ): Promise<{ audits: ContractAudit[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.auditRepo.createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    if (query.audit_type) qb.andWhere('a.audit_type = :type', { type: query.audit_type });
    if (query.contract_id) qb.andWhere('a.contract_id = :contractId', { contractId: query.contract_id });
    if (query.auditor) qb.andWhere('a.auditor = :auditor', { auditor: query.auditor });
    if (query.search) {
      qb.andWhere('(a.contract_name ILIKE :search OR a.summary ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { audits: items, total };
  }

  async getAuditSummary(orgId: string): Promise<AuditSummary> {
    const audits = await this.auditRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<AuditStatus, number> = {
      pending: 0,
      in_progress: 0,
      completed: 0,
      failed: 0,
    };

    let criticalCount = 0;
    let highCount = 0;

    for (const a of audits) {
      byStatus[a.status] = (byStatus[a.status] || 0) + 1;
      criticalCount += a.critical_count;
      highCount += a.high_count;
    }

    return {
      total_audits: audits.length,
      by_status: byStatus,
      critical_findings: criticalCount,
      high_findings: highCount,
    };
  }

  async completeAudit(
    orgId: string,
    id: string,
    summary: string,
    actorId?: string,
  ): Promise<ContractAudit> {
    const audit = await this.auditRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!audit) throw new NotFoundException('Contract audit not found');

    audit.status = AuditStatus.COMPLETED;
    audit.summary = summary;
    audit.completed_at = new Date();

    const saved = await this.auditRepo.save(audit);
    await this.log(orgId, actorId, 'scm.audit.completed', 'scm_contract_audit', id, {
      summary,
    });
    return saved;
  }
}
