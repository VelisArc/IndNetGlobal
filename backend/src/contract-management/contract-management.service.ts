import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, QueryRunner, DeepPartial, In, Between, Like, ILike } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';

import {
  Contract,
  ContractType,
  ContractStatus,
  ContractRiskLevel,
  RenewalType,
} from './entities/contract.entity';
import { ContractVersion, VersionStatus } from './entities/contract-version.entity';
import { ContractApproval, ApprovalStatus, ApprovalLevel, ApprovalType } from './entities/contract-approval.entity';
import { ContractObligation, ObligationType, ObligationStatus, ObligationFrequency } from './entities/contract-obligation.entity';
import { ContractDocument, DocumentType, DocumentStatus } from './entities/contract-document.entity';
import { ContractSignature, SignatureType, SignatureStatus, SignatureProvider } from './entities/contract-signature.entity';
import { ContractAmendment, AmendmentStatus, AmendmentType } from './entities/contract-amendment.entity';
import { ContractMilestone, MilestoneStatus, MilestoneType } from './entities/contract-milestone.entity';
import { ContractLine, LineStatus } from './entities/contract-line.entity';

import {
  CreateContractDto,
  UpdateContractDto,
  ContractQueryDto,
} from './dto/contract.dto';
import {
  CreateContractVersionDto,
  UpdateContractVersionDto,
  ContractVersionQueryDto,
  CompareVersionsDto,
} from './dto/contract-version.dto';
import {
  CreateContractApprovalDto,
  UpdateContractApprovalDto,
  ContractApprovalQueryDto,
  SubmitApprovalDto,
} from './dto/contract-approval.dto';
import {
  CreateContractObligationDto,
  UpdateContractObligationDto,
  ContractObligationQueryDto,
  TrackObligationDto,
} from './dto/contract-obligation.dto';
import {
  CreateContractDocumentDto,
  UpdateContractDocumentDto,
  ContractDocumentQueryDto,
} from './dto/contract-document.dto';
import {
  CreateSignatureDto as CreateContractSignatureDto,
  UpdateContractSignatureDto,
  ContractSignatureQueryDto,
  InitiateSignatureDto,
} from './dto/contract-signature.dto';
import {
  CreateContractAmendmentDto,
  UpdateContractAmendmentDto,
  ContractAmendmentQueryDto,
} from './dto/contract-amendment.dto';
import {
  CreateContractMilestoneDto,
  UpdateContractMilestoneDto,
  ContractMilestoneQueryDto,
} from './dto/contract-milestone.dto';
import {
  CreateContractLineDto,
  UpdateContractLineDto,
  ContractLineQueryDto,
} from './dto/contract-line.dto';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Supplier } from '../srm/entities/supplier.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CacheService } from '../cache/cache.service';
import { AiMlService } from '../ai-ml/ai-ml.service';
import { SrmService } from '../srm/srm.service';
import { readFile } from 'fs/promises';
import {
  DOCUMENT_EXTENSIONS,
  decodeUploadFilename,
  removeFileQuietly,
  validateUploadedFile,
} from '../utils/upload-validation.util';
import { appConfig } from '../config/app.config';

export interface ContractStats {
  totalContracts: number;
  activeContracts: number;
  draftContracts: number;
  pendingApproval: number;
  pendingSignature: number;
  expiringSoon: number;
  expired: number;
  totalValue: number;
  byType: Record<string, number>;
  byStatus: Record<string, number>;
  byRiskLevel: Record<string, number>;
}

export interface ObligationMetrics {
  totalObligations: number;
  pending: number;
  overdue: number;
  completed: number;
  upcoming: number;
  byType: Record<string, number>;
}

export interface ApprovalMetrics {
  totalApprovals: number;
  pending: number;
  approved: number;
  rejected: number;
  averageTimeHours: number;
}

@Injectable()
export class ContractManagementService {
  private readonly logger = new Logger(ContractManagementService.name);
  private readonly CONTRACT_NUMBER_PREFIX = 'CTR';

  constructor(
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
    @InjectRepository(ContractVersion)
    private readonly contractVersionRepository: Repository<ContractVersion>,
    @InjectRepository(ContractApproval)
    private readonly contractApprovalRepository: Repository<ContractApproval>,
    @InjectRepository(ContractObligation)
    private readonly contractObligationRepository: Repository<ContractObligation>,
    @InjectRepository(ContractDocument)
    private readonly contractDocumentRepository: Repository<ContractDocument>,
    @InjectRepository(ContractSignature)
    private readonly contractSignatureRepository: Repository<ContractSignature>,
    @InjectRepository(ContractAmendment)
    private readonly contractAmendmentRepository: Repository<ContractAmendment>,
    @InjectRepository(ContractMilestone)
    private readonly contractMilestoneRepository: Repository<ContractMilestone>,
    @InjectRepository(ContractLine)
    private readonly contractLineRepository: Repository<ContractLine>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Supplier)
    private readonly supplierRepository: Repository<Supplier>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cacheService: CacheService,
    @Inject(forwardRef(() => AiMlService))
    private readonly aiMlService: AiMlService,
    @Inject(forwardRef(() => SrmService))
    private readonly srmService: SrmService,
  ) {}

  // ==================== CONTRACT NUMBER GENERATION ====================

  private async generateContractNumber(organizationId: string): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.contractRepository.count({
      where: { organizationId },
    });
    const sequence = (count + 1).toString().padStart(6, '0');
    return `${this.CONTRACT_NUMBER_PREFIX}-${year}-${sequence}`;
  }

  // ==================== CONTRACT CRUD METHODS ====================

  async createContract(
    organizationId: string,
    userId: string,
    dto: CreateContractDto,
  ): Promise<Contract> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
      const user = await this.userRepository.findOneByOrFail({ id: userId });

      // Validate supplier if provided
      let supplier: Supplier | null = null;
      if (dto.supplierId) {
        supplier = await this.supplierRepository.findOne({
          where: { id: dto.supplierId, organization_id: organizationId },
        });
        if (!supplier) {
          throw new BadRequestException('Supplier not found');
        }
      }

      // Validate owner
      const owner = await this.userRepository.findOneByOrFail({ id: dto.ownerId || userId });

      const contractNumber = await this.generateContractNumber(organizationId);

      const contractData: DeepPartial<Contract> = {
        title: dto.title,
        description: dto.description,
        type: dto.type,
        status: dto.status || ContractStatus.DRAFT,
        riskLevel: dto.riskLevel || ContractRiskLevel.MEDIUM,
        value: dto.value,
        currency: dto.currency || 'USD',
        effectiveDate: dto.effectiveDate,
        expirationDate: dto.expirationDate,
        renewalType: dto.renewalType || RenewalType.NO_RENEWAL,
        renewalNoticeDays: dto.renewalNoticeDays,
        autoRenewalPeriodMonths: dto.autoRenewalPeriodMonths,
        renewalTerms: dto.renewalTerms,
        paymentTerms: dto.paymentTerms as Contract['paymentTerms'],
        deliverables: dto.deliverables as Contract['deliverables'],
        milestones: dto.milestones as Contract['milestones'],
        sla: dto.sla as Contract['sla'],
        terms: dto.terms as Contract['terms'],
        parties: dto.parties as Contract['parties'],
        contractNumber,
        organization,
        organizationId,
        supplier,
        supplierId: supplier?.id,
        owner,
        ownerId: owner.id,
        createdBy: user,
        createdById: user.id,
        currentVersion: 1,
        metadata: dto.metadata,
      };
      const contract = this.contractRepository.create(contractData);

      const savedContract = await queryRunner.manager.save(contract);

      // Create initial version
      const initialVersion = this.contractVersionRepository.create({
        contractId: savedContract.id,
        organizationId,
        versionNumber: 1,
        status: VersionStatus.DRAFT,
        changeSummary: 'Initial version',
        fullContent: this.serializeContractForVersion(savedContract),
        isMajorVersion: true,
        createdBy: user,
        createdById: userId,
      });
      await queryRunner.manager.save(initialVersion);

      await queryRunner.commitTransaction();

      await this.auditService.log({
        organization_id: organizationId,
        userId,
        action: 'CONTRACT_CREATED',
        resourceType: 'contract',
        resourceId: savedContract.id,
        metadata: { contractNumber, title: savedContract.title, type: savedContract.type },
      });

      this.eventEmitter.emit('contract.created', { contract: savedContract, userId });

      // Trigger AI analysis if enabled
      if (this.configService.get('CONTRACT_AI_ANALYSIS_ENABLED') === 'true') {
        this.analyzeContractWithAI(savedContract.id).catch(err =>
          this.logger.error(`AI analysis failed for contract ${savedContract.id}`, err),
        );
      }

      return savedContract;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async getContracts(organizationId: string, query: ContractQueryDto): Promise<{ data: Contract[]; total: number }> {
    const qb = this.contractRepository
      .createQueryBuilder('contract')
      .leftJoinAndSelect('contract.organization', 'organization')
      .leftJoinAndSelect('contract.supplier', 'supplier')
      .leftJoinAndSelect('contract.owner', 'owner')
      .leftJoinAndSelect('contract.createdBy', 'createdBy')
      .where('contract.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere(
        '(contract.title ILIKE :search OR contract.description ILIKE :search OR contract.contractNumber ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    if (query.type) {
      qb.andWhere('contract.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('contract.status = :status', { status: query.status });
    }

    if (query.riskLevel) {
      qb.andWhere('contract.riskLevel = :riskLevel', { riskLevel: query.riskLevel });
    }

    if (query.supplierId) {
      qb.andWhere('contract.supplierId = :supplierId', { supplierId: query.supplierId });
    }

    if (query.ownerId) {
      qb.andWhere('contract.ownerId = :ownerId', { ownerId: query.ownerId });
    }

    if (query.effectiveFrom) {
      qb.andWhere('contract.effectiveDate >= :effectiveFrom', { effectiveFrom: query.effectiveFrom });
    }

    if (query.effectiveTo) {
      qb.andWhere('contract.effectiveDate <= :effectiveTo', { effectiveTo: query.effectiveTo });
    }

    if (query.expirationFrom) {
      qb.andWhere('contract.expirationDate >= :expirationFrom', { expirationFrom: query.expirationFrom });
    }

    if (query.expirationTo) {
      qb.andWhere('contract.expirationDate <= :expirationTo', { expirationTo: query.expirationTo });
    }

    if (query.tags && query.tags.length > 0) {
      qb.andWhere('contract.metadata->\'tags\' ?| :tags', { tags: query.tags });
    }

    if (query.expiringSoon) {
      const soon = new Date();
      soon.setDate(soon.getDate() + 30);
      qb.andWhere('contract.expirationDate <= :soon', { soon })
        .andWhere('contract.status IN (:...activeStatuses)', {
          activeStatuses: [ContractStatus.ACTIVE, ContractStatus.EXECUTED],
        });
    }

    const total = await qb.getCount();

    qb.orderBy(
      `contract.${query.sortBy || 'createdAt'}`,
      query.sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC',
    )
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getContract(organizationId: string, contractId: string, relations?: string[]): Promise<Contract> {
    const contract = await this.contractRepository.findOne({
      where: { id: contractId, organizationId },
      relations: relations || ['organization', 'supplier', 'owner', 'createdBy'],
    });

    if (!contract) {
      throw new NotFoundException('Contract not found');
    }

    return contract;
  }

  async updateContract(
    organizationId: string,
    userId: string,
    contractId: string,
    dto: UpdateContractDto,
  ): Promise<Contract> {
    const contract = await this.contractRepository.findOne({
      where: { id: contractId, organizationId },
    });

    if (!contract) {
      throw new NotFoundException('Contract not found');
    }

    // Check permissions
    await this.checkContractPermission(contract, userId, 'edit');
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate owner if changed
    if (dto.ownerId) {
      const owner = await this.userRepository.findOneByOrFail({ id: dto.ownerId });
      contract.owner = owner;
    }

    // Track significant changes for versioning
    const significantChanges = this.detectSignificantChanges(contract, dto);

    Object.assign(contract, dto, { updatedBy: user });

    const savedContract = await this.contractRepository.save(contract);

    // Create new version if significant changes
    if (significantChanges.length > 0) {
      await this.createVersionForChanges(organizationId, userId, savedContract.id, significantChanges);
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_UPDATED',
      resourceType: 'contract',
      resourceId: contractId,
      metadata: { changes: Object.keys(dto), significantChanges },
    });

    this.eventEmitter.emit('contract.updated', { contract: savedContract, userId, changes: significantChanges });

    return savedContract;
  }

  async deleteContract(organizationId: string, userId: string, contractId: string): Promise<void> {
    const contract = await this.contractRepository.findOne({
      where: { id: contractId, organizationId },
    });

    if (!contract) {
      throw new NotFoundException('Contract not found');
    }

    await this.checkContractPermission(contract, userId, 'owner');

    // Soft delete - archive instead
    contract.status = ContractStatus.ARCHIVED;
    await this.contractRepository.save(contract);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_ARCHIVED',
      resourceType: 'contract',
      resourceId: contractId,
    });

    this.eventEmitter.emit('contract.archived', { contractId, organizationId });
  }

  // ==================== CONTRACT VERSIONING ====================

  private serializeContractForVersion(contract: Contract): Record<string, any> {
    return {
      title: contract.title,
      description: contract.description,
      type: contract.type,
      value: contract.value,
      currency: contract.currency,
      effectiveDate: contract.effectiveDate,
      expirationDate: contract.expirationDate,
      renewalType: contract.renewalType,
      renewalNoticeDays: contract.renewalNoticeDays,
      autoRenewalPeriodMonths: contract.autoRenewalPeriodMonths,
      renewalTerms: contract.renewalTerms,
      paymentTerms: contract.paymentTerms,
      deliverables: contract.deliverables,
      milestones: contract.milestones,
      sla: contract.sla,
      terms: contract.terms,
      parties: contract.parties,
    };
  }

  private detectSignificantChanges(contract: Contract, dto: UpdateContractDto): string[] {
    const changes: string[] = [];
    const significantFields = [
      'title', 'type', 'value', 'currency', 'effectiveDate', 'expirationDate',
      'renewalType', 'paymentTerms', 'deliverables', 'milestones', 'sla', 'terms', 'parties',
    ];

    for (const field of significantFields) {
      if (dto[field] !== undefined && JSON.stringify(contract[field]) !== JSON.stringify(dto[field])) {
        changes.push(field);
      }
    }
    return changes;
  }

  private async createVersionForChanges(
    organizationId: string,
    userId: string,
    contractId: string,
    changes: string[],
  ): Promise<ContractVersion> {
    const contract = await this.contractRepository.findOneByOrFail({ id: contractId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const latestVersion = await this.contractVersionRepository.findOne({
      where: { contractId },
      order: { versionNumber: 'DESC' },
    });

    const newVersionNumber = (latestVersion?.versionNumber || 0) + 1;
    const isMajor = changes.some(c => ['type', 'value', 'terms', 'parties'].includes(c));

    const version = this.contractVersionRepository.create({
      contractId,
      organizationId,
      versionNumber: newVersionNumber,
      status: VersionStatus.DRAFT,
      changeSummary: `Updated: ${changes.join(', ')}`,
      changes: {
        modified: changes.map(c => ({ section: c, oldContent: '', newContent: '' })),
      },
      fullContent: this.serializeContractForVersion(contract),
      isMajorVersion: isMajor,
      createdBy: user,
      createdById: userId,
    });

    const savedVersion = await this.contractVersionRepository.save(version);

    // Update contract's current version
    contract.currentVersion = newVersionNumber;
    await this.contractRepository.save(contract);

    this.eventEmitter.emit('contract.version.created', { version: savedVersion, contractId, userId });

    return savedVersion;
  }

  async createContractVersion(
    organizationId: string,
    userId: string,
    contractId: string,
    dto: CreateContractVersionDto,
  ): Promise<ContractVersion> {
    const contract = await this.getContract(organizationId, contractId);
    await this.checkContractPermission(contract, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const latestVersion = await this.contractVersionRepository.findOne({
      where: { contractId },
      order: { versionNumber: 'DESC' },
    });

    const version = this.contractVersionRepository.create({
      contractId,
      organizationId,
      versionNumber: (latestVersion?.versionNumber || 0) + 1,
      status: dto.status || VersionStatus.DRAFT,
      changeSummary: dto.changeSummary,
      changes: dto.changes,
      fullContent: dto.fullContent || this.serializeContractForVersion(contract),
      isMajorVersion: dto.isMajorVersion || false,
      createdBy: user,
      createdById: userId,
    });

    const savedVersion = await this.contractVersionRepository.save(version);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_VERSION_CREATED',
      resourceType: 'contract_version',
      resourceId: savedVersion.id,
      metadata: { contractId, versionNumber: savedVersion.versionNumber },
    });

    this.eventEmitter.emit('contract.version.created', { version: savedVersion, contractId, userId });

    return savedVersion;
  }

  async getContractVersions(
    organizationId: string,
    contractId: string,
    query: ContractVersionQueryDto,
  ): Promise<{ data: ContractVersion[]; total: number }> {
    await this.getContract(organizationId, contractId);

    const qb = this.contractVersionRepository
      .createQueryBuilder('version')
      .leftJoinAndSelect('version.createdBy', 'createdBy')
      .leftJoinAndSelect('version.approvedBy', 'approvedBy')
      .where('version.contractId = :contractId', { contractId })
      .andWhere('version.organizationId = :organizationId', { organizationId });

    if (query.status) {
      qb.andWhere('version.status = :status', { status: query.status });
    }

    if (query.isMajorVersion !== undefined) {
      qb.andWhere('version.isMajorVersion = :isMajorVersion', { isMajorVersion: query.isMajorVersion });
    }

    const total = await qb.getCount();

    qb.orderBy('version.versionNumber', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getContractVersion(
    organizationId: string,
    contractId: string,
    versionId: string,
  ): Promise<ContractVersion> {
    await this.getContract(organizationId, contractId);

    const version = await this.contractVersionRepository.findOne({
      where: { id: versionId, contractId, organizationId },
      relations: ['createdBy', 'approvedBy'],
    });

    if (!version) {
      throw new NotFoundException('Contract version not found');
    }

    return version;
  }

  async compareVersions(
    organizationId: string,
    contractId: string,
    dto: CompareVersionsDto,
  ): Promise<any> {
    await this.getContract(organizationId, contractId);

    const [versionA, versionB] = await Promise.all([
      this.contractVersionRepository.findOne({ where: { id: dto.versionAId, contractId, organizationId } }),
      this.contractVersionRepository.findOne({ where: { id: dto.versionBId, contractId, organizationId } }),
    ]);

    if (!versionA || !versionB) {
      throw new NotFoundException('One or both versions not found');
    }

    // Generate comparison report
    const comparison = this.generateComparisonReport(versionA, versionB);

    // Update version B with comparison report
    versionB.comparisonReport = comparison;
    await this.contractVersionRepository.save(versionB);

    return {
      versionA: { id: versionA.id, versionNumber: versionA.versionNumber, status: versionA.status },
      versionB: { id: versionB.id, versionNumber: versionB.versionNumber, status: versionB.status },
      comparison,
    };
  }

  private generateComparisonReport(versionA: ContractVersion, versionB: ContractVersion): any {
    const contentA = versionA.fullContent || {};
    const contentB = versionB.fullContent || {};

    const allKeys = new Set([...Object.keys(contentA), ...Object.keys(contentB)]);
    let added = 0, modified = 0, removed = 0;
    const clauseChanges: any[] = [];

    for (const key of allKeys) {
      const valA = contentA[key];
      const valB = contentB[key];

      if (valA === undefined && valB !== undefined) {
        added++;
        clauseChanges.push({ section: key, type: 'added', content: valB });
      } else if (valA !== undefined && valB === undefined) {
        removed++;
        clauseChanges.push({ section: key, type: 'removed', content: valA });
      } else if (JSON.stringify(valA) !== JSON.stringify(valB)) {
        modified++;
        clauseChanges.push({ section: key, type: 'modified', oldContent: valA, newContent: valB });
      }
    }

    return {
      similarityScore: this.calculateSimilarity(contentA, contentB),
      wordCountDiff: this.calculateWordCountDiff(contentA, contentB),
      clauseChanges: clauseChanges.length,
      riskScoreDiff: 0, // Would need AI analysis
      details: clauseChanges,
    };
  }

  private calculateSimilarity(objA: any, objB: any): number {
    const strA = JSON.stringify(objA);
    const strB = JSON.stringify(objB);
    const longer = strA.length > strB.length ? strA : strB;
    const shorter = strA.length > strB.length ? strB : strA;
    const longerLength = longer.length;
    if (longerLength === 0) return 1.0;
    return (longerLength - this.levenshteinDistance(longer, shorter)) / longerLength;
  }

  private levenshteinDistance(a: string, b: string): number {
    const matrix = Array(b.length + 1).fill(null).map(() => Array(a.length + 1).fill(null));
    for (let i = 0; i <= a.length; i++) matrix[0][i] = i;
    for (let j = 0; j <= b.length; j++) matrix[j][0] = j;
    for (let j = 1; j <= b.length; j++) {
      for (let i = 1; i <= a.length; i++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        matrix[j][i] = Math.min(
          matrix[j][i - 1] + 1,
          matrix[j - 1][i] + 1,
          matrix[j - 1][i - 1] + cost,
        );
      }
    }
    return matrix[b.length][a.length];
  }

  private calculateWordCountDiff(objA: any, objB: any): number {
    const countWords = (obj: any) => JSON.stringify(obj).split(/\s+/).length;
    return countWords(objB) - countWords(objA);
  }

  // ==================== CONTRACT APPROVAL WORKFLOW ====================

  async createContractApproval(
    organizationId: string,
    userId: string,
    contractId: string,
    dto: CreateContractApprovalDto,
  ): Promise<ContractApproval> {
    const contract = await this.getContract(organizationId, contractId);
    await this.checkContractPermission(contract, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });
    if (!dto.approvers?.length) throw new BadRequestException('At least one approver is required');

    // Validate approvers
    for (const approver of dto.approvers) {
      const approverUser = await this.userRepository.findOne({
        where: { id: approver.userId, organization_id: organizationId },
      });
      if (!approverUser) {
        throw new BadRequestException(`Approver ${approver.userId} not found`);
      }
    }

    const approvalChain = dto.approvers.map((approver, index) => ({
      userId: approver.userId,
      order: approver.order || index + 1,
      status: ApprovalStatus.PENDING,
      comments: approver.comments,
      isDelegate: approver.isDelegate,
      delegateUserId: approver.delegateUserId,
    }));
    const approval = this.contractApprovalRepository.create({
      type: ApprovalType.MANAGEMENT,
      contractId,
      organizationId,
      name: dto.title,
      description: dto.description,
      level: dto.level || ApprovalLevel.LEGAL,
      status: ApprovalStatus.PENDING,
      approverId: approvalChain[0].userId,
      metadata: {
        approvers: approvalChain,
        currentApproverIndex: 0,
        delegationAllowed: dto.delegationAllowed ?? true,
        requiredApprovals: dto.requiredApprovals || approvalChain.length,
      },
      createdBy: user,
      createdById: userId,
    });

    const savedApproval = await this.contractApprovalRepository.save(approval);

    // Notify first approver
    if (approvalChain.length > 0) {
      const firstApprover = approvalChain[0];
      await this.notificationsService.send({
        userId: firstApprover.userId,
        organizationId,
        type: 'CONTRACT_APPROVAL_REQUEST',
        title: `Approval Required: ${contract.title}`,
        message: `You have been requested to approve contract ${contract.contractNumber}`,
        metadata: { contractId, approvalId: savedApproval.id },
      });
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_APPROVAL_CREATED',
      resourceType: 'contract_approval',
      resourceId: savedApproval.id,
      metadata: { contractId, level: savedApproval.level },
    });

    this.eventEmitter.emit('contract.approval.created', { approval: savedApproval, contractId, userId });

    return savedApproval;
  }

  async submitApproval(
    organizationId: string,
    userId: string,
    approvalId: string,
    dto: SubmitApprovalDto,
  ): Promise<ContractApproval> {
    const approval = await this.contractApprovalRepository.findOne({
      where: { id: approvalId, organizationId },
      relations: ['contract'],
    });

    if (!approval) {
      throw new NotFoundException('Approval not found');
    }

    // Find the approver
    const approvers = approval.metadata?.approvers || [];
    const approverIndex = approvers.findIndex(a => a.userId === userId || a.delegateUserId === userId);
    if (approverIndex === -1) {
      throw new ForbiddenException('You are not an approver for this approval');
    }

    const approver = approvers[approverIndex];
    if (approver.status !== ApprovalStatus.PENDING) {
      throw new BadRequestException('Approval already processed');
    }

    // Check if it's this approver's turn
    if (approverIndex !== (approval.metadata?.currentApproverIndex || 0)) {
      throw new BadRequestException('Not your turn to approve');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Update approver status
    approver.status = dto.decision === 'approve' ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;
    approver.comments = dto.comments;
    approver.approvedAt = new Date().toISOString();

    // Check if all required approvals are done
    const approvedCount = approvers.filter(a => a.status === ApprovalStatus.APPROVED).length;
    const rejectedCount = approvers.filter(a => a.status === ApprovalStatus.REJECTED).length;

    if (rejectedCount > 0) {
      approval.status = ApprovalStatus.REJECTED;
      approval.metadata = {
        ...approval.metadata,
        approvers,
        rejectedById: user.id,
        rejectedAt: new Date().toISOString(),
      };
      approval.rejectionReason = dto.comments;
    } else if (approvedCount >= (approval.metadata?.requiredApprovals || approvers.length)) {
      approval.status = ApprovalStatus.APPROVED;
      approval.completedAt = new Date();

      // Update contract status
      const contract = await this.contractRepository.findOneByOrFail({ id: approval.contractId });
      if (contract.status === ContractStatus.PENDING_APPROVAL || contract.status === ContractStatus.UNDER_REVIEW) {
        contract.status = ContractStatus.APPROVED;
        await this.contractRepository.save(contract);
      }
    } else {
      // Move to next approver
      const currentApproverIndex = (approval.metadata?.currentApproverIndex || 0) + 1;
      approval.metadata = { ...approval.metadata, approvers, currentApproverIndex };
      if (currentApproverIndex < approvers.length) {
        const nextApprover = approvers[currentApproverIndex];
        await this.notificationsService.send({
          userId: nextApprover.userId,
          organizationId,
          type: 'CONTRACT_APPROVAL_REQUEST',
          title: `Approval Required: ${approval.contract?.title || 'Contract'}`,
          message: `You have been requested to approve contract ${approval.contract?.contractNumber}`,
          metadata: { contractId: approval.contractId, approvalId: approval.id },
        });
      }
    }

    const savedApproval = await this.contractApprovalRepository.save(approval);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: `CONTRACT_APPROVAL_${dto.decision.toUpperCase()}`,
      resourceType: 'contract_approval',
      resourceId: approvalId,
      metadata: { contractId: approval.contractId, comments: dto.comments },
    });

    this.eventEmitter.emit('contract.approval.submitted', { approval: savedApproval, userId, decision: dto.decision });

    return savedApproval;
  }

  async getContractApprovals(
    organizationId: string,
    contractId: string,
    query: ContractApprovalQueryDto,
  ): Promise<{ data: ContractApproval[]; total: number }> {
    await this.getContract(organizationId, contractId);

    const qb = this.contractApprovalRepository
      .createQueryBuilder('approval')
      .leftJoinAndSelect('approval.contract', 'contract')
      .leftJoinAndSelect('approval.createdBy', 'createdBy')
      .where('approval.contractId = :contractId', { contractId })
      .andWhere('approval.organizationId = :organizationId', { organizationId });

    if (query.status) {
      qb.andWhere('approval.status = :status', { status: query.status });
    }

    if (query.level) {
      qb.andWhere('approval.level = :level', { level: query.level });
    }

    const total = await qb.getCount();

    qb.orderBy('approval.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getMyPendingApprovals(organizationId: string, userId: string): Promise<ContractApproval[]> {
    const approvals = await this.contractApprovalRepository
      .createQueryBuilder('approval')
      .leftJoinAndSelect('approval.contract', 'contract')
      .where('approval.organizationId = :organizationId', { organizationId })
      .andWhere('approval.status = :status', { status: ApprovalStatus.PENDING })
      .orderBy('approval.createdAt', 'ASC')
      .getMany();

    return approvals.filter((approval) => {
      const chain = approval.metadata?.approvers || [];
      const current = chain[approval.metadata?.currentApproverIndex || 0];
      return Boolean(current && current.userId === userId && current.status === ApprovalStatus.PENDING);
    });
  }

  // ==================== CONTRACT OBLIGATIONS ====================

  async createContractObligation(
    organizationId: string,
    userId: string,
    contractId: string,
    dto: CreateContractObligationDto,
  ): Promise<ContractObligation> {
    const contract = await this.getContract(organizationId, contractId);
    await this.checkContractPermission(contract, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Validate responsible user
    const responsibleUser = await this.userRepository.findOne({
      where: { id: dto.responsibleUserId, organization_id: organizationId, status: 'active' },
    });
    if (!responsibleUser) {
      throw new BadRequestException('Responsible user not found');
    }

    const obligation = this.contractObligationRepository.create({
      contractId,
      organizationId,
      type: dto.type,
      title: dto.title,
      description: dto.description,
      status: ObligationStatus.PENDING,
      frequency: dto.frequency || ObligationFrequency.ONE_TIME,
      dueDate: dto.dueDate,
      value: dto.value,
      currency: dto.currency || contract.currency,
      assigneeId: dto.responsibleUserId,
      acceptanceCriteria: dto.acceptanceCriteria ? [{ criterion: dto.acceptanceCriteria, met: false }] : [],
      penalties: dto.penalty ? [{ trigger: 'late', type: 'fixed', amount: dto.penalty, currency: dto.currency || contract.currency, description: 'Late completion penalty' }] : [],
      incentives: dto.reward ? [{ trigger: 'early', type: 'fixed', amount: dto.reward, currency: dto.currency || contract.currency, description: 'Completion reward' }] : [],
      notifications: {
        enabled: dto.reminders?.enabled ?? true,
        reminders: (dto.reminders?.beforeDays || [7, 3, 1]).map(beforeDays => ({ beforeDays, channels: ['email'], recipients: [dto.responsibleUserId] })),
        escalation: { enabled: Boolean(dto.reminders?.escalationDays?.length), levels: (dto.reminders?.escalationDays || []).map(afterDays => ({ afterDays, recipients: [dto.responsibleUserId], channels: ['email'] })) },
      },
      metadata: { ...(dto.metadata || {}), responsibleTeam: dto.responsibleTeam, evidenceRequired: dto.evidenceRequired, evidenceTypes: dto.evidenceTypes },
      createdBy: user,
      createdById: userId,
    });

    const savedObligation = await this.contractObligationRepository.save(obligation);

    // Send notification to responsible user
    await this.notificationsService.send({
      userId: dto.responsibleUserId,
      organizationId,
      type: 'CONTRACT_OBLIGATION_ASSIGNED',
      title: `New Obligation: ${dto.title}`,
      message: `You have been assigned an obligation for contract ${contract.contractNumber}`,
      metadata: { contractId, obligationId: savedObligation.id, dueDate: dto.dueDate },
    });

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_OBLIGATION_CREATED',
      resourceType: 'contract_obligation',
      resourceId: savedObligation.id,
      metadata: { contractId, type: dto.type, dueDate: dto.dueDate },
    });

    this.eventEmitter.emit('contract.obligation.created', { obligation: savedObligation, contractId, userId });

    return savedObligation;
  }

  async trackObligation(
    organizationId: string,
    userId: string,
    obligationId: string,
    dto: TrackObligationDto,
  ): Promise<ContractObligation> {
    const obligation = await this.contractObligationRepository.findOne({
      where: { id: obligationId, organizationId },
      relations: ['contract'],
    });

    if (!obligation) {
      throw new NotFoundException('Obligation not found');
    }

    // Check permissions
    if (obligation.assigneeId !== userId) {
      await this.checkContractPermission(obligation.contract, userId, 'edit');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    obligation.status = dto.status;
    obligation.metadata = {
      ...(obligation.metadata || {}),
      progress: dto.progress ?? obligation.metadata?.progress ?? 0,
      actualValue: dto.actualValue ?? obligation.metadata?.actualValue,
      evidence: dto.evidence?.map(item => ({ ...item, uploadedAt: new Date(item.uploadedAt).toISOString() })) ?? obligation.metadata?.evidence,
      notes: dto.notes,
    };
    obligation.completedAt = dto.status === ObligationStatus.COMPLETED ? new Date() : null;
    if (dto.evidence) {
      obligation.completionEvidence = {
        description: dto.notes || 'Evidence submitted',
        attachments: dto.evidence.map(item => item.url),
        verifiedById: userId,
        verifiedAt: new Date(),
      };
    }
    obligation.updatedBy = user;
    obligation.updatedById = userId;

    const savedObligation = await this.contractObligationRepository.save(obligation);

    // Check if all obligations for contract are complete
    if (dto.status === ObligationStatus.COMPLETED) {
      await this.checkContractObligationsComplete(organizationId, obligation.contractId);
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_OBLIGATION_TRACKED',
      resourceType: 'contract_obligation',
      resourceId: obligationId,
      metadata: { status: dto.status, progress: dto.progress },
    });

    this.eventEmitter.emit('contract.obligation.tracked', { obligation: savedObligation, userId });

    return savedObligation;
  }

  private async checkContractObligationsComplete(organizationId: string, contractId: string): Promise<void> {
    const pendingCount = await this.contractObligationRepository.count({
      where: { contractId, organizationId, status: In([ObligationStatus.PENDING, ObligationStatus.IN_PROGRESS]) },
    });

    if (pendingCount === 0) {
      const contract = await this.contractRepository.findOneBy({ id: contractId });
      if (contract && contract.status === ContractStatus.ACTIVE) {
        // All obligations complete - could trigger contract completion workflow
        this.eventEmitter.emit('contract.obligations.complete', { contractId, organizationId });
      }
    }
  }

  async getContractObligations(
    organizationId: string,
    contractId: string,
    query: ContractObligationQueryDto,
  ): Promise<{ data: ContractObligation[]; total: number }> {
    await this.getContract(organizationId, contractId);

    const qb = this.contractObligationRepository
      .createQueryBuilder('obligation')
      .leftJoinAndSelect('obligation.responsibleUser', 'responsibleUser')
      .leftJoinAndSelect('obligation.contract', 'contract')
      .where('obligation.contractId = :contractId', { contractId })
      .andWhere('obligation.organizationId = :organizationId', { organizationId });

    if (query.status) {
      qb.andWhere('obligation.status = :status', { status: query.status });
    }

    if (query.type) {
      qb.andWhere('obligation.type = :type', { type: query.type });
    }

    if (query.responsibleUserId) {
      qb.andWhere('obligation.responsibleUserId = :responsibleUserId', { responsibleUserId: query.responsibleUserId });
    }

    if (query.dueFrom) {
      qb.andWhere('obligation.dueDate >= :dueFrom', { dueFrom: query.dueFrom });
    }

    if (query.dueTo) {
      qb.andWhere('obligation.dueDate <= :dueTo', { dueTo: query.dueTo });
    }

    if (query.overdue) {
      qb.andWhere('obligation.dueDate < :now', { now: new Date() })
        .andWhere('obligation.status IN (:...pendingStatuses)', {
          pendingStatuses: [ObligationStatus.PENDING, ObligationStatus.IN_PROGRESS],
        });
    }

    const total = await qb.getCount();

    qb.orderBy('obligation.dueDate', 'ASC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getObligationMetrics(organizationId: string, contractId?: string): Promise<ObligationMetrics> {
    const qb = this.contractObligationRepository
      .createQueryBuilder('obligation')
      .where('obligation.organizationId = :organizationId', { organizationId });

    if (contractId) {
      qb.andWhere('obligation.contractId = :contractId', { contractId });
    }

    const obligations = await qb.getMany();

    const now = new Date();
    const metrics: ObligationMetrics = {
      totalObligations: obligations.length,
      pending: 0,
      overdue: 0,
      completed: 0,
      upcoming: 0,
      byType: {},
    };

    for (const obl of obligations) {
      metrics.byType[obl.type] = (metrics.byType[obl.type] || 0) + 1;

      switch (obl.status) {
        case ObligationStatus.PENDING:
        case ObligationStatus.IN_PROGRESS:
          metrics.pending++;
          if (obl.dueDate && obl.dueDate < now) {
            metrics.overdue++;
          } else if (obl.dueDate && obl.dueDate <= new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)) {
            metrics.upcoming++;
          }
          break;
        case ObligationStatus.COMPLETED:
          metrics.completed++;
          break;
      }
    }

    return metrics;
  }

  // ==================== CONTRACT DOCUMENTS ====================

  async createContractDocument(
    organizationId: string,
    userId: string,
    contractId: string,
    dto: CreateContractDocumentDto,
  ): Promise<ContractDocument> {
    const contract = await this.getContract(organizationId, contractId);
    await this.checkContractPermission(contract, userId, 'edit');

    const file = dto.file;
    if (!file?.path || !file.filename) {
      throw new BadRequestException('A contract document file is required');
    }

    let savedDocument: ContractDocument;
    try {
      await validateUploadedFile(file, {
        allowedExtensions: DOCUMENT_EXTENSIONS,
        maxBytes: Number.parseInt(appConfig.uploadMaxSize || '10485760', 10),
      });
      const bytes = await readFile(file.path);
      const customFields = {
        ...(dto.metadata?.customFields || {}),
        isTemplate: dto.isTemplate || false,
        templateVariables: dto.templateVariables || [],
        reviewStatus: dto.reviewStatus || 'pending',
        reviewedById: dto.reviewedById,
        reviewedAt: dto.reviewedAt,
        reviewNotes: dto.reviewNotes,
        expiryDate: dto.expiryDate,
      };
      const document = this.contractDocumentRepository.create({
        contractId,
        organizationId,
        type: dto.type,
        title: dto.title,
        description: dto.description,
        status: DocumentStatus.DRAFT,
        filePath: `/uploads/documents/${file.filename}`,
        fileName: decodeUploadFilename(file.originalname || dto.fileName).slice(0, 255),
        mimeType: file.mimetype || dto.mimeType || 'application/octet-stream',
        fileSize: file.size || dto.fileSize || bytes.length,
        checksum: crypto.createHash('sha256').update(bytes).digest('hex'),
        version: dto.version || 1,
        ocrResult: dto.ocrText
          ? { text: dto.ocrText, confidence: 0, language: 'und', pages: 0, processedAt: new Date() }
          : null,
        extractedData: dto.extractedData,
        aiAnalysis: dto.aiAnalysis,
        metadata: { ...(dto.metadata || {}), tags: dto.tags || [], customFields },
        uploadedById: userId,
      });
      savedDocument = await this.contractDocumentRepository.save(document);
    } catch (error) {
      await removeFileQuietly(file.path);
      throw error;
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_DOCUMENT_CREATED',
      resourceType: 'contract_document',
      resourceId: savedDocument.id,
      metadata: { contractId, type: dto.type },
    });

    this.eventEmitter.emit('contract.document.created', { document: savedDocument, contractId, userId });

    return savedDocument;
  }

  async getContractDocuments(
    organizationId: string,
    contractId: string,
    query: ContractDocumentQueryDto,
  ): Promise<{ data: ContractDocument[]; total: number }> {
    await this.getContract(organizationId, contractId);

    const qb = this.contractDocumentRepository
      .createQueryBuilder('document')
      .leftJoinAndSelect('document.createdBy', 'createdBy')
      .leftJoinAndSelect('document.reviewedBy', 'reviewedBy')
      .where('document.contractId = :contractId', { contractId })
      .andWhere('document.organizationId = :organizationId', { organizationId });

    if (query.type) {
      qb.andWhere('document.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('document.status = :status', { status: query.status });
    }

    if (query.reviewStatus) {
      qb.andWhere('document.reviewStatus = :reviewStatus', { reviewStatus: query.reviewStatus });
    }

    if (query.isTemplate !== undefined) {
      qb.andWhere('document.isTemplate = :isTemplate', { isTemplate: query.isTemplate });
    }

    const total = await qb.getCount();

    qb.orderBy('document.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  // ==================== E-SIGNATURES ====================

  async initiateSignature(
    organizationId: string,
    userId: string,
    contractId: string,
    dto: InitiateSignatureDto,
  ): Promise<ContractSignature[]> {
    const contract = await this.getContract(organizationId, contractId);
    await this.checkContractPermission(contract, userId, 'edit');
    const actor = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId, status: 'active' });

    // Update contract status
    contract.status = ContractStatus.PENDING_SIGNATURE;
    await this.contractRepository.save(contract);

    const signatures: ContractSignature[] = [];

    for (const signer of dto.signers) {
      const signature = this.contractSignatureRepository.create({
        contractId,
        organizationId,
        signerEmail: signer.email,
        signerName: signer.name,
        signerTitle: signer.title,
        signerCompany: signer.company,
        type: signer.type || SignatureType.ELECTRONIC,
        provider: signer.provider || SignatureProvider.INTERNAL,
        externalId: signer.providerReference,
        status: SignatureStatus.PENDING,
        order: signer.order,
        expiresAt: dto.expiryDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        metadata: {
          ...(signer.metadata || {}),
          customFields: signer.customFields || {},
          requiredFields: signer.requiredFields || ['signature', 'date'],
          authenticationMethod: signer.authenticationMethod || 'email',
          authenticationLevel: signer.authenticationLevel || 'standard',
          reminderSchedule: dto.reminderSchedule || { enabled: true, intervals: [3, 7, 14] },
        },
        createdBy: actor,
        createdById: userId,
      });

      signatures.push(signature);
    }

    const savedSignatures = await this.contractSignatureRepository.save(signatures);

    // Send signature requests
    for (const signature of savedSignatures) {
      await this.sendSignatureRequest(organizationId, signature);
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_SIGNATURE_INITIATED',
      resourceType: 'contract_signature',
      resourceId: contractId,
      metadata: { signerCount: savedSignatures.length },
    });

    this.eventEmitter.emit('contract.signature.initiated', { contractId, signatures: savedSignatures, userId });

    return savedSignatures;
  }

  private async sendSignatureRequest(organizationId: string, signature: ContractSignature): Promise<void> {
    // In production, integrate with DocuSign, Adobe Sign, etc.
    // For now, send internal notification
    await this.notificationsService.send({
      organizationId,
      type: 'CONTRACT_SIGNATURE_REQUEST',
      title: `Signature Request: Contract Document`,
      message: `You have been requested to sign a contract document`,
      email: signature.signerEmail,
      metadata: { signatureId: signature.id, contractId: signature.contractId },
    });
  }

  async signContract(
    organizationId: string,
    userId: string,
    signatureId: string,
    dto: UpdateContractSignatureDto,
  ): Promise<ContractSignature> {
    const signature = await this.contractSignatureRepository.findOne({
      where: { id: signatureId, organizationId },
      relations: ['contract', 'signer'],
    });

    if (!signature) {
      throw new NotFoundException('Signature not found');
    }

    const signer = await this.userRepository.findOne({
      where: { id: userId, organization_id: organizationId },
    });
    const assignedToUser = signature.signerId === userId;
    const assignedToEmail = !signature.signerId &&
      Boolean(signer?.email) &&
      signature.signerEmail.trim().toLowerCase() === signer.email.trim().toLowerCase();
    if (!signer || (!assignedToUser && !assignedToEmail)) {
      throw new ForbiddenException('Only the assigned signer can sign this request');
    }

    if (!dto.signatureData?.signature?.trim()) {
      throw new BadRequestException('A signature value is required');
    }

    if (signature.status !== SignatureStatus.PENDING) {
      throw new BadRequestException('Signature already processed');
    }

    if (signature.expiresAt && signature.expiresAt < new Date()) {
      signature.status = SignatureStatus.EXPIRED;
      await this.contractSignatureRepository.save(signature);
      throw new BadRequestException('Signature request has expired');
    }

    // Verify authentication if required
    if (signature.metadata?.authenticationMethod !== 'none') {
      // In production, verify OTP, SMS, etc.
    }

    signature.status = SignatureStatus.SIGNED;
    signature.signedAt = new Date();
    signature.signatureData = {
      ...(signature.signatureData || {}),
      ...(dto.signatureData || {}),
      signedAt: new Date(),
      ipAddress: dto.ipAddress,
      userAgent: dto.userAgent,
      geolocation: dto.geolocation,
      certificate: dto.certificate,
    };

    const savedSignature = await this.contractSignatureRepository.save(signature);

    // Check if all signatures complete
    await this.checkAllSignaturesComplete(organizationId, signature.contractId);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_SIGNED',
      resourceType: 'contract_signature',
      resourceId: signatureId,
      metadata: { contractId: signature.contractId },
    });

    this.eventEmitter.emit('contract.signed', { signature: savedSignature, contractId: signature.contractId });

    return savedSignature;
  }

  private async checkAllSignaturesComplete(organizationId: string, contractId: string): Promise<void> {
    const signatures = await this.contractSignatureRepository.find({
      where: { contractId, organizationId },
    });

    const allSigned = signatures.every(s => s.status === SignatureStatus.SIGNED);
    const anyDeclined = signatures.some(s => s.status === SignatureStatus.DECLINED);

    const contract = await this.contractRepository.findOneBy({ id: contractId });

    if (anyDeclined) {
      contract.status = ContractStatus.CANCELLED;
      contract.terminatedAt = new Date();
      contract.terminationReason = 'Signature declined';
    } else if (allSigned && signatures.length > 0) {
      contract.status = ContractStatus.EXECUTED;
      contract.executedAt = new Date();
    } else if (signatures.some(s => s.status === SignatureStatus.PENDING)) {
      contract.status = ContractStatus.PARTIALLY_SIGNED;
    }

    await this.contractRepository.save(contract);
  }

  async getContractSignatures(
    organizationId: string,
    contractId: string,
    query: ContractSignatureQueryDto,
  ): Promise<{ data: ContractSignature[]; total: number }> {
    await this.getContract(organizationId, contractId);

    const qb = this.contractSignatureRepository
      .createQueryBuilder('signature')
      .where('signature.contractId = :contractId', { contractId })
      .andWhere('signature.organizationId = :organizationId', { organizationId });

    if (query.status) {
      qb.andWhere('signature.status = :status', { status: query.status });
    }

    const total = await qb.getCount();
    qb.orderBy('signature.signingOrder', 'ASC');
    const data = await qb.getMany();

    return { data, total };
  }

  // ==================== CONTRACT AMENDMENTS ====================

  async createContractAmendment(
    organizationId: string,
    userId: string,
    contractId: string,
    dto: CreateContractAmendmentDto,
  ): Promise<ContractAmendment> {
    const contract = await this.getContract(organizationId, contractId);
    await this.checkContractPermission(contract, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });
    const changes = dto.changes || [];
    for (const change of changes) {
      this.assertAmendablePath(change.path);
    }
    const modifiedTerms = Object.fromEntries(
      changes.map((change) => [change.path, { old_value: change.oldValue, new_value: change.newValue }]),
    );
    const valueChange = changes.find((change) => change.path === 'value');
    const oldValue = Number(valueChange?.oldValue || 0);
    const newValue = Number(valueChange?.newValue || 0);
    const expirationChange = changes.find((change) => change.path === 'expirationDate');
    const amendmentType = expirationChange
      ? new Date(expirationChange.newValue) >= new Date(expirationChange.oldValue)
        ? AmendmentType.TERM_EXTENSION
        : AmendmentType.TERM_REDUCTION
      : valueChange
        ? AmendmentType.PRICE_CHANGE
        : AmendmentType.TERMS_CHANGE;

    const amendment = this.contractAmendmentRepository.create({
      amendmentNumber: `AM-${crypto.randomBytes(12).toString('hex').toUpperCase()}`,
      contractId,
      organizationId,
      title: dto.title,
      description: dto.description,
      type: amendmentType,
      modifiedTerms,
      changesSummary: changes.map((change) => change.description || change.path).join('; '),
      reason: dto.reason,
      effectiveDate: dto.effectiveDate,
      valueChange: valueChange ? newValue - oldValue : 0,
      newTotalValue: valueChange ? newValue : Number(contract.value || 0),
      newExpirationDate: expirationChange ? new Date(expirationChange.newValue) : undefined,
      status: AmendmentStatus.DRAFT,
      createdBy: user,
      createdById: userId,
      metadata: {
        changes,
        version: contract.currentVersion + 1,
        previousVersion: contract.currentVersion,
        targetVersion: contract.currentVersion + 1,
      },
    });

    const savedAmendment = await this.contractAmendmentRepository.save(amendment);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_AMENDMENT_CREATED',
      resourceType: 'contract_amendment',
      resourceId: savedAmendment.id,
      metadata: { contractId, version: savedAmendment.metadata?.targetVersion },
    });

    this.eventEmitter.emit('contract.amendment.created', { amendment: savedAmendment, contractId, userId });

    return savedAmendment;
  }

  async getContractAmendments(
    organizationId: string,
    contractId: string,
    query: ContractAmendmentQueryDto,
  ): Promise<{ data: ContractAmendment[]; total: number }> {
    await this.getContract(organizationId, contractId);

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const qb = this.contractAmendmentRepository
      .createQueryBuilder('amendment')
      .leftJoinAndSelect('amendment.createdBy', 'createdBy')
      .leftJoinAndSelect('amendment.approvedBy', 'approvedBy')
      .where('amendment.contractId = :contractId', { contractId })
      .andWhere('amendment.organizationId = :organizationId', { organizationId });

    if (query.status) qb.andWhere('amendment.status = :status', { status: query.status });

    const total = await qb.getCount();
    const data = await qb
      .orderBy('amendment.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { data, total };
  }

  async executeAmendment(
    organizationId: string,
    userId: string,
    amendmentId: string,
  ): Promise<ContractAmendment> {
    const amendment = await this.contractAmendmentRepository.findOne({
      where: { id: amendmentId, organizationId },
      relations: ['contract'],
    });

    if (!amendment) {
      throw new NotFoundException('Amendment not found');
    }

    if (amendment.status !== AmendmentStatus.APPROVED) {
      throw new BadRequestException('Amendment must be approved before execution');
    }

    await this.checkContractPermission(amendment.contract, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Apply changes to contract
    const contract = amendment.contract;
    for (const [path, change] of Object.entries(amendment.modifiedTerms || {}) as Array<[string, { old_value: any; new_value: any }]>) {
      this.applyChangeToContract(contract, {
        path,
        newValue: change.new_value,
      });
    }

    contract.currentVersion = Number(amendment.metadata?.targetVersion) || contract.currentVersion + 1;
    contract.lastReviewedAt = new Date();
    contract.reviewedById = userId;

    await this.contractRepository.save(contract);

    amendment.status = AmendmentStatus.EXECUTED;
    amendment.executedAt = new Date();
    amendment.executedBy = user;
    amendment.executedById = userId;

    const savedAmendment = await this.contractAmendmentRepository.save(amendment);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_AMENDMENT_EXECUTED',
      resourceType: 'contract_amendment',
      resourceId: amendmentId,
      metadata: { contractId: amendment.contractId, version: amendment.metadata?.targetVersion },
    });

    this.eventEmitter.emit('contract.amendment.executed', { amendment: savedAmendment, contractId: amendment.contractId, userId });

    return savedAmendment;
  }

  private assertAmendablePath(path: string): void {
    const amendableFields = new Set([
      'title', 'description', 'type', 'riskLevel', 'value', 'currency',
      'effectiveDate', 'expirationDate', 'renewalType', 'renewalNoticeDays',
      'autoRenewalPeriodMonths', 'renewalTerms', 'paymentTerms', 'deliverables',
      'milestones', 'sla', 'terms', 'parties', 'metadata',
    ]);
    if (!amendableFields.has(path)) {
      throw new BadRequestException(`Contract field cannot be amended: ${path}`);
    }
  }

  private applyChangeToContract(contract: Contract, change: { path: string; newValue: any }): void {
    this.assertAmendablePath(change.path);
    (contract as unknown as Record<string, any>)[change.path] = change.newValue;
  }

  // ==================== CONTRACT MILESTONES ====================

  async createContractMilestone(
    organizationId: string,
    userId: string,
    contractId: string,
    dto: CreateContractMilestoneDto,
  ): Promise<ContractMilestone> {
    const contract = await this.getContract(organizationId, contractId);
    await this.checkContractPermission(contract, userId, 'edit');

    const milestone = this.contractMilestoneRepository.create({
      milestone_number: `M-${crypto.randomBytes(12).toString('hex').toUpperCase()}`,
      contract_id: contractId,
      organization_id: organizationId,
      title: dto.name,
      description: dto.description,
      type: this.inferMilestoneType(dto.name),
      due_date: dto.dueDate,
      amount: dto.value || 0,
      currency: dto.currency || contract.currency,
      status: MilestoneStatus.PENDING,
      deliverables: dto.deliverables?.length ? JSON.stringify(dto.deliverables) : null,
      acceptance_criteria: dto.acceptanceCriteria,
      created_by_id: userId,
      metadata: { dependencies: dto.dependencies || [] },
    });

    const savedMilestone = await this.contractMilestoneRepository.save(milestone);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_MILESTONE_CREATED',
      resourceType: 'contract_milestone',
      resourceId: savedMilestone.id,
      metadata: { contractId, dueDate: dto.dueDate, milestoneNumber: savedMilestone.milestone_number },
    });

    this.eventEmitter.emit('contract.milestone.created', { milestone: savedMilestone, contractId, userId });

    return savedMilestone;
  }

  private inferMilestoneType(name: string): MilestoneType {
    const normalized = String(name || '').toLowerCase();
    if (normalized.includes('payment') || normalized.includes('invoice')) return MilestoneType.PAYMENT;
    if (normalized.includes('deliver')) return MilestoneType.DELIVERY;
    if (normalized.includes('accept')) return MilestoneType.ACCEPTANCE;
    if (normalized.includes('review')) return MilestoneType.REVIEW;
    if (normalized.includes('approv')) return MilestoneType.APPROVAL;
    if (normalized.includes('training')) return MilestoneType.TRAINING;
    if (normalized.includes('test')) return MilestoneType.TESTING;
    if (normalized.includes('go live') || normalized.includes('launch')) return MilestoneType.GO_LIVE;
    if (normalized.includes('document')) return MilestoneType.DOCUMENTATION;
    if (normalized.includes('sign')) return MilestoneType.SIGN_OFF;
    return MilestoneType.OTHER;
  }

  // ==================== CONTRACT LINES ====================

  async createContractLine(
    organizationId: string,
    userId: string,
    contractId: string,
    dto: CreateContractLineDto,
  ): Promise<ContractLine> {
    const contract = await this.getContract(organizationId, contractId);
    await this.checkContractPermission(contract, userId, 'edit');

    const line = this.contractLineRepository.create({
      contract_id: contractId,
      organization_id: organizationId,
      line_number: dto.lineNumber,
      line_type: dto.type,
      description: dto.description,
      quantity: dto.quantity,
      unit_of_measure: dto.unitOfMeasure,
      unit_price: dto.unitPrice,
      total_price: dto.quantity * dto.unitPrice,
      net_price: dto.quantity * dto.unitPrice,
      start_date: dto.startDate,
      end_date: dto.endDate,
      metadata: { ...(dto.metadata || {}), currency: dto.currency || contract.currency, status: LineStatus.ACTIVE },
    });

    const savedLine = await this.contractLineRepository.save(line);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_LINE_CREATED',
      resourceType: 'contract_line',
      resourceId: savedLine.id,
      metadata: { contractId, type: dto.type },
    });

    this.eventEmitter.emit('contract.line.created', { line: savedLine, contractId, userId });

    return savedLine;
  }

  // ==================== AI ANALYSIS ====================

  private async analyzeContractWithAI(contractId: string): Promise<void> {
    try {
      const contract = await this.contractRepository.findOneBy({ id: contractId });
      if (!contract) return;

      // Prepare contract text for analysis
      const contractText = this.prepareContractText(contract);

      // Call AI service for analysis
      const analysis = await this.aiMlService.analyzeContract({
        contractId,
        organizationId: contract.organizationId,
        userId: contract.ownerId,
        contractText,
        contractType: contract.type,
      });

      contract.aiAnalysis = {
        riskScore: analysis.riskScore,
        keyRisks: (analysis.keyRisks || []).map((risk: any) => typeof risk === 'string'
          ? { category: 'general', description: risk, severity: 'medium' as const }
          : risk),
        missingClauses: analysis.missingClauses,
        complianceGaps: analysis.complianceGaps,
        summary: analysis.summary,
        analyzedAt: new Date(),
        modelVersion: analysis.modelVersion,
      };

      await this.contractRepository.save(contract);

      this.eventEmitter.emit('contract.ai.analyzed', { contractId, analysis });
    } catch (error) {
      this.logger.error(`AI analysis failed for contract ${contractId}`, error);
    }
  }

  private prepareContractText(contract: Contract): string {
    return `
      Title: ${contract.title}
      Type: ${contract.type}
      Description: ${contract.description || ''}
      Value: ${contract.value} ${contract.currency}
      Terms: ${JSON.stringify(contract.terms, null, 2)}
      Payment Terms: ${JSON.stringify(contract.paymentTerms, null, 2)}
      SLA: ${JSON.stringify(contract.sla, null, 2)}
      Deliverables: ${JSON.stringify(contract.deliverables, null, 2)}
      Milestones: ${JSON.stringify(contract.milestones, null, 2)}
      Parties: ${JSON.stringify(contract.parties, null, 2)}
    `;
  }

  async reanalyzeContract(organizationId: string, userId: string, contractId: string): Promise<Contract> {
    const contract = await this.getContract(organizationId, contractId);
    await this.checkContractPermission(contract, userId, 'view');

    await this.analyzeContractWithAI(contractId);

    return this.getContract(organizationId, contractId);
  }

  // ==================== RENEWAL MANAGEMENT ====================

  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async checkContractRenewals(): Promise<void> {
    const now = new Date();
    const thirtyDaysLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const contracts = await this.contractRepository.find({
      where: {
        status: In([ContractStatus.ACTIVE, ContractStatus.EXECUTED]),
        renewalType: In([RenewalType.AUTO_RENEW, RenewalType.MANUAL_RENEW, RenewalType.EVERGREEN]),
        expirationDate: Between(now, thirtyDaysLater),
      },
    });

    for (const contract of contracts) {
      await this.processRenewalNotice(contract);
    }
  }

  private async processRenewalNotice(contract: Contract): Promise<void> {
    const noticeDays = contract.renewalNoticeDays || 30;
    const noticeDate = new Date(contract.expirationDate.getTime() - noticeDays * 24 * 60 * 60 * 1000);

    if (noticeDate <= new Date()) {
      // Send renewal notification
      await this.notificationsService.send({
        userId: contract.ownerId,
        organizationId: contract.organizationId,
        type: 'CONTRACT_RENEWAL_NOTICE',
        title: `Contract Renewal Notice: ${contract.title}`,
        message: `Contract ${contract.contractNumber} expires on ${contract.expirationDate.toDateString()}. Renewal type: ${contract.renewalType}`,
        metadata: { contractId: contract.id, expirationDate: contract.expirationDate },
      });

      // Notify supplier if linked
      if (contract.supplierId) {
        await this.notificationsService.send({
          organizationId: contract.organizationId,
          type: 'CONTRACT_RENEWAL_NOTICE',
          title: `Contract Renewal Notice: ${contract.title}`,
          message: `Your contract ${contract.contractNumber} with ${contract.organization?.name} expires on ${contract.expirationDate.toDateString()}`,
          metadata: { contractId: contract.id, supplierId: contract.supplierId },
        });
      }

      this.eventEmitter.emit('contract.renewal.notice', { contract });
    }
  }

  async initiateRenewal(
    organizationId: string,
    userId: string,
    contractId: string,
    dto: { renewalType?: RenewalType; newExpirationDate?: Date; termsChanges?: string },
  ): Promise<Contract> {
    const contract = await this.getContract(organizationId, contractId);
    await this.checkContractPermission(contract, userId, 'edit');

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    // Create amendment for renewal
    const amendment = this.contractAmendmentRepository.create({
      amendmentNumber: `AM-${crypto.randomBytes(12).toString('hex').toUpperCase()}`,
      contractId,
      organizationId,
      title: `Renewal - ${contract.title}`,
      description: `Contract renewal initiated`,
      type: AmendmentType.RENEWAL,
      modifiedTerms: dto.newExpirationDate
        ? {
            expirationDate: {
              old_value: contract.expirationDate,
              new_value: dto.newExpirationDate,
            },
          }
        : {},
      changesSummary: dto.newExpirationDate
        ? `Expiration date changed to ${dto.newExpirationDate.toISOString().slice(0, 10)}`
        : 'Renewal terms updated',
      reason: dto.termsChanges || 'Contract renewal',
      effectiveDate: new Date(),
      newExpirationDate: dto.newExpirationDate,
      status: AmendmentStatus.EXECUTED,
      createdBy: user,
      createdById: userId,
      executedBy: user,
      executedById: userId,
      executedAt: new Date(),
      metadata: {
        changes: dto.newExpirationDate
          ? [{ path: 'expirationDate', oldValue: contract.expirationDate, newValue: dto.newExpirationDate }]
          : [],
        version: contract.currentVersion + 1,
        previousVersion: contract.currentVersion,
        targetVersion: contract.currentVersion + 1,
        renewalType: dto.renewalType,
      },
    });

    await this.contractAmendmentRepository.save(amendment);

    if (dto.renewalType) {
      contract.renewalType = dto.renewalType;
    }
    if (dto.newExpirationDate) {
      contract.expirationDate = dto.newExpirationDate;
    }
    contract.currentVersion += 1;
    contract.renewalTerms = {
      ...contract.renewalTerms,
      renewalCount: (contract.renewalTerms?.renewalCount || 0) + 1,
    };

    const savedContract = await this.contractRepository.save(contract);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACT_RENEWAL_INITIATED',
      resourceType: 'contract',
      resourceId: contractId,
      metadata: { newExpirationDate: dto.newExpirationDate, renewalType: dto.renewalType },
    });

    this.eventEmitter.emit('contract.renewal.initiated', { contract: savedContract, userId });

    return savedContract;
  }

  // ==================== COMPLIANCE CHECKING ====================

  async checkContractCompliance(organizationId: string, contractId: string): Promise<any> {
    const contract = await this.getContract(organizationId, contractId);

    const checks = {
      gdpr: this.checkGDPRCompliance(contract),
      fcpa: this.checkFCPACompliance(contract),
      sanctions: this.checkSanctionsCompliance(contract),
      esg: this.checkESGCompliance(contract),
      dataProtection: this.checkDataProtection(contract),
      exportControl: this.checkExportControl(contract),
      antiCorruption: this.checkAntiCorruption(contract),
    };

    const failedChecks = Object.entries(checks).filter(([, result]) => !result.passed);

    return {
      contractId,
      overallCompliant: failedChecks.length === 0,
      checks,
      failedCount: failedChecks.length,
      recommendations: failedChecks.map(([name, result]) => ({
        area: name,
        issue: result.issue,
        recommendation: result.recommendation,
      })),
    };
  }

  private checkGDPRCompliance(contract: Contract): { passed: boolean; issue?: string; recommendation?: string } {
    if (contract.terms?.dataProtection) return { passed: true };
    return {
      passed: false,
      issue: 'No data protection clause found',
      recommendation: 'Add GDPR-compliant data processing terms',
    };
  }

  private checkFCPACompliance(contract: Contract): { passed: boolean; issue?: string; recommendation?: string } {
    if (contract.terms?.antiCorruption) return { passed: true };
    return {
      passed: false,
      issue: 'No anti-corruption clause found',
      recommendation: 'Add FCPA/UK Bribery Act compliance clause',
    };
  }

  private checkSanctionsCompliance(contract: Contract): { passed: boolean; issue?: string; recommendation?: string } {
    if (contract.terms?.exportControl) return { passed: true };
    return {
      passed: false,
      issue: 'No export control/sanctions clause found',
      recommendation: 'Add sanctions screening and export control compliance terms',
    };
  }

  private checkESGCompliance(contract: Contract): { passed: boolean; issue?: string; recommendation?: string } {
    if (contract.terms?.complianceRequirements?.some((r: string) => r.toLowerCase().includes('esg'))) {
      return { passed: true };
    }
    return {
      passed: false,
      issue: 'No ESG compliance requirements specified',
      recommendation: 'Add ESG/sustainability clauses',
    };
  }

  private checkDataProtection(contract: Contract): { passed: boolean; issue?: string; recommendation?: string } {
    return this.checkGDPRCompliance(contract);
  }

  private checkExportControl(contract: Contract): { passed: boolean; issue?: string; recommendation?: string } {
    return this.checkSanctionsCompliance(contract);
  }

  private checkAntiCorruption(contract: Contract): { passed: boolean; issue?: string; recommendation?: string } {
    return this.checkFCPACompliance(contract);
  }

  // ==================== ANALYTICS & REPORTING ====================

  async getContractStats(organizationId: string): Promise<ContractStats> {
    const contracts = await this.contractRepository.find({
      where: { organizationId },
    });

    const stats: ContractStats = {
      totalContracts: contracts.length,
      activeContracts: 0,
      draftContracts: 0,
      pendingApproval: 0,
      pendingSignature: 0,
      expiringSoon: 0,
      expired: 0,
      totalValue: 0,
      byType: {},
      byStatus: {},
      byRiskLevel: {},
    };

    const now = new Date();
    const thirtyDaysLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    for (const contract of contracts) {
      stats.byType[contract.type] = (stats.byType[contract.type] || 0) + 1;
      stats.byStatus[contract.status] = (stats.byStatus[contract.status] || 0) + 1;
      stats.byRiskLevel[contract.riskLevel] = (stats.byRiskLevel[contract.riskLevel] || 0) + 1;

      if (contract.value) {
        stats.totalValue += contract.value;
      }

      switch (contract.status) {
        case ContractStatus.ACTIVE:
        case ContractStatus.EXECUTED:
          stats.activeContracts++;
          if (contract.expirationDate && contract.expirationDate <= thirtyDaysLater) {
            stats.expiringSoon++;
          }
          break;
        case ContractStatus.DRAFT:
          stats.draftContracts++;
          break;
        case ContractStatus.PENDING_APPROVAL:
        case ContractStatus.UNDER_REVIEW:
          stats.pendingApproval++;
          break;
        case ContractStatus.PENDING_SIGNATURE:
        case ContractStatus.PARTIALLY_SIGNED:
          stats.pendingSignature++;
          break;
        case ContractStatus.EXPIRED:
          stats.expired++;
          break;
      }
    }

    return stats;
  }

  async getContractAnalytics(organizationId: string, filters?: { type?: ContractType; dateFrom?: Date; dateTo?: Date }): Promise<any> {
    const qb = this.contractRepository.createQueryBuilder('contract')
      .where('contract.organizationId = :organizationId', { organizationId });

    if (filters?.type) {
      qb.andWhere('contract.type = :type', { type: filters.type });
    }
    if (filters?.dateFrom) {
      qb.andWhere('contract.createdAt >= :dateFrom', { dateFrom: filters.dateFrom });
    }
    if (filters?.dateTo) {
      qb.andWhere('contract.createdAt <= :dateTo', { dateTo: filters.dateTo });
    }

    const contracts = await qb.getMany();

    // Cycle time analysis
    const cycleTimes = contracts
      .filter(c => c.executedAt && c.createdAt)
      .map(c => (c.executedAt!.getTime() - c.createdAt.getTime()) / (1000 * 60 * 60 * 24));

    const avgCycleTime = cycleTimes.length > 0
      ? cycleTimes.reduce((a, b) => a + b, 0) / cycleTimes.length
      : 0;

    // Value by type
    const valueByType: Record<string, number> = {};
    for (const contract of contracts) {
      if (contract.value) {
        valueByType[contract.type] = (valueByType[contract.type] || 0) + contract.value;
      }
    }

    // Status distribution
    const statusDist: Record<string, number> = {};
    for (const contract of contracts) {
      statusDist[contract.status] = (statusDist[contract.status] || 0) + 1;
    }

    // Risk distribution
    const riskDist: Record<string, number> = {};
    for (const contract of contracts) {
      riskDist[contract.riskLevel] = (riskDist[contract.riskLevel] || 0) + 1;
    }

    // Expiring contracts
    const now = new Date();
    const expiring = contracts.filter(c =>
      c.expirationDate &&
      c.expirationDate > now &&
      c.expirationDate <= new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000) &&
      [ContractStatus.ACTIVE, ContractStatus.EXECUTED].includes(c.status)
    );

    return {
      totalContracts: contracts.length,
      totalValue: contracts.reduce((sum, c) => sum + (c.value || 0), 0),
      avgCycleTimeDays: Math.round(avgCycleTime * 10) / 10,
      valueByType,
      statusDistribution: statusDist,
      riskDistribution: riskDist,
      expiringSoon: expiring.length,
      expiringContracts: expiring.map(c => ({
        id: c.id,
        contractNumber: c.contractNumber,
        title: c.title,
        expirationDate: c.expirationDate,
        value: c.value,
      })),
    };
  }

  async getApprovalMetrics(organizationId: string): Promise<ApprovalMetrics> {
    const approvals = await this.contractApprovalRepository.find({
      where: { organizationId },
    });

    const metrics: ApprovalMetrics = {
      totalApprovals: approvals.length,
      pending: 0,
      approved: 0,
      rejected: 0,
      averageTimeHours: 0,
    };

    let totalHours = 0;
    let completedCount = 0;

    for (const approval of approvals) {
      switch (approval.status) {
        case ApprovalStatus.PENDING:
          metrics.pending++;
          break;
        case ApprovalStatus.APPROVED:
          metrics.approved++;
          if (approval.completedAt && approval.createdAt) {
            totalHours += (approval.completedAt.getTime() - approval.createdAt.getTime()) / (1000 * 60 * 60);
            completedCount++;
          }
          break;
        case ApprovalStatus.REJECTED:
          metrics.rejected++;
          if (approval.metadata?.rejectedAt && approval.createdAt) {
            totalHours += (new Date(approval.metadata.rejectedAt).getTime() - approval.createdAt.getTime()) / (1000 * 60 * 60);
            completedCount++;
          }
          break;
      }
    }

    metrics.averageTimeHours = completedCount > 0 ? Math.round(totalHours / completedCount * 10) / 10 : 0;

    return metrics;
  }

  // ==================== PERMISSION CHECKS ====================

  private async checkContractPermission(
    contract: Contract,
    userId: string,
    requiredPermission: 'view' | 'edit' | 'owner',
  ): Promise<void> {
    const user = await this.userRepository.findOne({
      where: { id: userId, organization_id: contract.organizationId },
    });
    if (!user) {
      throw new ForbiddenException('User is not a member of this organization');
    }

    const roleAliases: Record<string, string> = {
      workspace_owner: 'org_admin',
      admin: 'org_admin',
      super_admin: 'owner',
    };
    const normalizedRole = String(user.role || '').toLowerCase();
    const role = roleAliases[normalizedRole] || normalizedRole;
    const isOwner = contract.ownerId === userId || contract.createdById === userId;

    if (requiredPermission === 'owner') {
      if (!isOwner) {
        throw new ForbiddenException('Only the contract owner can perform this action');
      }
    } else if (requiredPermission === 'edit') {
      const canManageContracts = ['owner', 'org_admin', 'procurement_manager', 'contract_manager'].includes(role);
      if (!isOwner && !canManageContracts) {
        throw new ForbiddenException('You do not have permission to edit this contract');
      }
    }
    // view permission - all organization members can view
  }

  // ==================== BULK OPERATIONS ====================

  async bulkUpdateStatus(
    organizationId: string,
    userId: string,
    contractIds: string[],
    status: ContractStatus,
  ): Promise<Contract[]> {
    const contracts = await this.contractRepository.find({
      where: { id: In(contractIds), organizationId },
    });

    if (contracts.length !== contractIds.length) {
      throw new BadRequestException('One or more contracts not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    for (const contract of contracts) {
      await this.checkContractPermission(contract, userId, 'edit');
      contract.status = status;
      contract.updatedBy = user;
    }

    const savedContracts = await this.contractRepository.save(contracts);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'CONTRACTS_BULK_STATUS_UPDATE',
      resourceType: 'contract',
      resourceId: 'bulk',
      metadata: { contractIds, newStatus: status },
    });

    this.eventEmitter.emit('contracts.bulk.updated', { contracts: savedContracts, userId });

    return savedContracts;
  }

  async exportContracts(organizationId: string, userId: string, query: ContractQueryDto): Promise<any[]> {
    const { data: contracts } = await this.getContracts(organizationId, { ...query, limit: 10000 });

    return contracts.map(c => ({
      contractNumber: c.contractNumber,
      title: c.title,
      type: c.type,
      status: c.status,
      riskLevel: c.riskLevel,
      value: c.value,
      currency: c.currency,
      effectiveDate: c.effectiveDate,
      expirationDate: c.expirationDate,
      renewalType: c.renewalType,
      supplierName: c.supplier?.name,
      ownerName: c.owner ? `${c.owner.first_name} ${c.owner.last_name}`.trim() : undefined,
      createdAt: c.createdAt,
      executedAt: c.executedAt,
    }));
  }
}
