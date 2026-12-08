import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  RevenueLeakageCase,
  RevenueLeakageStatus,
  RevenueLeakageType,
  RevenueLeakageSeverity,
} from '../entities/revenue-leakage-case.entity';
import { RevenueLeakageLineItem, LeakageLineItemType } from '../entities/revenue-leakage-line-item.entity';
import {
  CreateRevenueLeakageCaseDto,
  UpdateRevenueLeakageCaseDto,
  ListRevenueLeakageCasesDto,
  AddLeakageLineItemDto,
  UpdateCaseStatusDto,
  RunLeakageDetectionDto,
} from '../dto';

@Injectable()
export class RevenueLeakageService {
  private readonly logger = new Logger(RevenueLeakageService.name);

  constructor(
    @InjectRepository(RevenueLeakageCase)
    private readonly caseRepository: Repository<RevenueLeakageCase>,
    @InjectRepository(RevenueLeakageLineItem)
    private readonly lineItemRepository: Repository<RevenueLeakageLineItem>,
  ) {}

  // ---------- Cases ----------

  async createCase(
    organizationId: string,
    dto: CreateRevenueLeakageCaseDto,
    userId: string,
  ): Promise<RevenueLeakageCase> {
    const count = await this.caseRepository.count({ where: { organizationId } });
    const caseNumber = `RL-${Date.now().toString(36).toUpperCase()}-${String(count + 1).padStart(4, '0')}`;

    const leakageCase = this.caseRepository.create({
      ...dto,
      organizationId,
      caseNumber,
      status: dto.status ?? RevenueLeakageStatus.OPEN,
      severity: dto.severity ?? RevenueLeakageSeverity.MEDIUM,
      recoveredAmount: 0,
      confirmedLeakageAmount: 0,
    });
    return await this.caseRepository.save(leakageCase);
  }

  async listCases(
    organizationId: string,
    filters: ListRevenueLeakageCasesDto,
  ): Promise<{ data: RevenueLeakageCase[]; total: number }> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const skip = (page - 1) * limit;

    const query = this.caseRepository
      .createQueryBuilder('c')
      .where('c.organizationId = :organizationId', { organizationId });

    if (filters.status) query.andWhere('c.status = :status', { status: filters.status });
    if (filters.leakageType) query.andWhere('c.leakageType = :type', { type: filters.leakageType });
    if (filters.severity) query.andWhere('c.severity = :severity', { severity: filters.severity });
    if (filters.customerId) query.andWhere('c.customerId = :customerId', { customerId: filters.customerId });
    if (filters.contractId) query.andWhere('c.contractId = :contractId', { contractId: filters.contractId });
    if (filters.ownerId) query.andWhere('c.ownerId = :ownerId', { ownerId: filters.ownerId });
    if (filters.assignedToId) query.andWhere('c.assignedToId = :assignedToId', { assignedToId: filters.assignedToId });
    if (filters.search) {
      query.andWhere('(c.caseNumber ILIKE :search OR c.title ILIKE :search OR c.description ILIKE :search OR c.customerName ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    const [data, total] = await query.orderBy('c.severity', 'ASC').addOrderBy('c.estimatedLeakageAmount', 'DESC').skip(skip).take(limit).getManyAndCount();
    return { data, total };
  }

  async findCaseById(organizationId: string, id: string): Promise<RevenueLeakageCase> {
    const leakageCase = await this.caseRepository.findOne({
      where: { id, organizationId },
      relations: ['lineItems'],
    });
    if (!leakageCase) throw new NotFoundException(`Revenue leakage case not found: ${id}`);
    return leakageCase;
  }

  async updateCase(
    organizationId: string,
    id: string,
    dto: UpdateRevenueLeakageCaseDto,
  ): Promise<RevenueLeakageCase> {
    const leakageCase = await this.findCaseById(organizationId, id);
    Object.assign(leakageCase, dto);
    return await this.caseRepository.save(leakageCase);
  }

  async deleteCase(organizationId: string, id: string): Promise<void> {
    const leakageCase = await this.findCaseById(organizationId, id);
    await this.caseRepository.remove(leakageCase);
  }

  // ---------- Line Items ----------

  async addLineItem(
    organizationId: string,
    caseId: string,
    dto: AddLeakageLineItemDto,
  ): Promise<RevenueLeakageLineItem> {
    const leakageCase = await this.findCaseById(organizationId, caseId);
    const leakageAmount = Math.max(0, dto.expectedAmount - dto.actualAmount);

    const lineItem = this.lineItemRepository.create({
      ...dto,
      organizationId,
      caseId,
      leakageAmount,
    });
    const savedItem = await this.lineItemRepository.save(lineItem);

    // Recompute case totals
    const items = await this.lineItemRepository.find({ where: { caseId, organizationId } });
    const totalExpected = items.reduce((s, i) => s + i.expectedAmount, 0);
    const totalActual = items.reduce((s, i) => s + i.actualAmount, 0);
    const totalLeakage = items.reduce((s, i) => s + i.leakageAmount, 0);

    leakageCase.estimatedLeakageAmount = totalLeakage;
    leakageCase.confirmedLeakageAmount = totalLeakage;
    await this.caseRepository.save(leakageCase);

    return savedItem;
  }

  // ---------- Case Status & Recovery ----------

  async updateCaseStatus(
    organizationId: string,
    id: string,
    dto: UpdateCaseStatusDto,
  ): Promise<RevenueLeakageCase> {
    const leakageCase = await this.findCaseById(organizationId, id);
    leakageCase.status = dto.status;
    if (dto.recoveredAmount !== undefined) {
      leakageCase.recoveredAmount = dto.recoveredAmount;
    }
    if (dto.rootCause) leakageCase.rootCause = dto.rootCause;
    if (dto.resolutionNotes) leakageCase.resolutionNotes = dto.resolutionNotes;

    if (dto.status === RevenueLeakageStatus.RECOVERED || dto.status === RevenueLeakageStatus.WRITTEN_OFF || dto.status === RevenueLeakageStatus.FALSE_POSITIVE) {
      leakageCase.resolvedAt = new Date();
    }

    return await this.caseRepository.save(leakageCase);
  }

  // ---------- Auto Detection ----------

  async runLeakageDetection(
    organizationId: string,
    dto: RunLeakageDetectionDto,
  ): Promise<{ casesCreated: number; totalLeakageAmount: number }> {
    // This is a detection engine that scans for revenue leakage patterns.
    // In production this would integrate with billing, invoicing, and contract modules.
    const casesCreated = 0;
    const totalLeakageAmount = 0;

    this.logger.log(`Revenue leakage detection run for org ${organizationId}: ${casesCreated} cases created, ${totalLeakageAmount} total amount`);

    return { casesCreated, totalLeakageAmount };
  }

  // ---------- Stats ----------

  async getStats(organizationId: string): Promise<{
    totalCases: number;
    openCases: number;
    investigatingCases: number;
    confirmedCases: number;
    recoveredCases: number;
    writtenOffCases: number;
    falsePositiveCases: number;
    totalEstimatedLeakage: number;
    totalRecoveredAmount: number;
    totalConfirmedLeakage: number;
    criticalCases: number;
  }> {
    const [cases, total] = await this.caseRepository.findAndCount({ where: { organizationId } });

    const openCases = cases.filter((c) => c.status === RevenueLeakageStatus.OPEN).length;
    const investigatingCases = cases.filter((c) => c.status === RevenueLeakageStatus.INVESTIGATING).length;
    const confirmedCases = cases.filter((c) => c.status === RevenueLeakageStatus.CONFIRMED).length;
    const recoveredCases = cases.filter((c) => c.status === RevenueLeakageStatus.RECOVERED).length;
    const writtenOffCases = cases.filter((c) => c.status === RevenueLeakageStatus.WRITTEN_OFF).length;
    const falsePositiveCases = cases.filter((c) => c.status === RevenueLeakageStatus.FALSE_POSITIVE).length;
    const criticalCases = cases.filter((c) => c.severity === RevenueLeakageSeverity.CRITICAL).length;

    const totalEstimatedLeakage = cases.reduce((s, c) => s + (c.estimatedLeakageAmount ?? 0), 0);
    const totalRecoveredAmount = cases.reduce((s, c) => s + (c.recoveredAmount ?? 0), 0);
    const totalConfirmedLeakage = cases.reduce((s, c) => s + (c.confirmedLeakageAmount ?? 0), 0);

    return {
      totalCases: total,
      openCases,
      investigatingCases,
      confirmedCases,
      recoveredCases,
      writtenOffCases,
      falsePositiveCases,
      totalEstimatedLeakage,
      totalRecoveredAmount,
      totalConfirmedLeakage,
      criticalCases,
    };
  }
}
