import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SmartContract,
  ContractAudit,
  ContractStatus,
  AuditStatus,
  ContractRiskLevel,
} from '../entities';
import {
  CreateContractDto,
  UpdateContractDto,
  ListContractsDto,
  ContractResponseDto,
} from '../dto';

@Injectable()
export class SmartContractIntelligenceService {
  private readonly logger = new Logger(SmartContractIntelligenceService.name);

  constructor(
    @InjectRepository(SmartContract)
    private readonly contractRepository: Repository<SmartContract>,
    @InjectRepository(ContractAudit)
    private readonly auditRepository: Repository<ContractAudit>,
  ) {}

  async createContract(
    dto: CreateContractDto,
    organizationId: string,
    userId: string,
  ): Promise<ContractResponseDto> {
    const contract = this.contractRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? ContractStatus.DRAFT,
      audit_status: dto.audit_status ?? AuditStatus.PENDING,
      risk_level: dto.risk_level ?? ContractRiskLevel.MEDIUM,
      constructor_args: dto.constructor_args ?? {},
      functions: dto.functions ?? [],
      events: dto.events ?? [],
      audit_findings: {},
      audit_report: {},
      total_transactions: 0,
      total_value_locked: 0,
      tags: dto.tags ?? [],
    });
    const saved = await this.contractRepository.save(contract);
    return this.toResponse(saved);
  }

  async listContracts(
    dto: ListContractsDto,
    organizationId: string,
  ): Promise<{ data: ContractResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.contractRepository
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(c.contract_name ILIKE :search OR c.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.contract_type) {
      qb.andWhere('c.contract_type = :type', { type: dto.contract_type });
    }
    if (dto.status) {
      qb.andWhere('c.status = :status', { status: dto.status });
    }

    qb.orderBy('c.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getContract(
    id: string,
    organizationId: string,
  ): Promise<ContractResponseDto> {
    const contract = await this.contractRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!contract) {
      throw new NotFoundException('Smart contract not found');
    }
    return this.toResponse(contract);
  }

  async updateContract(
    id: string,
    dto: UpdateContractDto,
    organizationId: string,
  ): Promise<ContractResponseDto> {
    const contract = await this.contractRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!contract) {
      throw new NotFoundException('Smart contract not found');
    }
    Object.assign(contract, dto);
    const saved = await this.contractRepository.save(contract);
    return this.toResponse(saved);
  }

  async deleteContract(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const contract = await this.contractRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!contract) {
      throw new NotFoundException('Smart contract not found');
    }
    await this.contractRepository.remove(contract);
  }

  async deployContract(
    id: string,
    organizationId: string,
    contractAddress: string,
    transactionHash: string,
    blockNumber: string,
  ): Promise<any> {
    const contract = await this.contractRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!contract) {
      throw new NotFoundException('Smart contract not found');
    }
    if (contract.status !== ContractStatus.DRAFT) {
      throw new BadRequestException('Only draft contracts can be deployed');
    }

    contract.status = ContractStatus.DEPLOYED;
    contract.contract_address = contractAddress;
    contract.transaction_hash = transactionHash;
    contract.block_number = blockNumber;
    contract.deployed_at = new Date();
    const saved = await this.contractRepository.save(contract);

    return {
      contractId: saved.id,
      status: saved.status,
      contract_address: saved.contract_address,
      transaction_hash: saved.transaction_hash,
      deployed_at: saved.deployed_at,
    };
  }

  async verifyContract(
    id: string,
    organizationId: string,
    sourceCode: string,
    abi: string,
  ): Promise<any> {
    const contract = await this.contractRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!contract) {
      throw new NotFoundException('Smart contract not found');
    }

    contract.source_code = sourceCode;
    contract.abi = abi;
    contract.status = ContractStatus.VERIFIED;
    contract.verified_at = new Date();
    const saved = await this.contractRepository.save(contract);

    return {
      contractId: saved.id,
      status: saved.status,
      verified_at: saved.verified_at,
    };
  }

  async requestAudit(
    id: string,
    organizationId: string,
    auditorId: string,
    auditTitle: string,
    description: string,
  ): Promise<any> {
    const contract = await this.contractRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!contract) {
      throw new NotFoundException('Smart contract not found');
    }

    const audit = this.auditRepository.create({
      organization_id: organizationId,
      contract_id: id,
      auditor_id: auditorId,
      audit_title: auditTitle,
      description,
      audit_status: AuditStatus.PENDING,
      findings: [],
      critical_findings: 0,
      high_findings: 0,
      medium_findings: 0,
      low_findings: 0,
      informational_findings: 0,
      recommendations: {},
      security_score: 0,
    });
    const savedAudit = await this.auditRepository.save(audit);

    contract.audit_status = AuditStatus.PENDING;
    await this.contractRepository.save(contract);

    return {
      auditId: savedAudit.id,
      contractId: id,
      audit_status: savedAudit.audit_status,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const contracts = await this.contractRepository.find({
      where: { organization_id: organizationId },
    });
    const audits = await this.auditRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_contracts: contracts.length,
      deployed_contracts: contracts.filter(
        (c) => c.status === ContractStatus.DEPLOYED,
      ).length,
      verified_contracts: contracts.filter(
        (c) => c.status === ContractStatus.VERIFIED,
      ).length,
      by_status: contracts.reduce((acc, c) => {
        acc[c.status] = (acc[c.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: contracts.reduce((acc, c) => {
        acc[c.contract_type] = (acc[c.contract_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_audit_status: contracts.reduce((acc, c) => {
        acc[c.audit_status] = (acc[c.audit_status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_risk_level: contracts.reduce((acc, c) => {
        acc[c.risk_level] = (acc[c.risk_level] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_audits: audits.length,
      total_transactions: contracts.reduce(
        (s, c) => s + c.total_transactions,
        0,
      ),
      total_value_locked: contracts.reduce(
        (s, c) => s + Number(c.total_value_locked || 0),
        0,
      ),
      avg_security_score:
        audits.length > 0
          ? Math.round(
              (audits.reduce((s, a) => s + a.security_score, 0) /
                audits.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(contract: SmartContract): ContractResponseDto {
    return {
      id: contract.id,
      organization_id: contract.organization_id,
      created_by_id: contract.created_by_id,
      contract_name: contract.contract_name,
      description: contract.description,
      contract_type: contract.contract_type,
      status: contract.status,
      blockchain_network: contract.blockchain_network,
      contract_address: contract.contract_address,
      transaction_hash: contract.transaction_hash,
      block_number: contract.block_number,
      source_code: contract.source_code,
      bytecode: contract.bytecode,
      abi: contract.abi,
      constructor_args: contract.constructor_args,
      functions: contract.functions,
      events: contract.events,
      audit_status: contract.audit_status,
      risk_level: contract.risk_level,
      audit_findings: contract.audit_findings,
      audit_report: contract.audit_report,
      total_transactions: contract.total_transactions,
      total_value_locked: contract.total_value_locked,
      deployed_at: contract.deployed_at,
      verified_at: contract.verified_at,
      owner_address: contract.owner_address,
      admin_address: contract.admin_address,
      tags: contract.tags,
      documentation_url: contract.documentation_url,
      explorer_url: contract.explorer_url,
      created_at: contract.created_at,
      updated_at: contract.updated_at,
    };
  }
}
