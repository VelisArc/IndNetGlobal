import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThan, MoreThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { TaxInvoice } from '../compliance/entities/tax-invoice.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

import {
  TradeFinanceArrangement,
  TradeFinanceProductType,
  TradeFinanceStatus,
  FinancingPartyRole,
  TradeFinanceTransaction,
  TradeFinanceDocument,
  TradeFinanceFinancier,
  TradeFinanceCreditLimit,
} from './entities';

import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { AiIntelligenceService } from '../ai-intelligence/ai-intelligence.service';
import { RiskService } from '../risk/risk.service';

interface CreateArrangementDto {
  productType: TradeFinanceProductType;
  purchaseOrderId?: string;
  invoiceId?: string;
  supplierId?: string;
  financierId?: string;
  principalAmount: number;
  interestRate: number;
  discountRate?: number;
  feePercentage?: number;
  tenorDays: number;
  startDate?: Date;
  collateralDetails?: Record<string, any>;
  covenants?: Record<string, any>;
  termsAndConditions?: string;
  isRecurring?: boolean;
  recurringConfig?: Record<string, any>;
  metadata?: Record<string, any>;
}

interface FinancierMatchingResult {
  financier: TradeFinanceFinancier;
  matchScore: number;
  reasons: string[];
  estimatedTerms: {
    interestRate: number;
    maxAmount: number;
    tenorDays: number;
  };
}

@Injectable()
export class TradeFinanceService {
  private readonly logger = new Logger(TradeFinanceService.name);

  constructor(
    @InjectRepository(TradeFinanceArrangement)
    private readonly arrangementRepo: Repository<TradeFinanceArrangement>,
    @InjectRepository(TradeFinanceTransaction)
    private readonly transactionRepo: Repository<TradeFinanceTransaction>,
    @InjectRepository(TradeFinanceDocument)
    private readonly documentRepo: Repository<TradeFinanceDocument>,
    @InjectRepository(TradeFinanceFinancier)
    private readonly financierRepo: Repository<TradeFinanceFinancier>,
    @InjectRepository(TradeFinanceCreditLimit)
    private readonly creditLimitRepo: Repository<TradeFinanceCreditLimit>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(TaxInvoice)
    private readonly invoiceRepo: Repository<TaxInvoice>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationService,
    private readonly aiService: AiIntelligenceService,
    private readonly riskService: RiskService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== ARRANGEMENT MANAGEMENT ====================

  async createArrangement(
    organizationId: string,
    userId: string,
    data: CreateArrangementDto,
  ): Promise<TradeFinanceArrangement> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    await this.validateOrgAccess(userId, organizationId);

    // Validate purchase order or invoice exists
    if (data.purchaseOrderId) {
      const po = await this.poRepo.findOne({
        where: { id: data.purchaseOrderId, organization_id: organizationId },
      });
      if (!po) throw new NotFoundException('Purchase order not found');
    }

    if (data.invoiceId) {
      const invoice = await this.invoiceRepo.findOne({
        where: { id: data.invoiceId, organization_id: organizationId },
      });
      if (!invoice) throw new NotFoundException('Invoice not found');
    }

    // Validate supplier
    if (data.supplierId) {
      const supplier = await this.supplierRepo.findOne({
        where: { id: data.supplierId, org_id: organizationId },
      });
      if (!supplier) throw new NotFoundException('Supplier not found');
    }

    // Validate financier
    if (data.financierId) {
      const financier = await this.financierRepo.findOne({
        where: { id: data.financierId, organization_id: organizationId, is_active: true },
      });
      if (!financier) throw new NotFoundException('Financier not found or inactive');

      // Check credit limit
      await this.checkCreditLimit(data.financierId, data.supplierId, data.principalAmount);
    }

    // Generate reference number
    const referenceNumber = await this.generateReferenceNumber(organizationId, data.productType);

    // Calculate maturity date
    const startDate = data.startDate || new Date();
    const maturityDate = new Date(startDate);
    maturityDate.setDate(maturityDate.getDate() + data.tenorDays);

    // Generate repayment schedule
    const repaymentSchedule = this.generateRepaymentSchedule(
      data.principalAmount,
      data.interestRate,
      data.feePercentage || 0,
      data.tenorDays,
      startDate,
      data.productType,
    );

    const arrangement = this.arrangementRepo.create({
      organization_id: organizationId,
      product_type: data.productType,
      reference_number: referenceNumber,
      status: TradeFinanceStatus.DRAFT,
      purchase_order_id: data.purchaseOrderId,
      invoice_id: data.invoiceId,
      supplier_id: data.supplierId,
      financier_id: data.financierId,
      principal_amount: data.principalAmount,
      interest_rate: data.interestRate,
      discount_rate: data.discountRate,
      fee_percentage: data.feePercentage,
      total_fees: data.principalAmount * (data.feePercentage || 0),
      tenor_days: data.tenorDays,
      start_date: startDate,
      maturity_date: maturityDate,
      repayment_schedule: repaymentSchedule,
      collateral_details: data.collateralDetails,
      covenants: data.covenants,
      terms_and_conditions: data.termsAndConditions,
      is_recurring: data.isRecurring || false,
      recurring_config: data.recurringConfig,
      metadata: data.metadata,
      created_by: userId,
    });

    const saved = await this.arrangementRepo.save(arrangement);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'trade_finance_arrangement_created',
      resource_type: 'trade_finance_arrangement',
      resource_id: saved.id,
      metadata: { product_type: data.productType, principal_amount: data.principalAmount },
    });

    return saved;
  }

  async getArrangements(
    organizationId: string,
    filters?: {
      status?: TradeFinanceStatus;
      productType?: TradeFinanceProductType;
      supplierId?: string;
      financierId?: string;
      purchaseOrderId?: string;
      invoiceId?: string;
      fromDate?: Date;
      toDate?: Date;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: TradeFinanceArrangement[]; total: number }> {
    const qb = this.arrangementRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.purchase_order', 'po')
      .leftJoinAndSelect('a.invoice', 'inv')
      .leftJoinAndSelect('a.supplier', 'sup')
      .leftJoinAndSelect('a.financier', 'fin')
      .where('a.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('a.status = :status', { status: filters.status });
    if (filters?.productType) qb.andWhere('a.product_type = :productType', { productType: filters.productType });
    if (filters?.supplierId) qb.andWhere('a.supplier_id = :supplierId', { supplier_id: filters.supplierId });
    if (filters?.financierId) qb.andWhere('a.financier_id = :financierId', { financierId: filters.financierId });
    if (filters?.purchaseOrderId) qb.andWhere('a.purchase_order_id = :purchaseOrderId', { purchase_order_id: filters.purchaseOrderId });
    if (filters?.invoiceId) qb.andWhere('a.invoice_id = :invoiceId', { invoiceId: filters.invoiceId });
    if (filters?.fromDate) qb.andWhere('a.created_at >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('a.created_at <= :toDate', { toDate: filters.toDate });

    const total = await qb.getCount();

    qb.orderBy('a.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();

    return { data, total };
  }

  async getArrangementById(organizationId: string, arrangementId: string): Promise<TradeFinanceArrangement> {
    const arrangement = await this.arrangementRepo.findOne({
      where: { id: arrangementId, organization_id: organizationId },
      relations: ['purchase_order', 'invoice', 'supplier', 'financier', 'creator', 'approver', 'transactions', 'documents'],
    });

    if (!arrangement) {
      throw new NotFoundException('Trade finance arrangement not found');
    }

    return arrangement;
  }

  async submitArrangement(organizationId: string, arrangementId: string, userId: string): Promise<TradeFinanceArrangement> {
    const arrangement = await this.getArrangementById(organizationId, arrangementId);

    if (arrangement.status !== TradeFinanceStatus.DRAFT) {
      throw new BadRequestException('Only draft arrangements can be submitted');
    }

    // Validate required documents
    await this.validateRequiredDocuments(arrangement);

    arrangement.status = TradeFinanceStatus.SUBMITTED;
    const saved = await this.arrangementRepo.save(arrangement);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'trade_finance_arrangement_submitted',
      resource_type: 'trade_finance_arrangement',
      resource_id: arrangementId,
    });

    // Trigger AI risk assessment
    this.triggerRiskAssessment(saved).catch((err) => {
      this.logger.error(`Risk assessment failed: ${err.message}`);
    });

    // Notify financier if assigned
    if (arrangement.financier_id) {
      this.notificationsService.sendTradeFinanceNotification({
        organization_id: organizationId,
        recipient_user_id: arrangement.financier_id,
        type: 'trade_finance_application',
        title: 'New Trade Finance Application',
        message: `Application ${arrangement.reference_number} submitted for review`,
        resource_type: 'trade_finance_arrangement',
        resource_id: arrangementId,
      }).catch(() => {});
    }

    return saved;
  }

  async approveArrangement(
    organizationId: string,
    arrangementId: string,
    userId: string,
    data?: { interestRate?: number; feePercentage?: number; conditions?: Record<string, any> },
  ): Promise<TradeFinanceArrangement> {
    const arrangement = await this.getArrangementById(organizationId, arrangementId);

    if (![TradeFinanceStatus.SUBMITTED, TradeFinanceStatus.UNDER_REVIEW].includes(arrangement.status)) {
      throw new BadRequestException('Only submitted/under review arrangements can be approved');
    }

    if (data?.interestRate) arrangement.interest_rate = data.interestRate;
    if (data?.feePercentage) {
      arrangement.fee_percentage = data.feePercentage;
      arrangement.total_fees = arrangement.principal_amount * data.feePercentage;
    }
    if (data?.conditions) arrangement.covenants = { ...arrangement.covenants, ...data.conditions };

    arrangement.status = TradeFinanceStatus.APPROVED;
    arrangement.approved_by = userId;
    arrangement.approved_at = new Date();

    // Recalculate repayment schedule with updated terms
    arrangement.repayment_schedule = this.generateRepaymentSchedule(
      arrangement.principal_amount,
      arrangement.interest_rate,
      arrangement.fee_percentage || 0,
      arrangement.tenor_days,
      arrangement.start_date || new Date(),
      arrangement.product_type,
    );

    const saved = await this.arrangementRepo.save(arrangement);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'trade_finance_arrangement_approved',
      resource_type: 'trade_finance_arrangement',
      resource_id: arrangementId,
      metadata: { interest_rate: arrangement.interest_rate, fee_percentage: arrangement.fee_percentage },
    });

    // Update credit limit utilization
    if (arrangement.financier_id && arrangement.supplier_id) {
      await this.updateCreditLimitUtilization(arrangement.financier_id, arrangement.supplier_id, arrangement.principal_amount);
    }

    this.eventEmitter.emit('trade_finance.arrangement.approved', { arrangement: saved, organizationId });

    return saved;
  }

  async fundArrangement(
    organizationId: string,
    arrangementId: string,
    userId: string,
    data: { fundedAmount: number; fundedDate?: Date; transactionRef?: string },
  ): Promise<TradeFinanceArrangement> {
    const arrangement = await this.getArrangementById(organizationId, arrangementId);

    if (arrangement.status !== TradeFinanceStatus.APPROVED) {
      throw new BadRequestException('Only approved arrangements can be funded');
    }

    if (data.fundedAmount > arrangement.principal_amount) {
      throw new BadRequestException('Funded amount cannot exceed principal amount');
    }

    arrangement.status = TradeFinanceStatus.FUNDED;
    arrangement.funded_amount = data.fundedAmount;
    arrangement.outstanding_amount = data.fundedAmount;
    arrangement.funded_date = data.fundedDate || new Date();

    const saved = await this.arrangementRepo.save(arrangement);

    // Create funding transaction
    await this.createTransaction({
      arrangementId: arrangement.id,
      organizationId,
      type: 'funding',
      amount: data.fundedAmount,
      currency: 'INR',
      referenceNumber: data.transactionRef,
      description: `Funding for arrangement ${arrangement.reference_number}`,
      status: 'completed',
      processedAt: new Date(),
      processedBy: userId,
    });

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'trade_finance_arrangement_funded',
      resource_type: 'trade_finance_arrangement',
      resource_id: arrangementId,
      metadata: { funded_amount: data.fundedAmount },
    });

    this.eventEmitter.emit('trade_finance.arrangement.funded', { arrangement: saved, organizationId });

    return saved;
  }

  async repayArrangement(
    organizationId: string,
    arrangementId: string,
    userId: string,
    data: { amount: number; repaymentDate?: Date; transactionRef?: string; scheduleIndex?: number },
  ): Promise<TradeFinanceArrangement> {
    const arrangement = await this.getArrangementById(organizationId, arrangementId);

    if (![TradeFinanceStatus.FUNDED, TradeFinanceStatus.ACTIVE].includes(arrangement.status)) {
      throw new BadRequestException('Only funded/active arrangements can be repaid');
    }

    if (data.amount > arrangement.outstanding_amount) {
      throw new BadRequestException('Repayment amount cannot exceed outstanding amount');
    }

    arrangement.repaid_amount += data.amount;
    arrangement.outstanding_amount -= data.amount;
    arrangement.repaid_date = data.repaymentDate || new Date();

    if (arrangement.outstanding_amount <= 0) {
      arrangement.status = TradeFinanceStatus.REPAID;
      arrangement.outstanding_amount = 0;
    } else {
      arrangement.status = TradeFinanceStatus.ACTIVE;
    }

    // Update repayment schedule
    if (data.scheduleIndex !== undefined && arrangement.repayment_schedule[data.scheduleIndex]) {
      arrangement.repayment_schedule[data.scheduleIndex].status = 'paid';
      arrangement.repayment_schedule[data.scheduleIndex].paid_date = new Date().toISOString();
      arrangement.repayment_schedule[data.scheduleIndex].paid_amount = data.amount;
    }

    const saved = await this.arrangementRepo.save(arrangement);

    // Create repayment transaction
    await this.createTransaction({
      arrangementId: arrangement.id,
      organizationId,
      type: 'repayment',
      amount: data.amount,
      currency: 'INR',
      referenceNumber: data.transactionRef,
      description: `Repayment for arrangement ${arrangement.reference_number}`,
      status: 'completed',
      processedAt: new Date(),
      processedBy: userId,
    });

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'trade_finance_arrangement_repaid',
      resource_type: 'trade_finance_arrangement',
      resource_id: arrangementId,
      metadata: { repaid_amount: data.amount, outstanding: arrangement.outstanding_amount },
    });

    // Update credit limit
    if (arrangement.financier_id && arrangement.supplier_id) {
      await this.updateCreditLimitUtilization(arrangement.financier_id, arrangement.supplier_id, -data.amount);
    }

    this.eventEmitter.emit('trade_finance.arrangement.repaid', { arrangement: saved, organizationId });

    return saved;
  }

  async rejectArrangement(
    organizationId: string,
    arrangementId: string,
    userId: string,
    reason: string,
  ): Promise<TradeFinanceArrangement> {
    const arrangement = await this.getArrangementById(organizationId, arrangementId);

    if (![TradeFinanceStatus.SUBMITTED, TradeFinanceStatus.UNDER_REVIEW].includes(arrangement.status)) {
      throw new BadRequestException('Only submitted/under review arrangements can be rejected');
    }

    arrangement.status = TradeFinanceStatus.REJECTED;
    arrangement.rejection_reason = reason;

    const saved = await this.arrangementRepo.save(arrangement);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'trade_finance_arrangement_rejected',
      resource_type: 'trade_finance_arrangement',
      resource_id: arrangementId,
      metadata: { reason },
    });

    return saved;
  }

  // ==================== FINANCIER MANAGEMENT ====================

  async createFinancier(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      productTypes: TradeFinanceProductType[];
      minInterestRate?: number;
      maxInterestRate?: number;
      minFacilitySize?: number;
      maxFacilitySize?: number;
      minTenorDays?: number;
      maxTenorDays?: number;
      supportedCurrencies?: string[];
      supportedCountries?: string[];
      eligibilityCriteria?: Record<string, any>;
      requiredDocuments?: string[];
      apiEndpoint?: string;
      isPreferred?: boolean;
      priority?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<TradeFinanceFinancier> {
    await this.validateOrgAccess(userId, organizationId);

    const financier = this.financierRepo.create({
      organization_id: organizationId,
      ...data,
      is_active: true,
    });

    const saved = await this.financierRepo.save(financier);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'trade_finance_financier_created',
      resource_type: 'trade_finance_financier',
      resource_id: saved.id,
      metadata: { name: data.name, product_types: data.productTypes },
    });

    return saved;
  }

  async getFinanciers(
    organizationId: string,
    filters?: { productType?: TradeFinanceProductType; isActive?: boolean; isPreferred?: boolean },
  ): Promise<TradeFinanceFinancier[]> {
    const qb = this.financierRepo.createQueryBuilder('f').where('f.organization_id = :orgId', { org_id: organizationId });

    if (filters?.productType) qb.andWhere(':productType = ANY(f.product_types)', { productType: filters.productType });
    if (filters?.isActive !== undefined) qb.andWhere('f.is_active = :isActive', { is_active: filters.isActive });
    if (filters?.isPreferred !== undefined) qb.andWhere('f.is_preferred = :isPreferred', { is_preferred: filters.isPreferred });

    return qb.orderBy('f.priority', 'DESC').addOrderBy('f.created_at', 'DESC').getMany();
  }

  async matchFinanciers(
    organizationId: string,
    productType: TradeFinanceProductType,
    amount: number,
    tenorDays: number,
    supplierId?: string,
    currency: string = 'INR',
  ): Promise<FinancierMatchingResult[]> {
    const financiers = await this.getFinanciers(organizationId, { productType, isActive: true });

    const results: FinancierMatchingResult[] = [];

    for (const financier of financiers) {
      let matchScore = 0;
      const reasons: string[] = [];

      // Check product type match
      if (financier.product_types.includes(productType)) {
        matchScore += 30;
        reasons.push('Product type supported');
      }

      // Check amount range
      if (financier.min_facility_size && amount < financier.min_facility_size) {
        continue; // Hard filter
      }
      if (financier.max_facility_size && amount > financier.max_facility_size) {
        continue; // Hard filter
      }
      matchScore += 20;
      reasons.push('Amount within range');

      // Check tenor range
      if (financier.min_tenor_days && tenorDays < financier.min_tenor_days) {
        continue;
      }
      if (financier.max_tenor_days && tenorDays > financier.max_tenor_days) {
        continue;
      }
      matchScore += 15;
      reasons.push('Tenor within range');

      // Check currency support
      if (financier.supported_currencies?.includes(currency)) {
        matchScore += 10;
        reasons.push('Currency supported');
      }

      // Check country support (if supplier has country)
      if (supplierId) {
        const supplier = await this.supplierRepo.findOne({ where: { id: supplierId } });
        if (supplier && financier.supported_countries?.includes(supplier.country)) {
          matchScore += 10;
          reasons.push('Country supported');
        }
      }

      // Preferred financier bonus
      if (financier.is_preferred) {
        matchScore += 15;
        reasons.push('Preferred financier');
      }

      // Credit limit availability
      if (supplierId) {
        const creditLimit = await this.getAvailableCreditLimit(financier.id, supplierId);
        if (creditLimit >= amount) {
          matchScore += 20;
          reasons.push('Credit limit available');
        } else if (creditLimit > 0) {
          matchScore += 10;
          reasons.push('Partial credit limit available');
        } else {
          matchScore -= 20;
          reasons.push('No credit limit available');
        }
      }

      // Estimate terms
      const estimatedInterestRate = financier.min_interest_rate || 0.12;
      const estimatedMaxAmount = financier.max_facility_size || amount * 2;

      results.push({
        financier,
        matchScore,
        reasons,
        estimatedTerms: {
          interestRate: estimatedInterestRate,
          maxAmount: estimatedMaxAmount,
          tenorDays: financier.max_tenor_days || tenorDays,
        },
      });
    }

    // Sort by match score descending
    return results.sort((a, b) => b.matchScore - a.matchScore);
  }

  // ==================== CREDIT LIMIT MANAGEMENT ====================

  async setCreditLimit(
    organizationId: string,
    userId: string,
    data: {
      financierId: string;
      supplierId?: string;
      limitAmount: number;
      effectiveFrom: Date;
      effectiveTo?: Date;
      conditions?: Record<string, any>;
    },
  ): Promise<TradeFinanceCreditLimit> {
    await this.validateOrgAccess(userId, organizationId);

    const creditLimit = this.creditLimitRepo.create({
      organization_id: organizationId,
      financier_id: data.financierId,
      supplier_id: data.supplierId,
      limit_amount: data.limitAmount,
      available_amount: data.limitAmount,
      effective_from: data.effectiveFrom,
      effective_to: data.effectiveTo,
      conditions: data.conditions,
      status: 'active',
      approved_by: userId,
      approved_at: new Date(),
    });

    const saved = await this.creditLimitRepo.save(creditLimit);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'trade_finance_credit_limit_set',
      resource_type: 'trade_finance_credit_limit',
      resource_id: saved.id,
      metadata: { financier_id: data.financierId, supplier_id: data.supplierId, limit_amount: data.limitAmount },
    });

    return saved;
  }

  async getCreditLimits(
    organizationId: string,
    filters?: { financierId?: string; supplierId?: string; status?: string },
  ): Promise<TradeFinanceCreditLimit[]> {
    const qb = this.creditLimitRepo
      .createQueryBuilder('cl')
      .leftJoinAndSelect('cl.financier', 'f')
      .leftJoinAndSelect('cl.supplier', 's')
      .where('cl.organization_id = :orgId', { org_id: organizationId });

    if (filters?.financierId) qb.andWhere('cl.financier_id = :financierId', { financierId: filters.financierId });
    if (filters?.supplierId) qb.andWhere('cl.supplier_id = :supplierId', { supplier_id: filters.supplierId });
    if (filters?.status) qb.andWhere('cl.status = :status', { status: filters.status });

    return qb.orderBy('cl.created_at', 'DESC').getMany();
  }

  async getAvailableCreditLimit(financierId: string, supplierId?: string): Promise<number> {
    const qb = this.creditLimitRepo
      .createQueryBuilder('cl')
      .where('cl.financier_id = :financierId', { financierId })
      .andWhere('cl.status = :status', { status: 'active' })
      .andWhere('cl.effective_from <= :now', { now: new Date() })
      .andWhere('(cl.effective_to IS NULL OR cl.effective_to >= :now)', { now: new Date() });

    if (supplierId) {
      qb.andWhere('cl.supplier_id = :supplierId', { supplierId });
    } else {
      qb.andWhere('cl.supplier_id IS NULL');
    }

    const limits = await qb.getMany();
    return limits.reduce((sum, l) => sum + Number(l.available_amount), 0);
  }

  private async checkCreditLimit(financierId: string, supplier_id: string | undefined, amount: number): Promise<void> {
    const available = await this.getAvailableCreditLimit(financierId, supplier_id);
    if (available < amount) {
      throw new BadRequestException(`Insufficient credit limit. Available: ${available}, Requested: ${amount}`);
    }
  }

  private async updateCreditLimitUtilization(financierId: string, supplier_id: string, amountDelta: number): Promise<void> {
    const creditLimit = await this.creditLimitRepo.findOne({
      where: { financier_id: financierId, supplier_id: supplier_id, status: 'active' },
      order: { created_at: 'DESC' },
    });

    if (creditLimit) {
      creditLimit.utilized_amount = Math.max(0, Number(creditLimit.utilized_amount) + amountDelta);
      creditLimit.available_amount = Math.max(0, Number(creditLimit.limit_amount) - creditLimit.utilized_amount);
      await this.creditLimitRepo.save(creditLimit);
    }
  }

  // ==================== DOCUMENT MANAGEMENT ====================

  async uploadDocument(
    organizationId: string,
    userId: string,
    arrangementId: string,
    data: {
      documentType: TradeFinanceDocument['document_type'];
      fileName: string;
      filePath: string;
      fileSize: number;
      mimeType?: string;
      checksum?: string;
      expiresAt?: Date;
      metadata?: Record<string, any>;
    },
  ): Promise<TradeFinanceDocument> {
    const arrangement = await this.getArrangementById(organizationId, arrangementId);

    const document = this.documentRepo.create({
      arrangement_id: arrangementId,
      organization_id: organizationId,
      ...data,
      verification_status: 'pending',
    });

    const saved = await this.documentRepo.save(document);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'trade_finance_document_uploaded',
      resource_type: 'trade_finance_document',
      resource_id: saved.id,
      metadata: { arrangement_id: arrangementId, document_type: data.documentType },
    });

    return saved;
  }

  async verifyDocument(
    organizationId: string,
    documentId: string,
    userId: string,
    status: 'verified' | 'rejected',
    notes?: string,
  ): Promise<TradeFinanceDocument> {
    const document = await this.documentRepo.findOne({
      where: { id: documentId, organization_id: organizationId },
    });

    if (!document) {
      throw new NotFoundException('Document not found');
    }

    document.verification_status = status;
    document.verified_at = new Date();
    document.verified_by = userId;
    document.verification_notes = notes;

    const saved = await this.documentRepo.save(document);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'trade_finance_document_verified',
      resource_type: 'trade_finance_document',
      resource_id: documentId,
      metadata: { status, notes },
    });

    return saved;
  }

  // ==================== TRANSACTIONS ====================

  private async createTransaction(data: {
    arrangementId: string;
    organizationId: string;
    type: string;
    amount: number;
    currency: string;
    referenceNumber?: string;
    description?: string;
    status: string;
    processedAt?: Date;
    processedBy?: string;
    paymentDetails?: Record<string, any>;
    metadata?: Record<string, any>;
  }): Promise<TradeFinanceTransaction> {
    const transaction = this.transactionRepo.create({
      arrangement_id: data.arrangementId,
      organization_id: data.organizationId,
      type: data.type,
      amount: data.amount,
      currency: data.currency,
      amount_base_currency: data.amount * 1, // Simplified - would use exchange rate
      reference_number: data.referenceNumber,
      description: data.description,
      status: data.status,
      processed_at: data.processedAt,
      processed_by: data.processedBy,
      payment_details: data.paymentDetails,
      metadata: data.metadata,
    });

    return this.transactionRepo.save(transaction);
  }

  async getTransactions(
    organizationId: string,
    filters?: { arrangementId?: string; type?: string; status?: string; fromDate?: Date; toDate?: Date; limit?: number; offset?: number },
  ): Promise<{ data: TradeFinanceTransaction[]; total: number }> {
    const qb = this.transactionRepo
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.arrangement', 'a')
      .leftJoinAndSelect('t.processor', 'u')
      .where('t.organization_id = :orgId', { org_id: organizationId });

    if (filters?.arrangementId) qb.andWhere('t.arrangement_id = :arrangementId', { arrangementId: filters.arrangementId });
    if (filters?.type) qb.andWhere('t.type = :type', { type: filters.type });
    if (filters?.status) qb.andWhere('t.status = :status', { status: filters.status });
    if (filters?.fromDate) qb.andWhere('t.created_at >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('t.created_at <= :toDate', { toDate: filters.toDate });

    const total = await qb.getCount();

    qb.orderBy('t.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();

    return { data, total };
  }

  // ==================== AI INTEGRATION ====================

  private async triggerRiskAssessment(arrangement: TradeFinanceArrangement): Promise<void> {
    try {
      // Get supplier risk score
      if (arrangement.supplier_id) {
        const riskResult = await this.riskService.scoreSupplier(arrangement.organization_id, arrangement.supplier_id);
        arrangement.risk_rating = {
          supplier_risk_score: riskResult.composite_score,
          risk_band: riskResult.band,
          components: {
            delivery: riskResult.delivery_score,
            quality: riskResult.quality_score,
            commercial: riskResult.commercial_score,
            responsiveness: riskResult.responsiveness_score,
            dispute: riskResult.dispute_score,
            verification: riskResult.verification_score,
            concentration: riskResult.concentration_score,
          },
          spend_total: riskResult.spend_total,
          spend_share: riskResult.spend_share,
          assessed_at: new Date().toISOString(),
        };

        // Get credit assessment from AI
        const creditAssessment = await this.generateCreditAssessment(arrangement);
        arrangement.credit_assessment = creditAssessment;

        await this.arrangementRepo.save(arrangement);
      }
    } catch (error) {
      this.logger.error(`Risk assessment failed for arrangement ${arrangement.id}: ${error.message}`);
    }
  }

  private async generateCreditAssessment(arrangement: TradeFinanceArrangement): Promise<Record<string, any>> {
    // Simulate AI-based credit assessment
    return {
      credit_score: 650 + Math.floor(Math.random() * 200),
      probability_of_default: Math.random() * 0.15,
      loss_given_default: 0.3 + Math.random() * 0.3,
      expected_loss: arrangement.principal_amount * Math.random() * 0.05,
      recommended_facility_size: arrangement.principal_amount * (0.8 + Math.random() * 0.4),
      recommended_interest_rate: arrangement.interest_rate + (Math.random() - 0.5) * 0.02,
      key_risk_factors: [
        'Supplier concentration risk',
        'Geographic concentration',
        'Industry cyclicality',
      ],
      mitigation_recommendations: [
        'Require additional collateral',
        'Shorter tenor',
        'Personal guarantee',
      ],
      assessed_at: new Date().toISOString(),
    };
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async scheduledRepaymentProcessing(): Promise<void> {
    this.logger.log('Processing due repayments...');

    const dueArrangements = await this.arrangementRepo
      .createQueryBuilder('a')
      .where('a.status IN (:...statuses)', { statuses: [TradeFinanceStatus.FUNDED, TradeFinanceStatus.ACTIVE] })
      .andWhere('a.maturity_date >= :today', { today: new Date() })
      .getMany();

    for (const arrangement of dueArrangements) {
      if (!arrangement.repayment_schedule) continue;

      for (let i = 0; i < arrangement.repayment_schedule.length; i++) {
        const installment = arrangement.repayment_schedule[i];
        if (installment.status === 'pending') {
          const dueDate = new Date(installment.due_date);
          const today = new Date();
          today.setHours(0, 0, 0, 0);

          if (dueDate <= today) {
            // Send reminder notification
            this.notificationsService.sendTradeFinanceNotification({
              organization_id: arrangement.organization_id,
              type: 'trade_finance_repayment_due',
              title: 'Repayment Due',
              message: `Repayment of ${installment.total.toLocaleString()} due for arrangement ${arrangement.reference_number}`,
              resource_type: 'trade_finance_arrangement',
              resource_id: arrangement.id,
            }).catch(() => {});

            // Mark as overdue if past due date
            if (dueDate < today) {
              installment.status = 'overdue';
              await this.arrangementRepo.save(arrangement);
            }
          }
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async scheduledCreditLimitReview(): Promise<void> {
    this.logger.log('Reviewing credit limits...');

    const limits = await this.creditLimitRepo.find({
      where: { status: 'active' },
      relations: ['financier', 'supplier'],
    });

    for (const limit of limits) {
      const utilization = Number(limit.utilized_amount) / Number(limit.limit_amount);

      if (utilization > 0.9) {
        // Send alert
        this.notificationsService.sendTradeFinanceNotification({
          organization_id: limit.organization_id,
          type: 'trade_finance_credit_limit_alert',
          title: 'Credit Limit Near Exhaustion',
          message: `Credit limit for financier ${limit.financier.name} is ${(utilization * 100).toFixed(0)}% utilized`,
          resource_type: 'trade_finance_credit_limit',
          resource_id: limit.id,
        }).catch(() => {});
      }

      // Check expiry
      if (limit.effective_to && new Date(limit.effective_to) < new Date()) {
        limit.status = 'expired';
        await this.creditLimitRepo.save(limit);
      }
    }
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organization_id: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organization_id) {
      throw new ForbiddenException('Access denied to organization');
    }
  }

  private async validateRequiredDocuments(arrangement: TradeFinanceArrangement): Promise<void> {
    const requiredDocs = [
      'application_form',
      'financial_statements',
      'purchase_order',
      'invoice',
    ];

    const uploadedTypes = await this.documentRepo
      .createQueryBuilder('d')
      .where('d.arrangement_id = :arrangementId', { arrangementId: arrangement.id })
      .andWhere('d.verification_status = :status', { status: 'verified' })
      .select('d.document_type')
      .getRawMany();

    const uploadedSet = new Set(uploadedTypes.map((d) => d.document_type));

    const missing = requiredDocs.filter((d) => !uploadedSet.has(d));
    if (missing.length > 0) {
      throw new BadRequestException(`Missing required documents: ${missing.join(', ')}`);
    }
  }

  private generateRepaymentSchedule(
    principal: number,
    interestRate: number,
    feePercentage: number,
    tenorDays: number,
    startDate: Date,
    productType: TradeFinanceProductType,
  ): Array<any> {
    const schedule = [];
    const totalFees = principal * feePercentage;
    const totalInterest = principal * interestRate * (tenorDays / 365);

    switch (productType) {
      case TradeFinanceProductType.INVOICE_FACTORING:
      case TradeFinanceProductType.REVERSE_FACTORING:
      case TradeFinanceProductType.DYNAMIC_DISCOUNTING:
      case TradeFinanceProductType.EARLY_PAYMENT_PROGRAM:
        // Single bullet repayment at maturity
        schedule.push({
          due_date: new Date(startDate.getTime() + tenorDays * 24 * 60 * 60 * 1000).toISOString(),
          principal: principal,
          interest: totalInterest,
          fees: totalFees,
          total: principal + totalInterest + totalFees,
          status: 'pending',
        });
        break;

      case TradeFinanceProductType.SUPPLY_CHAIN_FINANCE:
      case TradeFinanceProductType.PURCHASE_ORDER_FINANCE:
      case TradeFinanceProductType.INVENTORY_FINANCE:
        // Monthly installments
        const numInstallments = Math.max(1, Math.ceil(tenorDays / 30));
        const principalPerInstallment = principal / numInstallments;
        const interestPerInstallment = totalInterest / numInstallments;
        const feesPerInstallment = totalFees / numInstallments;

        for (let i = 1; i <= numInstallments; i++) {
          const dueDate = new Date(startDate);
          dueDate.setMonth(dueDate.getMonth() + i);
          schedule.push({
            due_date: dueDate.toISOString(),
            principal: principalPerInstallment,
            interest: interestPerInstallment,
            fees: feesPerInstallment,
            total: principalPerInstallment + interestPerInstallment + feesPerInstallment,
            status: 'pending',
          });
        }
        break;

      case TradeFinanceProductType.LETTER_OF_CREDIT:
      case TradeFinanceProductType.BANK_GUARANTEE:
        // Fee-based, no principal repayment
        schedule.push({
          due_date: startDate.toISOString(),
          principal: 0,
          interest: 0,
          fees: totalFees,
          total: totalFees,
          status: 'pending',
        });
        break;

      case TradeFinanceProductType.TRADE_CREDIT_INSURANCE:
        // Premium payment schedule
        const premium = principal * 0.005; // 0.5% premium
        schedule.push({
          due_date: startDate.toISOString(),
          principal: 0,
          interest: 0,
          fees: premium,
          total: premium,
          status: 'pending',
        });
        break;

      default:
        schedule.push({
          due_date: new Date(startDate.getTime() + tenorDays * 24 * 60 * 60 * 1000).toISOString(),
          principal: principal,
          interest: totalInterest,
          fees: totalFees,
          total: principal + totalInterest + totalFees,
          status: 'pending',
        });
    }

    return schedule;
  }

  private async generateReferenceNumber(organizationId: string, productType: TradeFinanceProductType): Promise<string> {
    const prefix = productType.substring(0, 3).toUpperCase();
    const count = await this.arrangementRepo.count({ where: { organization_id: organizationId } });
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `TF-${prefix}-${dateStr}-${String(count + 1).padStart(6, '0')}`;
  }

  // ==================== ANALYTICS ====================

  async getPortfolioAnalytics(organizationId: string): Promise<{
    totalArrangements: number;
    totalPrincipal: number;
    totalOutstanding: number;
    totalFunded: number;
    totalRepaid: number;
    byProductType: Record<string, { count: number; principal: number; outstanding: number }>;
    byStatus: Record<string, { count: number; principal: number }>;
    byFinancier: Record<string, { count: number; principal: number; outstanding: number }>;
    avgInterestRate: number;
    avgTenorDays: number;
    utilizationRate: number;
    overdueAmount: number;
    overdueCount: number;
  }> {
    const arrangements = await this.arrangementRepo.find({
      where: { organization_id: organizationId },
      relations: ['financier'],
    });

    const totalArrangements = arrangements.length;
    const totalPrincipal = arrangements.reduce((sum, a) => sum + Number(a.principal_amount), 0);
    const totalOutstanding = arrangements.reduce((sum, a) => sum + Number(a.outstanding_amount), 0);
    const totalFunded = arrangements.reduce((sum, a) => sum + Number(a.funded_amount), 0);
    const totalRepaid = arrangements.reduce((sum, a) => sum + Number(a.repaid_amount), 0);

    const byProductType: Record<string, { count: number; principal: number; outstanding: number }> = {};
    const byStatus: Record<string, { count: number; principal: number }> = {};
    const byFinancier: Record<string, { name: string; count: number; principal: number; outstanding: number }> = {};

    let overdueAmount = 0;
    let overdueCount = 0;

    for (const a of arrangements) {
      // By product type
      if (!byProductType[a.product_type]) byProductType[a.product_type] = { count: 0, principal: 0, outstanding: 0 };
      byProductType[a.product_type].count++;
      byProductType[a.product_type].principal += Number(a.principal_amount);
      byProductType[a.product_type].outstanding += Number(a.outstanding_amount);

      // By status
      if (!byStatus[a.status]) byStatus[a.status] = { count: 0, principal: 0 };
      byStatus[a.status].count++;
      byStatus[a.status].principal += Number(a.principal_amount);

      // By financier
      if (a.financier) {
        const finKey = a.financier.id;
        if (!byFinancier[finKey]) byFinancier[finKey] = { count: 0, principal: 0, outstanding: 0, name: a.financier.name };
        byFinancier[finKey].count++;
        byFinancier[finKey].principal += Number(a.principal_amount);
        byFinancier[finKey].outstanding += Number(a.outstanding_amount);
      }

      // Check overdue
      if (a.repayment_schedule) {
        for (const inst of a.repayment_schedule) {
          if (inst.status === 'overdue') {
            overdueAmount += Number(inst.total);
            overdueCount++;
          }
        }
      }
    }

    const avgInterestRate = arrangements.length
      ? arrangements.reduce((sum, a) => sum + Number(a.interest_rate), 0) / arrangements.length
      : 0;
    const avgTenorDays = arrangements.length
      ? arrangements.reduce((sum, a) => sum + a.tenor_days, 0) / arrangements.length
      : 0;

    // Calculate total credit limit utilization
    const limits = await this.creditLimitRepo.find({ where: { organization_id: organizationId, status: 'active' } });
    const totalLimits = limits.reduce((sum, l) => sum + Number(l.limit_amount), 0);
    const totalUtilized = limits.reduce((sum, l) => sum + Number(l.utilized_amount), 0);
    const utilizationRate = totalLimits > 0 ? totalUtilized / totalLimits : 0;

    return {
      totalArrangements,
      totalPrincipal,
      totalOutstanding,
      totalFunded,
      totalRepaid,
      byProductType,
      byStatus,
      byFinancier: Object.fromEntries(
        Object.entries(byFinancier).map(([k, v]) => [v.name, { count: v.count, principal: v.principal, outstanding: v.outstanding }]),
      ),
      avgInterestRate,
      avgTenorDays,
      utilizationRate,
      overdueAmount,
      overdueCount,
    };
  }
}
