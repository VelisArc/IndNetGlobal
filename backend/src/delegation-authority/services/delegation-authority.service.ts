import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DelegationRule,
  DelegationRuleStatus,
  DelegationRuleType,
} from '../entities/delegation-rule.entity';
import {
  DelegationRequest,
  DelegationRequestStatus,
  DelegationRequestType,
} from '../entities/delegation-request.entity';
import {
  AuthorityMatrix,
  AuthorityMatrixStatus,
  AuthorityMatrixType,
} from '../entities/authority-matrix.entity';
import {
  CreateDelegationRuleDto,
  UpdateDelegationRuleDto,
  ListDelegationRulesDto,
  CreateDelegationRequestDto,
  UpdateDelegationRequestStatusDto,
  ListDelegationRequestsDto,
  CreateAuthorityMatrixDto,
  UpdateAuthorityMatrixDto,
  ListAuthorityMatrixDto,
} from '../dto';

@Injectable()
export class DelegationAuthorityService {
  private readonly logger = new Logger(DelegationAuthorityService.name);

  constructor(
    @InjectRepository(DelegationRule)
    private readonly ruleRepository: Repository<DelegationRule>,
    @InjectRepository(DelegationRequest)
    private readonly requestRepository: Repository<DelegationRequest>,
    @InjectRepository(AuthorityMatrix)
    private readonly matrixRepository: Repository<AuthorityMatrix>,
  ) {}

  // ---------- Delegation Rules ----------

  async createRule(
    organizationId: string,
    dto: CreateDelegationRuleDto,
    userId: string,
  ): Promise<DelegationRule> {
    const existing = await this.ruleRepository.findOne({
      where: { organizationId, ruleCode: dto.ruleCode },
    });
    if (existing) throw new BadRequestException(`Rule code ${dto.ruleCode} already exists`);

    const rule = this.ruleRepository.create({
      ...dto,
      organizationId,
      status: dto.status ?? DelegationRuleStatus.DRAFT,
    });
    return await this.ruleRepository.save(rule);
  }

  async listRules(
    organizationId: string,
    filters: ListDelegationRulesDto,
  ): Promise<{ data: DelegationRule[]; total: number }> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const skip = (page - 1) * limit;

    const query = this.ruleRepository
      .createQueryBuilder('r')
      .where('r.organizationId = :organizationId', { organizationId });

    if (filters.status) query.andWhere('r.status = :status', { status: filters.status });
    if (filters.ruleType) query.andWhere('r.ruleType = :type', { type: filters.ruleType });
    if (filters.scope) query.andWhere('r.scope = :scope', { scope: filters.scope });
    if (filters.delegatorId) query.andWhere('r.delegatorId = :delegatorId', { delegatorId: filters.delegatorId });
    if (filters.delegateeId) query.andWhere('r.delegateeId = :delegateeId', { delegateeId: filters.delegateeId });
    if (filters.search) {
      query.andWhere('(r.name ILIKE :search OR r.ruleCode ILIKE :search OR r.description ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    const [data, total] = await query.orderBy('r.createdAt', 'DESC').skip(skip).take(limit).getManyAndCount();
    return { data, total };
  }

  async findRuleById(organizationId: string, id: string): Promise<DelegationRule> {
    const rule = await this.ruleRepository.findOne({ where: { id, organizationId } });
    if (!rule) throw new NotFoundException(`Delegation rule not found: ${id}`);
    return rule;
  }

  async updateRule(
    organizationId: string,
    id: string,
    dto: UpdateDelegationRuleDto,
  ): Promise<DelegationRule> {
    const rule = await this.findRuleById(organizationId, id);
    Object.assign(rule, dto);
    return await this.ruleRepository.save(rule);
  }

  async deleteRule(organizationId: string, id: string): Promise<void> {
    const rule = await this.findRuleById(organizationId, id);
    await this.ruleRepository.remove(rule);
  }

  // ---------- Delegation Requests ----------

  async createRequest(
    organizationId: string,
    dto: CreateDelegationRequestDto,
    userId: string,
  ): Promise<DelegationRequest> {
    const rule = await this.ruleRepository.findOne({
      where: { id: dto.delegationRuleId, organizationId },
    });
    if (!rule) throw new NotFoundException(`Delegation rule not found: ${dto.delegationRuleId}`);

    const count = await this.requestRepository.count({ where: { organizationId } });
    const requestNumber = `DR-${Date.now().toString(36).toUpperCase()}-${String(count + 1).padStart(4, '0')}`;

    const request = this.requestRepository.create({
      ...dto,
      organizationId,
      requestNumber,
      status: DelegationRequestStatus.PENDING,
      delegatorId: userId,
    });
    return await this.requestRepository.save(request);
  }

  async listRequests(
    organizationId: string,
    filters: ListDelegationRequestsDto,
  ): Promise<{ data: DelegationRequest[]; total: number }> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const skip = (page - 1) * limit;

    const query = this.requestRepository
      .createQueryBuilder('r')
      .where('r.organizationId = :organizationId', { organizationId });

    if (filters.status) query.andWhere('r.status = :status', { status: filters.status });
    if (filters.requestType) query.andWhere('r.requestType = :type', { type: filters.requestType });
    if (filters.delegatorId) query.andWhere('r.delegatorId = :delegatorId', { delegatorId: filters.delegatorId });
    if (filters.delegateeId) query.andWhere('r.delegateeId = :delegateeId', { delegateeId: filters.delegateeId });
    if (filters.delegationRuleId) query.andWhere('r.delegationRuleId = :ruleId', { ruleId: filters.delegationRuleId });
    if (filters.search) {
      query.andWhere('(r.requestNumber ILIKE :search OR r.businessJustification ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    const [data, total] = await query.orderBy('r.requestedAt', 'DESC').skip(skip).take(limit).getManyAndCount();
    return { data, total };
  }

  async findRequestById(organizationId: string, id: string): Promise<DelegationRequest> {
    const request = await this.requestRepository.findOne({ where: { id, organizationId } });
    if (!request) throw new NotFoundException(`Delegation request not found: ${id}`);
    return request;
  }

  async updateRequestStatus(
    organizationId: string,
    id: string,
    dto: UpdateDelegationRequestStatusDto,
    approverId: string,
  ): Promise<DelegationRequest> {
    const request = await this.findRequestById(organizationId, id);
    if (request.status !== DelegationRequestStatus.PENDING) {
      throw new BadRequestException('Only pending requests can be decided');
    }

    request.status = dto.status;
    request.approverId = approverId;
    request.approvalNotes = dto.approvalNotes ?? null;
    request.decidedAt = new Date();
    return await this.requestRepository.save(request);
  }

  async deleteRequest(organizationId: string, id: string): Promise<void> {
    const request = await this.findRequestById(organizationId, id);
    await this.requestRepository.remove(request);
  }

  // ---------- Authority Matrix ----------

  async createMatrix(
    organizationId: string,
    dto: CreateAuthorityMatrixDto,
    userId: string,
  ): Promise<AuthorityMatrix> {
    const existing = await this.matrixRepository.findOne({
      where: { organizationId, matrixCode: dto.matrixCode },
    });
    if (existing) throw new BadRequestException(`Matrix code ${dto.matrixCode} already exists`);

    const matrix = this.matrixRepository.create({
      ...dto,
      organizationId,
      status: dto.status ?? AuthorityMatrixStatus.DRAFT,
      createdById: userId,
    });
    return await this.matrixRepository.save(matrix);
  }

  async listMatrix(
    organizationId: string,
    filters: ListAuthorityMatrixDto,
  ): Promise<{ data: AuthorityMatrix[]; total: number }> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const skip = (page - 1) * limit;

    const query = this.matrixRepository
      .createQueryBuilder('m')
      .where('m.organizationId = :organizationId', { organizationId });

    if (filters.status) query.andWhere('m.status = :status', { status: filters.status });
    if (filters.matrixType) query.andWhere('m.matrixType = :type', { type: filters.matrixType });
    if (filters.roleId) query.andWhere('m.roleId = :roleId', { roleId: filters.roleId });
    if (filters.search) {
      query.andWhere('(m.name ILIKE :search OR m.matrixCode ILIKE :search OR m.roleName ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    const [data, total] = await query.orderBy('m.createdAt', 'DESC').skip(skip).take(limit).getManyAndCount();
    return { data, total };
  }

  async findMatrixById(organizationId: string, id: string): Promise<AuthorityMatrix> {
    const matrix = await this.matrixRepository.findOne({ where: { id, organizationId } });
    if (!matrix) throw new NotFoundException(`Authority matrix entry not found: ${id}`);
    return matrix;
  }

  async updateMatrix(
    organizationId: string,
    id: string,
    dto: UpdateAuthorityMatrixDto,
  ): Promise<AuthorityMatrix> {
    const matrix = await this.findMatrixById(organizationId, id);
    Object.assign(matrix, dto);
    return await this.matrixRepository.save(matrix);
  }

  async deleteMatrix(organizationId: string, id: string): Promise<void> {
    const matrix = await this.findMatrixById(organizationId, id);
    await this.matrixRepository.remove(matrix);
  }

  // ---------- Authority Resolution ----------

  async resolveApprovalAuthority(
    organizationId: string,
    matrixType: AuthorityMatrixType,
    amount: number,
    roleId: string,
  ): Promise<{
    authorized: boolean;
    maxAmount: number;
    requiredApproverRoleId: string | null;
    requiresSecondaryApproval: boolean;
    matrix: AuthorityMatrix | null;
  }> {
    const matrix = await this.matrixRepository
      .createQueryBuilder('m')
      .where('m.organizationId = :organizationId', { organizationId })
      .andWhere('m.matrixType = :type', { type: matrixType })
      .andWhere('m.status = :status', { status: AuthorityMatrixStatus.ACTIVE })
      .andWhere('m.roleId = :roleId', { roleId })
      .andWhere('m.minAmount <= :amount', { amount })
      .andWhere('m.maxAmount >= :amount', { amount })
      .andWhere('(m.effectiveTo IS NULL OR m.effectiveTo >= NOW())')
      .andWhere('m.effectiveFrom <= NOW()')
      .getOne();

    if (!matrix) {
      return {
        authorized: false,
        maxAmount: 0,
        requiredApproverRoleId: null,
        requiresSecondaryApproval: false,
        matrix: null,
      };
    }

    return {
      authorized: true,
      maxAmount: matrix.maxAmount,
      requiredApproverRoleId: matrix.requiredApproverRoleId ?? null,
      requiresSecondaryApproval: matrix.requiresSecondaryApproval,
      matrix,
    };
  }

  async getStats(organizationId: string): Promise<{
    totalRules: number;
    activeRules: number;
    pendingRequests: number;
    approvedRequests: number;
    rejectedRequests: number;
    totalMatrixEntries: number;
    activeMatrixEntries: number;
  }> {
    const [rules, rulesTotal] = await this.ruleRepository.findAndCount({ where: { organizationId } });
    const activeRules = rules.filter((r) => r.status === DelegationRuleStatus.ACTIVE).length;

    const [requests, requestsTotal] = await this.requestRepository.findAndCount({ where: { organizationId } });
    const pendingRequests = requests.filter((r) => r.status === DelegationRequestStatus.PENDING).length;
    const approvedRequests = requests.filter((r) => r.status === DelegationRequestStatus.APPROVED).length;
    const rejectedRequests = requests.filter((r) => r.status === DelegationRequestStatus.REJECTED).length;

    const [matrix, matrixTotal] = await this.matrixRepository.findAndCount({ where: { organizationId } });
    const activeMatrixEntries = matrix.filter((m) => m.status === AuthorityMatrixStatus.ACTIVE).length;

    return {
      totalRules: rulesTotal,
      activeRules,
      pendingRequests,
      approvedRequests,
      rejectedRequests,
      totalMatrixEntries: matrixTotal,
      activeMatrixEntries,
    };
  }
}
