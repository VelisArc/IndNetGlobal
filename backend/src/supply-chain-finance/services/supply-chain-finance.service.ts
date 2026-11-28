import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  InvoiceFactoring,
  FactoringRepayment,
  FactoringDocument,
  DynamicDiscounting,
  SupplyChainFinanceProgram,
  ProgramSupplier,
  ProgramFunder,
  CreditInsurance,
  PayablesFinance,
  FactoringStatus,
  FactoringType,
  FundingSource,
  DynamicDiscountingStatus,
  DiscountingType,
  SupplyChainFinanceProgramStatus,
  CreditInsuranceStatus,
  PayablesFinanceStatus,
} from '../entities/invoice-factoring.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { Invoice } from '../../financial/entities/invoice.entity';

export interface CreateFactoringDto {
  invoiceId: string;
  factorId?: string;
  factoringType?: FactoringType;
  fundingSource: FundingSource;
  advanceRate: number;
  factorFeeRate: number;
  reserveRate?: number;
  tenureDays: number;
  terms?: Record<string, any>;
}

export interface CreateDynamicDiscountingDto {
  invoiceId: string;
  buyerId: string;
  supplierId: string;
  discountingType: DiscountingType;
  discountRate: number;
  daysEarly: number;
  terms?: Record<string, any>;
}

export interface CreateProgramDto {
  name: string;
  description?: string;
  buyerId: string;
  eligibleSuppliers?: Record<string, any>;
  supplierOnboardingCriteria?: Record<string, any>;
  discountingConfig?: Record<string, any>;
  factoringConfig?: Record<string, any>;
  paymentTerms?: Record<string, any>;
  riskParameters?: Record<string, any>;
  complianceRequirements?: Record<string, any>;
  reportingConfig?: Record<string, any>;
  startDate?: Date;
  endDate?: Date;
}

export interface OnboardSupplierDto {
  programId: string;
  supplierId: string;
  customTerms?: Record<string, any>;
  creditLimit?: Record<string, any>;
}

export interface AddFunderDto {
  programId: string;
  funderId: string;
  isPrimary?: boolean;
  allocationRules?: Record<string, any>;
  pricingModel?: Record<string, any>;
  riskAppetite?: Record<string, any>;
}

export interface CreateCreditInsuranceDto {
  supplierId: string;
  buyerId: string;
  insurerId?: string;
  coverageLimit: number;
  premiumRate: number;
  startDate: Date;
  endDate: Date;
  coveredRisks?: Record<string, any>;
  exclusions?: Record<string, any>;
  policyNumber?: string;
}

export interface CreatePayablesFinanceDto {
  buyerId: string;
  supplierId: string;
  invoiceId: string;
  financeRate: number;
  extendedDays: number;
  terms?: Record<string, any>;
}

@Injectable()
export class SupplyChainFinanceService {
  constructor(
    @InjectRepository(InvoiceFactoring)
    private factoringRepository: Repository<InvoiceFactoring>,
    @InjectRepository(FactoringRepayment)
    private repaymentRepository: Repository<FactoringRepayment>,
    @InjectRepository(FactoringDocument)
    private documentRepository: Repository<FactoringDocument>,
    @InjectRepository(DynamicDiscounting)
    private discountingRepository: Repository<DynamicDiscounting>,
    @InjectRepository(SupplyChainFinanceProgram)
    private programRepository: Repository<SupplyChainFinanceProgram>,
    @InjectRepository(ProgramSupplier)
    private programSupplierRepository: Repository<ProgramSupplier>,
    @InjectRepository(ProgramFunder)
    private programFunderRepository: Repository<ProgramFunder>,
    @InjectRepository(CreditInsurance)
    private creditInsuranceRepository: Repository<CreditInsurance>,
    @InjectRepository(PayablesFinance)
    private payablesFinanceRepository: Repository<PayablesFinance>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    @InjectRepository(Invoice)
    private invoiceRepository: Repository<Invoice>,
    private eventEmitter: EventEmitter2,
  ) {}

  async createFactoring(
    organizationId: string,
    userId: string,
    dto: CreateFactoringDto,
  ): Promise<InvoiceFactoring> {
    const invoice = await this.invoiceRepository.findOne({
      where: { id: dto.invoiceId, organization_id: organizationId },
      relations: ['buyer', 'supplier'],
    });

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    if (invoice.status !== 'approved' && invoice.status !== 'sent') {
      throw new BadRequestException('Invoice must be approved or sent for factoring');
    }

    const existingFactoring = await this.factoringRepository.findOne({
      where: { invoiceId: dto.invoiceId },
    });
    if (existingFactoring) {
      throw new BadRequestException('Invoice already has a factoring arrangement');
    }

    const factor = dto.factorId
      ? await this.organizationRepository.findOne({ where: { id: dto.factorId } })
      : null;

    const advanceAmount = invoice.total_amount * (dto.advanceRate / 100);
    const factorFee = advanceAmount * (dto.factorFeeRate / 100);
    const reserveAmount = dto.reserveRate
      ? invoice.total_amount * (dto.reserveRate / 100)
      : 0;
    const netAmount = advanceAmount - factorFee - reserveAmount;

    const annualizedRate = (dto.factorFeeRate / dto.tenureDays) * 365 * 100;

    const maturityDate = new Date();
    maturityDate.setDate(maturityDate.getDate() + dto.tenureDays);

    const factoring = this.factoringRepository.create({
      organizationId,
      invoiceId: dto.invoiceId,
      factorId: dto.factorId,
      factoringType: dto.factoringType || FactoringType.NON_RECOURSE,
      fundingSource: dto.fundingSource,
      invoiceAmount: invoice.total_amount,
      advanceAmount,
      advanceRate: dto.advanceRate,
      factorFee,
      factorFeeRate: dto.factorFeeRate,
      reserveAmount,
      reserveRate: dto.reserveRate,
      netAmount,
      annualizedRate,
      tenureDays: dto.tenureDays,
      maturityDate,
      terms: dto.terms,
      status: FactoringStatus.DRAFT,
    });

    const saved = await this.factoringRepository.save(factoring);

    this.eventEmitter.emit('scf.factoring.created', {
      factoringId: saved.id,
      invoiceId: dto.invoiceId,
      organizationId,
    });

    return saved;
  }

  async submitFactoring(
    organizationId: string,
    factoringId: string,
    userId: string,
  ): Promise<InvoiceFactoring> {
    const factoring = await this.factoringRepository.findOne({
      where: { id: factoringId, organizationId },
      relations: ['invoice'],
    });

    if (!factoring) {
      throw new NotFoundException('Factoring not found');
    }

    if (factoring.status !== FactoringStatus.DRAFT) {
      throw new BadRequestException('Only draft factoring can be submitted');
    }

    factoring.status = FactoringStatus.SUBMITTED;
    factoring.submittedAt = new Date();

    const saved = await this.factoringRepository.save(factoring);

    this.eventEmitter.emit('scf.factoring.submitted', {
      factoringId: saved.id,
      invoiceId: factoring.invoiceId,
      organizationId,
    });

    return saved;
  }

  async approveFactoring(
    organizationId: string,
    factoringId: string,
    userId: string,
    creditAssessment?: Record<string, any>,
    riskMetrics?: Record<string, any>,
  ): Promise<InvoiceFactoring> {
    const factoring = await this.factoringRepository.findOne({
      where: { id: factoringId, organizationId },
    });

    if (!factoring) {
      throw new NotFoundException('Factoring not found');
    }

    if (factoring.status !== FactoringStatus.SUBMITTED && factoring.status !== FactoringStatus.UNDER_REVIEW) {
      throw new BadRequestException('Factoring must be submitted or under review');
    }

    factoring.status = FactoringStatus.APPROVED;
    factoring.approvedAt = new Date();
    factoring.approvedById = userId;
    factoring.creditAssessment = creditAssessment;
    factoring.riskMetrics = riskMetrics;

    const saved = await this.factoringRepository.save(factoring);

    await this.createRepaymentSchedule(saved);

    this.eventEmitter.emit('scf.factoring.approved', {
      factoringId: saved.id,
      invoiceId: factoring.invoiceId,
      organizationId,
    });

    return saved;
  }

  async fundFactoring(
    organizationId: string,
    factoringId: string,
  ): Promise<InvoiceFactoring> {
    const factoring = await this.factoringRepository.findOne({
      where: { id: factoringId, organizationId },
    });

    if (!factoring) {
      throw new NotFoundException('Factoring not found');
    }

    if (factoring.status !== FactoringStatus.APPROVED) {
      throw new BadRequestException('Factoring must be approved before funding');
    }

    factoring.status = FactoringStatus.FUNDED;
    factoring.fundedAt = new Date();

    const saved = await this.factoringRepository.save(factoring);

    this.eventEmitter.emit('scf.factoring.funded', {
      factoringId: saved.id,
      invoiceId: factoring.invoiceId,
      amount: factoring.advanceAmount,
      organizationId,
    });

    return saved;
  }

  private async createRepaymentSchedule(factoring: InvoiceFactoring): Promise<void> {
    const repayment = this.repaymentRepository.create({
      factoringId: factoring.id,
      amount: factoring.invoiceAmount,
      dueDate: factoring.maturityDate,
      status: 'pending',
    });

    await this.repaymentRepository.save(repayment);
  }

  async recordRepayment(
    factoringId: string,
    amount: number,
    paymentDetails?: Record<string, any>,
  ): Promise<FactoringRepayment> {
    const repayment = await this.repaymentRepository.findOne({
      where: { factoringId, status: In(['pending', 'partial', 'overdue']) },
      order: { dueDate: 'ASC' },
    });

    if (!repayment) {
      throw new NotFoundException('No pending repayment found');
    }

    repayment.paidAmount += amount;
    repayment.paymentDetails = { ...repayment.paymentDetails, ...paymentDetails };

    if (repayment.paidAmount >= repayment.amount) {
      repayment.status = 'paid';
      repayment.paidAt = new Date();
    } else {
      repayment.status = 'partial';
    }

    const saved = await this.repaymentRepository.save(repayment);

    const factoring = await this.factoringRepository.findOne({ where: { id: factoringId } });
    const allRepayments = await this.repaymentRepository.find({ where: { factoringId } });
    const allPaid = allRepayments.every((r) => r.status === 'paid');

    if (allPaid && factoring) {
      factoring.status = FactoringStatus.REPAID;
      factoring.repaidAt = new Date();
      await this.factoringRepository.save(factoring);
    }

    this.eventEmitter.emit('scf.factoring.repayment', {
      factoringId,
      repaymentId: saved.id,
      amount,
      status: saved.status,
    });

    return saved;
  }

  async getFactoring(organizationId: string, factoringId: string): Promise<InvoiceFactoring> {
    const factoring = await this.factoringRepository.findOne({
      where: { id: factoringId, organizationId },
      relations: ['invoice', 'factor', 'repayments', 'factoringDocuments'],
    });

    if (!factoring) {
      throw new NotFoundException('Factoring not found');
    }

    return factoring;
  }

  async findFactoring(
    organizationId: string,
    filters?: {
      status?: FactoringStatus;
      factorId?: string;
      invoiceId?: string;
      startDate?: Date;
      endDate?: Date;
      page?: number;
      limit?: number;
    },
  ): Promise<{ factoring: InvoiceFactoring[]; total: number }> {
    const { status, factorId, invoiceId, startDate, endDate, page = 1, limit = 20 } = filters || {};

    const queryBuilder = this.factoringRepository
      .createQueryBuilder('f')
      .where('f.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('f.invoice', 'invoice')
      .leftJoinAndSelect('f.factor', 'factor')
      .leftJoinAndSelect('f.repayments', 'repayments');

    if (status) queryBuilder.andWhere('f.status = :status', { status });
    if (factorId) queryBuilder.andWhere('f.factorId = :factorId', { factorId });
    if (invoiceId) queryBuilder.andWhere('f.invoiceId = :invoiceId', { invoiceId });
    if (startDate) queryBuilder.andWhere('f.submittedAt >= :startDate', { startDate });
    if (endDate) queryBuilder.andWhere('f.submittedAt <= :endDate', { endDate });

    queryBuilder
      .orderBy('f.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [factoring, total] = await queryBuilder.getManyAndCount();
    return { factoring, total };
  }

  async createDynamicDiscounting(
    organizationId: string,
    userId: string,
    dto: CreateDynamicDiscountingDto,
  ): Promise<DynamicDiscounting> {
    const invoice = await this.invoiceRepository.findOne({
      where: { id: dto.invoiceId, organization_id: organizationId },
    });

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    if (invoice.customer_id !== dto.buyerId || invoice.vendor_id !== dto.supplierId) {
      throw new BadRequestException('Invoice does not match buyer/supplier');
    }

    const existing = await this.discountingRepository.findOne({
      where: { invoiceId: dto.invoiceId },
    });
    if (existing) {
      throw new BadRequestException('Invoice already has a discounting offer');
    }

    const discountAmount = invoice.total_amount * (dto.discountRate / 100);
    const netAmount = invoice.total_amount - discountAmount;

    const earlyPaymentDate = new Date();
    earlyPaymentDate.setDate(earlyPaymentDate.getDate() + dto.daysEarly);

    const discounting = this.discountingRepository.create({
      organizationId,
      invoiceId: dto.invoiceId,
      buyerId: dto.buyerId,
      supplierId: dto.supplierId,
      discountingType: dto.discountingType,
      invoiceAmount: invoice.total_amount,
      discountRate: dto.discountRate,
      discountAmount,
      netAmount,
      daysEarly: dto.daysEarly,
      originalDueDate: invoice.due_date,
      earlyPaymentDate,
      terms: dto.terms,
      status: DynamicDiscountingStatus.OFFERED,
      offeredAt: new Date(),
    });

    const saved = await this.discountingRepository.save(discounting);

    this.eventEmitter.emit('scf.discounting.created', {
      discountingId: saved.id,
      invoiceId: dto.invoiceId,
      buyerId: dto.buyerId,
      supplierId: dto.supplierId,
      organizationId,
    });

    return saved;
  }

  async acceptDiscounting(
    organizationId: string,
    discountingId: string,
    userId: string,
  ): Promise<DynamicDiscounting> {
    const discounting = await this.discountingRepository.findOne({
      where: { id: discountingId, organizationId },
    });

    if (!discounting) {
      throw new NotFoundException('Discounting offer not found');
    }

    if (discounting.status !== DynamicDiscountingStatus.OFFERED) {
      throw new BadRequestException('Offer is no longer available');
    }

    if (discounting.expiredAt && discounting.expiredAt < new Date()) {
      discounting.status = DynamicDiscountingStatus.EXPIRED;
      discounting.expiredAt = new Date();
      await this.discountingRepository.save(discounting);
      throw new BadRequestException('Offer has expired');
    }

    discounting.status = DynamicDiscountingStatus.ACCEPTED;
    discounting.acceptedAt = new Date();

    const saved = await this.discountingRepository.save(discounting);

    this.eventEmitter.emit('scf.discounting.accepted', {
      discountingId: saved.id,
      invoiceId: discounting.invoiceId,
      organizationId,
    });

    return saved;
  }

  async settleDiscounting(
    organizationId: string,
    discountingId: string,
  ): Promise<DynamicDiscounting> {
    const discounting = await this.discountingRepository.findOne({
      where: { id: discountingId, organizationId },
    });

    if (!discounting) {
      throw new NotFoundException('Discounting not found');
    }

    if (discounting.status !== DynamicDiscountingStatus.ACCEPTED) {
      throw new BadRequestException('Discounting must be accepted before settlement');
    }

    discounting.status = DynamicDiscountingStatus.SETTLED;
    discounting.settledAt = new Date();

    const saved = await this.discountingRepository.save(discounting);

    this.eventEmitter.emit('scf.discounting.settled', {
      discountingId: saved.id,
      invoiceId: discounting.invoiceId,
      netAmount: discounting.netAmount,
      organizationId,
    });

    return saved;
  }

  async findDynamicDiscounting(
    organizationId: string,
    filters?: {
      status?: DynamicDiscountingStatus;
      buyerId?: string;
      supplierId?: string;
      startDate?: Date;
      endDate?: Date;
      page?: number;
      limit?: number;
    },
  ): Promise<{ discounting: DynamicDiscounting[]; total: number }> {
    const { status, buyerId, supplierId, startDate, endDate, page = 1, limit = 20 } = filters || {};

    const queryBuilder = this.discountingRepository
      .createQueryBuilder('d')
      .where('d.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('d.invoice', 'invoice')
      .leftJoinAndSelect('d.buyer', 'buyer')
      .leftJoinAndSelect('d.supplier', 'supplier');

    if (status) queryBuilder.andWhere('d.status = :status', { status });
    if (buyerId) queryBuilder.andWhere('d.buyerId = :buyerId', { buyerId });
    if (supplierId) queryBuilder.andWhere('d.supplierId = :supplierId', { supplierId });
    if (startDate) queryBuilder.andWhere('d.offeredAt >= :startDate', { startDate });
    if (endDate) queryBuilder.andWhere('d.offeredAt <= :endDate', { endDate });

    queryBuilder.orderBy('d.createdAt', 'DESC').skip((page - 1) * limit).take(limit);

    const [discounting, total] = await queryBuilder.getManyAndCount();
    return { discounting, total };
  }

  async createProgram(
    organizationId: string,
    userId: string,
    dto: CreateProgramDto,
  ): Promise<SupplyChainFinanceProgram> {
    const buyer = await this.organizationRepository.findOne({ where: { id: dto.buyerId } });
    if (!buyer) {
      throw new NotFoundException('Buyer organization not found');
    }

    const program = this.programRepository.create({
      organizationId,
      ...dto,
      buyerId: dto.buyerId,
      createdById: userId,
      status: SupplyChainFinanceProgramStatus.DRAFT,
    });

    const saved = await this.programRepository.save(program);

    this.eventEmitter.emit('scf.program.created', {
      programId: saved.id,
      buyerId: dto.buyerId,
      organizationId,
    });

    return saved;
  }

  async approveProgram(
    organizationId: string,
    programId: string,
    userId: string,
  ): Promise<SupplyChainFinanceProgram> {
    const program = await this.programRepository.findOne({
      where: { id: programId, organizationId },
    });

    if (!program) {
      throw new NotFoundException('Program not found');
    }

    if (program.status !== SupplyChainFinanceProgramStatus.DRAFT) {
      throw new BadRequestException('Only draft programs can be approved');
    }

    program.status = SupplyChainFinanceProgramStatus.ACTIVE;
    program.approvedById = userId;
    program.approvedAt = new Date();

    const saved = await this.programRepository.save(program);

    this.eventEmitter.emit('scf.program.approved', {
      programId: saved.id,
      organizationId,
    });

    return saved;
  }

  async onboardSupplier(
    organizationId: string,
    dto: OnboardSupplierDto,
  ): Promise<ProgramSupplier> {
    const program = await this.programRepository.findOne({
      where: { id: dto.programId, organizationId },
    });

    if (!program) {
      throw new NotFoundException('Program not found');
    }

    if (program.status !== SupplyChainFinanceProgramStatus.ACTIVE) {
      throw new BadRequestException('Program must be active to onboard suppliers');
    }

    const supplier = await this.organizationRepository.findOne({ where: { id: dto.supplierId } });
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const existing = await this.programSupplierRepository.findOne({
      where: { programId: dto.programId, supplierId: dto.supplierId },
    });
    if (existing) {
      throw new BadRequestException('Supplier already onboarded');
    }

    const programSupplier = this.programSupplierRepository.create({
      programId: dto.programId,
      supplierId: dto.supplierId,
      status: 'active',
      customTerms: dto.customTerms,
      creditLimit: dto.creditLimit,
      onboardedAt: new Date(),
    });

    const saved = await this.programSupplierRepository.save(programSupplier);

    this.eventEmitter.emit('scf.program.supplier_onboarded', {
      programId: dto.programId,
      supplierId: dto.supplierId,
      organizationId,
    });

    return saved;
  }

  async addFunder(
    organizationId: string,
    dto: AddFunderDto,
  ): Promise<ProgramFunder> {
    const program = await this.programRepository.findOne({
      where: { id: dto.programId, organizationId },
    });

    if (!program) {
      throw new NotFoundException('Program not found');
    }

    const funder = await this.organizationRepository.findOne({ where: { id: dto.funderId } });
    if (!funder) {
      throw new NotFoundException('Funder not found');
    }

    const existing = await this.programFunderRepository.findOne({
      where: { programId: dto.programId, funderId: dto.funderId },
    });
    if (existing) {
      throw new BadRequestException('Funder already added to program');
    }

    if (dto.isPrimary) {
      await this.programFunderRepository.update(
        { programId: dto.programId, isPrimary: true },
        { isPrimary: false },
      );
    }

    const programFunder = this.programFunderRepository.create({
      programId: dto.programId,
      funderId: dto.funderId,
      isPrimary: dto.isPrimary || false,
      allocationRules: dto.allocationRules,
      pricingModel: dto.pricingModel,
      riskAppetite: dto.riskAppetite,
      joinedAt: new Date(),
    });

    const saved = await this.programFunderRepository.save(programFunder);

    this.eventEmitter.emit('scf.program.funder_added', {
      programId: dto.programId,
      funderId: dto.funderId,
      organizationId,
    });

    return saved;
  }

  async findPrograms(
    organizationId: string,
    filters?: {
      status?: SupplyChainFinanceProgramStatus;
      buyerId?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{ programs: SupplyChainFinanceProgram[]; total: number }> {
    const { status, buyerId, page = 1, limit = 20 } = filters || {};

    const queryBuilder = this.programRepository
      .createQueryBuilder('p')
      .where('p.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('p.buyer', 'buyer')
      .leftJoinAndSelect('p.programSuppliers', 'programSuppliers')
      .leftJoinAndSelect('p.programFunders', 'programFunders');

    if (status) queryBuilder.andWhere('p.status = :status', { status });
    if (buyerId) queryBuilder.andWhere('p.buyerId = :buyerId', { buyerId });

    queryBuilder.orderBy('p.createdAt', 'DESC').skip((page - 1) * limit).take(limit);

    const [programs, total] = await queryBuilder.getManyAndCount();
    return { programs, total };
  }

  async createCreditInsurance(
    organizationId: string,
    dto: CreateCreditInsuranceDto,
  ): Promise<CreditInsurance> {
    const supplier = await this.organizationRepository.findOne({ where: { id: dto.supplierId } });
    if (!supplier) throw new NotFoundException('Supplier not found');

    const buyer = await this.organizationRepository.findOne({ where: { id: dto.buyerId } });
    if (!buyer) throw new NotFoundException('Buyer not found');

    if (dto.insurerId) {
      const insurer = await this.organizationRepository.findOne({ where: { id: dto.insurerId } });
      if (!insurer) throw new NotFoundException('Insurer not found');
    }

    const premium = dto.coverageLimit * (dto.premiumRate / 100);

    const insurance = this.creditInsuranceRepository.create({
      organizationId,
      supplierId: dto.supplierId,
      buyerId: dto.buyerId,
      insurerId: dto.insurerId,
      coverageLimit: dto.coverageLimit,
      premium,
      premiumRate: dto.premiumRate,
      startDate: dto.startDate,
      endDate: dto.endDate,
      coveredRisks: dto.coveredRisks,
      exclusions: dto.exclusions,
      policyNumber: dto.policyNumber,
      status: CreditInsuranceStatus.PENDING,
    });

    const saved = await this.creditInsuranceRepository.save(insurance);

    this.eventEmitter.emit('scf.credit_insurance.created', {
      insuranceId: saved.id,
      supplierId: dto.supplierId,
      buyerId: dto.buyerId,
      organizationId,
    });

    return saved;
  }

  async activateCreditInsurance(
    organizationId: string,
    insuranceId: string,
  ): Promise<CreditInsurance> {
    const insurance = await this.creditInsuranceRepository.findOne({
      where: { id: insuranceId, organizationId },
    });

    if (!insurance) throw new NotFoundException('Credit insurance not found');

    insurance.status = CreditInsuranceStatus.ACTIVE;
    return this.creditInsuranceRepository.save(insurance);
  }

  async createPayablesFinance(
    organizationId: string,
    dto: CreatePayablesFinanceDto,
  ): Promise<PayablesFinance> {
    const invoice = await this.invoiceRepository.findOne({
      where: { id: dto.invoiceId, organization_id: organizationId },
    });

    if (!invoice) throw new NotFoundException('Invoice not found');

    if (invoice.customer_id !== dto.buyerId || invoice.vendor_id !== dto.supplierId) {
      throw new BadRequestException('Invoice does not match buyer/supplier');
    }

    const financedAmount = invoice.total_amount;
    const originalDueDate = invoice.due_date;
    const newDueDate = new Date(originalDueDate);
    newDueDate.setDate(newDueDate.getDate() + dto.extendedDays);

    const payablesFinance = this.payablesFinanceRepository.create({
      organizationId,
      buyerId: dto.buyerId,
      supplierId: dto.supplierId,
      invoiceId: dto.invoiceId,
      invoiceAmount: invoice.total_amount,
      financedAmount,
      financeRate: dto.financeRate,
      extendedDays: dto.extendedDays,
      originalDueDate,
      newDueDate,
      terms: dto.terms,
      status: PayablesFinanceStatus.DRAFT,
    });

    const saved = await this.payablesFinanceRepository.save(payablesFinance);

    this.eventEmitter.emit('scf.payables_finance.created', {
      payablesFinanceId: saved.id,
      invoiceId: dto.invoiceId,
      buyerId: dto.buyerId,
      supplierId: dto.supplierId,
      organizationId,
    });

    return saved;
  }

  async approvePayablesFinance(
    organizationId: string,
    payablesFinanceId: string,
  ): Promise<PayablesFinance> {
    const pf = await this.payablesFinanceRepository.findOne({
      where: { id: payablesFinanceId, organizationId },
    });

    if (!pf) throw new NotFoundException('Payables finance not found');

    pf.status = PayablesFinanceStatus.APPROVED;
    pf.approvedAt = new Date();

    return this.payablesFinanceRepository.save(pf);
  }

  async fundPayablesFinance(
    organizationId: string,
    payablesFinanceId: string,
  ): Promise<PayablesFinance> {
    const pf = await this.payablesFinanceRepository.findOne({
      where: { id: payablesFinanceId, organizationId },
    });

    if (!pf) throw new NotFoundException('Payables finance not found');

    pf.status = PayablesFinanceStatus.FUNDED;
    pf.fundedAt = new Date();

    return this.payablesFinanceRepository.save(pf);
  }

  async getSCFDashboard(organizationId: string): Promise<any> {
    const [
      totalFactoring,
      activeFactoring,
      totalDiscounting,
      activeDiscounting,
      totalPrograms,
      activePrograms,
      totalInsurance,
      activeInsurance,
    ] = await Promise.all([
      this.factoringRepository.count({ where: { organizationId } }),
      this.factoringRepository.count({ where: { organizationId, status: In([FactoringStatus.FUNDED, FactoringStatus.APPROVED]) } }),
      this.discountingRepository.count({ where: { organizationId } }),
      this.discountingRepository.count({ where: { organizationId, status: In([DynamicDiscountingStatus.ACCEPTED, DynamicDiscountingStatus.SETTLED]) } }),
      this.programRepository.count({ where: { organizationId } }),
      this.programRepository.count({ where: { organizationId, status: SupplyChainFinanceProgramStatus.ACTIVE } }),
      this.creditInsuranceRepository.count({ where: { organizationId } }),
      this.creditInsuranceRepository.count({ where: { organizationId, status: CreditInsuranceStatus.ACTIVE } }),
    ]);

    const factoringVolume = await this.factoringRepository
      .createQueryBuilder('f')
      .where('f.organizationId = :organizationId', { organizationId })
      .andWhere('f.status IN (:...statuses)', { statuses: [FactoringStatus.FUNDED, FactoringStatus.REPAID] })
      .select('SUM(f.advanceAmount)', 'total')
      .getRawOne();

    const discountingVolume = await this.discountingRepository
      .createQueryBuilder('d')
      .where('d.organizationId = :organizationId', { organizationId })
      .andWhere('d.status IN (:...statuses)', { statuses: [DynamicDiscountingStatus.SETTLED] })
      .select('SUM(d.netAmount)', 'total')
      .getRawOne();

    return {
      factoring: {
        total: totalFactoring,
        active: activeFactoring,
        volume: factoringVolume?.total || 0,
      },
      dynamicDiscounting: {
        total: totalDiscounting,
        active: activeDiscounting,
        volume: discountingVolume?.total || 0,
      },
      programs: {
        total: totalPrograms,
        active: activePrograms,
      },
      creditInsurance: {
        total: totalInsurance,
        active: activeInsurance,
      },
    };
  }
}
