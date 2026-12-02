import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  SupplyChainFinanceProgram,
  ProgramStatus,
  ProgramType,
  FundingModel,
} from '../entities/supply-chain-finance.entity';
import {
  DiscountOffer,
  OfferStatus,
} from '../entities/discount-offer.entity';
import {
  EarlyPayment,
  PaymentStatus,
} from '../entities/early-payment.entity';
import {
  FactoringArrangement,
  ArrangementStatus,
} from '../entities/factoring-arrangement.entity';
import {
  WorkingCapitalInsight,
  InsightType,
  InsightSeverity,
} from '../entities/working-capital-insight.entity';

import { Organization } from '../../iam/entities/organization.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AiService } from '../../ai/ai.service';

@Injectable()
export class SupplyChainFinanceService {
  constructor(
    @InjectRepository(SupplyChainFinanceProgram)
    private readonly programRepository: Repository<SupplyChainFinanceProgram>,
    @InjectRepository(DiscountOffer)
    private readonly offerRepository: Repository<DiscountOffer>,
    @InjectRepository(EarlyPayment)
    private readonly paymentRepository: Repository<EarlyPayment>,
    @InjectRepository(FactoringArrangement)
    private readonly factoringRepository: Repository<FactoringArrangement>,
    @InjectRepository(WorkingCapitalInsight)
    private readonly insightRepository: Repository<WorkingCapitalInsight>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => AiService))
    private readonly aiService: AiService,
  ) {}

  // ==================== PROGRAMS ====================

  async createProgram(dto: any, userId: string): Promise<SupplyChainFinanceProgram> {
    const org = await this.organizationRepository.findOne({ where: { id: dto.organizationId } });
    if (!org) throw new NotFoundException('Organization not found');

    const program = this.programRepository.create({
      ...dto,
      createdById: userId,
      status: dto.status || ProgramStatus.DRAFT,
      type: dto.type || ProgramType.DYNAMIC_DISCOUNTING,
      fundingModel: dto.fundingModel || FundingModel.BUYER_FUNDED,
      currency: dto.currency || 'INR',
      discountConfig: dto.discountConfig || {
        baseDiscountRate: 2,
        maxDiscountRate: 15,
        minDiscountRate: 0.5,
        earlyPaymentDays: 30,
        standardPaymentTerms: 60,
        discountStep: 0.5,
        rateCalculationMethod: 'annualized',
        tieredRates: [
          { day: 10, rate: 15 },
          { day: 20, rate: 10 },
          { day: 30, rate: 5 },
        ],
      },
      eligibility: dto.eligibility || {},
      funding: dto.funding || {},
      rules: dto.rules || {
        autoApprove: false,
        approvalThreshold: 100000,
        offerExpiryHours: 72,
        minDaysToOffer: 1,
        allowPartialPayment: true,
      },
      performance: {
        totalOffers: 0, acceptedOffers: 0, acceptanceRate: 0,
        totalEarlyPayments: 0, totalDiscountEarned: 0, avgDiscountRate: 0,
        avgDaysEarly: 0, avgProcessingTimeHours: 0, supplierSatisfaction: 0,
      },
      compliance: dto.compliance || {},
      integrations: dto.integrations || {},
      metadata: dto.metadata || {},
    } as any) as unknown as SupplyChainFinanceProgram;

    const saved = await this.programRepository.save(program);

    await this.auditService.log({
      action: 'scf_program.created',
      resourceType: 'scf_program',
      resourceId: saved.id,
      userId,
      organizationId: dto.organizationId,
      metadata: { name: saved.name, type: saved.type },
    });

    this.eventEmitter.emit('scf_program.created', { program: saved, userId });
    return saved;
  }

  async getProgram(id: string, organizationId: string): Promise<SupplyChainFinanceProgram> {
    const program = await this.programRepository.findOne({ where: { id, organizationId } });
    if (!program) throw new NotFoundException('Program not found');
    return program;
  }

  async updateProgram(id: string, dto: any, userId: string, organizationId: string): Promise<SupplyChainFinanceProgram> {
    const program = await this.getProgram(id, organizationId);
    Object.assign(program, dto);
    const saved = await this.programRepository.save(program);
    await this.auditService.log({
      action: 'scf_program.updated',
      resourceType: 'scf_program',
      resourceId: saved.id,
      userId,
      organizationId,
      metadata: { changes: Object.keys(dto) },
    });
    return saved;
  }

  async listPrograms(dto: any): Promise<{ data: SupplyChainFinanceProgram[]; total: number }> {
    const qb = this.programRepository.createQueryBuilder('program')
      .where('program.organizationId = :orgId', { orgId: dto.organizationId });
    if (dto.search) qb.andWhere('(program.name ILIKE :s OR program.description ILIKE :s)', { s: `%${dto.search}%` });
    if (dto.status) qb.andWhere('program.status = :status', { status: dto.status });
    if (dto.type) qb.andWhere('program.type = :type', { type: dto.type });
    qb.orderBy('program.createdAt', 'DESC').skip((dto.page - 1) * dto.pageSize).take(dto.pageSize);
    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async activateProgram(id: string, userId: string, organizationId: string): Promise<SupplyChainFinanceProgram> {
    const program = await this.getProgram(id, organizationId);
    if (program.status !== ProgramStatus.DRAFT && program.status !== ProgramStatus.PAUSED) {
      throw new BadRequestException('Only draft or paused programs can be activated');
    }
    program.status = ProgramStatus.ACTIVE;
    program.startDate = new Date();
    const saved = await this.programRepository.save(program);
    await this.auditService.log({
      action: 'scf_program.activated', resourceType: 'scf_program',
      resourceId: saved.id, userId, organizationId, metadata: {},
    });
    this.eventEmitter.emit('scf_program.activated', { program: saved, userId });
    return saved;
  }

  // ==================== DISCOUNT OFFERS ====================

  async generateOffers(dto: any, userId: string): Promise<DiscountOffer[]> {
    const program = await this.getProgram(dto.programId, dto.organizationId);
    if (program.status !== ProgramStatus.ACTIVE) {
      throw new BadRequestException('Program must be active to generate offers');
    }

    // In production this integrates with the AP/invoice subsystem. We compute
    // offers for the invoices passed in, or return an empty set when no feed is
    // configured — never fabricate invoice data.
    const invoices: any[] = dto.invoices || [];
    const offers: DiscountOffer[] = [];
    const cfg = program.discountConfig || {};

    for (const invoice of invoices.slice(0, dto.maxOffers || 100)) {
      const amount = Number(invoice.amount || 0);
      if (amount < (dto.minInvoiceAmount || 0)) continue;
      if (dto.supplierId && invoice.supplierId !== dto.supplierId) continue;

      const daysEarly = Number(cfg.earlyPaymentDays || 30);
      const rate = this.calculateDiscountRate(daysEarly, cfg);
      const discountAmount = amount * (rate / 100);

      const offer = this.offerRepository.create({
        organizationId: dto.organizationId,
        programId: program.id,
        invoiceId: invoice.id,
        supplierId: invoice.supplierId,
        supplierName: invoice.supplierName,
        invoiceNumber: invoice.invoiceNumber || invoice.id,
        invoiceAmount: amount,
        originalAmount: amount,
        discountAmount,
        discountRate: rate,
        earlyPaymentDays: daysEarly,
        originalDueDate: invoice.dueDate ? new Date(invoice.dueDate) : undefined,
        earlyPaymentDate: new Date(Date.now() + daysEarly * 24 * 60 * 60 * 1000),
        expiresAt: new Date(Date.now() + (program.rules?.offerExpiryHours || 72) * 60 * 60 * 1000),
        status: OfferStatus.GENERATED,
        calculation: {
          method: cfg.rateCalculationMethod || 'annualized',
          annualizedReturn: rate * (365 / Math.max(daysEarly, 1)),
          daysSaved: daysEarly,
          effectiveApy: rate * (365 / Math.max(daysEarly, 1)),
          formula: 'discount = amount * rate / 100',
          assumptions: [],
        },
        supplierResponse: {},
        approval: { required: !program.rules?.autoApprove, status: 'pending' },
        payment: {},
        communication: {},
        metadata: {},
      } as any) as unknown as DiscountOffer;

      offers.push(await this.offerRepository.save(offer));
    }

    await this.auditService.log({
      action: 'scf_offers.generated', resourceType: 'scf_offer',
      resourceId: program.id, userId, organizationId: dto.organizationId,
      metadata: { count: offers.length },
    });

    this.eventEmitter.emit('scf_offers.generated', { program, offers, userId });
    return offers;
  }

  private calculateDiscountRate(daysEarly: number, cfg: any): number {
    const tiers: Array<{ day: number; rate: number }> = cfg.tieredRates || [];
    const matching = tiers.filter(t => daysEarly <= t.day).sort((a, b) => a.day - b.day)[0];
    if (matching) return Math.min(matching.rate, cfg.maxDiscountRate || 15);
    return Math.max(cfg.minDiscountRate || 0.5, cfg.baseDiscountRate || 2);
  }

  async listOffers(dto: any): Promise<{ data: DiscountOffer[]; total: number }> {
    const qb = this.offerRepository.createQueryBuilder('offer')
      .where('offer.organizationId = :orgId', { orgId: dto.organizationId });
    if (dto.programId) qb.andWhere('offer.programId = :pid', { pid: dto.programId });
    if (dto.status) qb.andWhere('offer.status = :status', { status: dto.status });
    if (dto.supplierId) qb.andWhere('offer.supplierId = :sid', { sid: dto.supplierId });
    qb.orderBy('offer.createdAt', 'DESC').skip((dto.page - 1) * dto.pageSize).take(dto.pageSize);
    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async acceptOffer(id: string, dto: any, userId: string, organizationId: string): Promise<DiscountOffer> {
    const offer = await this.offerRepository.findOne({ where: { id, organizationId } });
    if (!offer) throw new NotFoundException('Offer not found');
    if (offer.status !== OfferStatus.SENT && offer.status !== OfferStatus.VIEWED) {
      throw new BadRequestException('Only sent/viewed offers can be accepted');
    }
    if (offer.expiresAt && new Date(offer.expiresAt) < new Date()) {
      offer.status = OfferStatus.EXPIRED;
      await this.offerRepository.save(offer);
      throw new BadRequestException('Offer has expired');
    }
    offer.status = OfferStatus.ACCEPTED;
    offer.supplierResponse = {
      ...offer.supplierResponse,
      respondedAt: new Date().toISOString(),
      accepted: true,
      comments: dto.comments,
    };
    const saved = await this.offerRepository.save(offer);

    // Create early payment record
    await this.createEarlyPayment(saved, userId);

    await this.auditService.log({
      action: 'scf_offer.accepted', resourceType: 'scf_offer',
      resourceId: saved.id, userId, organizationId,
      metadata: { discountAmount: saved.discountAmount },
    });
    this.eventEmitter.emit('scf_offer.accepted', { offer: saved, userId });
    return saved;
  }

  async rejectOffer(id: string, dto: any, userId: string, organizationId: string): Promise<DiscountOffer> {
    const offer = await this.offerRepository.findOne({ where: { id, organizationId } });
    if (!offer) throw new NotFoundException('Offer not found');
    offer.status = OfferStatus.REJECTED;
    offer.supplierResponse = {
      ...offer.supplierResponse,
      respondedAt: new Date().toISOString(),
      accepted: false,
      reason: dto.reason,
      comments: dto.comments,
    };
    const saved = await this.offerRepository.save(offer);
    this.eventEmitter.emit('scf_offer.rejected', { offer: saved, userId });
    return saved;
  }

  private async createEarlyPayment(offer: DiscountOffer, userId: string): Promise<EarlyPayment> {
    const payment = this.paymentRepository.create({
      organizationId: offer.organizationId,
      programId: offer.programId,
      offerId: offer.id,
      invoiceId: offer.invoiceId,
      supplierId: offer.supplierId,
      supplierName: offer.supplierName,
      paymentAmount: Number(offer.invoiceAmount) - Number(offer.discountAmount),
      invoiceAmount: offer.invoiceAmount,
      discountAmount: offer.discountAmount,
      daysEarly: offer.earlyPaymentDays,
      status: PaymentStatus.PENDING,
      originalDueDate: offer.originalDueDate,
      paymentDetails: {},
      accounting: {},
      verification: {},
      reconciliation: {},
      metadata: {},
    } as any) as unknown as EarlyPayment;
    return this.paymentRepository.save(payment);
  }

  async listPayments(dto: any): Promise<{ data: EarlyPayment[]; total: number }> {
    const qb = this.paymentRepository.createQueryBuilder('payment')
      .where('payment.organizationId = :orgId', { orgId: dto.organizationId });
    if (dto.status) qb.andWhere('payment.status = :status', { status: dto.status });
    if (dto.supplierId) qb.andWhere('payment.supplierId = :sid', { sid: dto.supplierId });
    qb.orderBy('payment.createdAt', 'DESC').skip((dto.page - 1) * dto.pageSize).take(dto.pageSize);
    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async completePayment(id: string, paymentDetails: any, userId: string, organizationId: string): Promise<EarlyPayment> {
    const payment = await this.paymentRepository.findOne({ where: { id, organizationId } });
    if (!payment) throw new NotFoundException('Payment not found');
    payment.status = PaymentStatus.COMPLETED;
    payment.paymentDate = new Date();
    payment.paymentDetails = { ...payment.paymentDetails, ...paymentDetails };
    const saved = await this.paymentRepository.save(payment);

    // Update offer status
    if (payment.offerId) {
      const offer = await this.offerRepository.findOne({ where: { id: payment.offerId } });
      if (offer) {
        offer.status = OfferStatus.PAID;
        offer.payment = { ...offer.payment, paymentId: saved.id, paidAt: new Date().toISOString(), amount: saved.paymentAmount, status: 'completed' };
        await this.offerRepository.save(offer);
      }
    }

    // Update program performance
    const program = await this.programRepository.findOne({ where: { id: payment.programId } });
    if (program) {
      program.performance = {
        ...program.performance,
        totalEarlyPayments: (program.performance?.totalEarlyPayments || 0) + 1,
        totalDiscountEarned: (program.performance?.totalDiscountEarned || 0) + Number(payment.discountAmount),
      };
      await this.programRepository.save(program);
    }

    await this.auditService.log({
      action: 'scf_payment.completed', resourceType: 'scf_payment',
      resourceId: saved.id, userId, organizationId,
      metadata: { amount: saved.paymentAmount, discount: saved.discountAmount },
    });
    return saved;
  }

  // ==================== FACTORING ====================

  async createFactoring(dto: any, userId: string): Promise<FactoringArrangement> {
    const arrangement = this.factoringRepository.create({
      ...dto,
      status: ArrangementStatus.DRAFT,
      terms: dto.terms || {},
      performance: { totalInvoicesFactored: 0, totalAmountFactored: 0, totalFeesPaid: 0, avgDaysToFunding: 0, defaultRate: 0, disputesCount: 0 },
      compliance: dto.compliance || {},
      metadata: {},
    } as any) as unknown as FactoringArrangement;
    return this.factoringRepository.save(arrangement);
  }

  async listFactorings(dto: any): Promise<{ data: FactoringArrangement[]; total: number }> {
    const qb = this.factoringRepository.createQueryBuilder('factoring')
      .where('factoring.organizationId = :orgId', { orgId: dto.organizationId });
    if (dto.status) qb.andWhere('factoring.status = :status', { status: dto.status });
    qb.orderBy('factoring.createdAt', 'DESC');
    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  // ==================== WORKING CAPITAL INSIGHTS ====================

  async generateWorkingCapitalInsights(organizationId: string, data: any): Promise<WorkingCapitalInsight[]> {
    const aiInsights = await this.aiService.analyzeMarketIntelligence({
      content: JSON.stringify(data),
      source: 'working_capital_analysis',
    });

    const insights: WorkingCapitalInsight[] = [];
    const recommendations = aiInsights.recommendations || [];

    for (const rec of recommendations.slice(0, 10)) {
      const insight = this.insightRepository.create({
        organizationId,
        type: InsightType.DISCOUNT_OPPORTUNITY,
        title: rec.action || 'Working capital optimization',
        description: rec.rationale || rec.description || '',
        severity: InsightSeverity.MEDIUM,
        financialImpact: rec.expectedBenefit || 0,
        confidence: Number(aiInsights.confidenceLevel || 50),
        metrics: data,
        evidence: [],
        recommendations: [{
          action: rec.action,
          priority: rec.priority || 'medium',
          effort: rec.effort || 'medium',
          expectedBenefit: rec.expectedBenefit || 0,
          timeline: rec.timeline || '',
        }],
        acknowledged: false,
        metadata: {},
      } as any) as unknown as WorkingCapitalInsight;
      insights.push(await this.insightRepository.save(insight));
    }
    return insights;
  }

  async listInsights(dto: any): Promise<{ data: WorkingCapitalInsight[]; total: number }> {
    const qb = this.insightRepository.createQueryBuilder('insight')
      .where('insight.organizationId = :orgId', { orgId: dto.organizationId });
    if (dto.severity) qb.andWhere('insight.severity = :severity', { severity: dto.severity });
    if (dto.unacknowledgedOnly) qb.andWhere('insight.acknowledged = false');
    qb.orderBy('insight.createdAt', 'DESC');
    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async acknowledgeInsight(id: string, userId: string, organizationId: string): Promise<WorkingCapitalInsight> {
    const insight = await this.insightRepository.findOne({ where: { id, organizationId } });
    if (!insight) throw new NotFoundException('Insight not found');
    insight.acknowledged = true;
    insight.acknowledgedById = userId;
    insight.acknowledgedAt = new Date();
    return this.insightRepository.save(insight);
  }

  // ==================== CRON ====================

  @Cron(CronExpression.EVERY_DAY_AT_5AM)
  async expireStaleOffers(): Promise<void> {
    const expired = await this.offerRepository.find({
      where: { status: In([OfferStatus.GENERATED, OfferStatus.SENT, OfferStatus.VIEWED]) },
    });
    for (const offer of expired) {
      if (offer.expiresAt && new Date(offer.expiresAt) < new Date()) {
        offer.status = OfferStatus.EXPIRED;
        await this.offerRepository.save(offer);
      }
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async generateWeeklyInsights(): Promise<void> {
    const orgs = await this.organizationRepository.find({ where: { status: 'active' } });
    for (const org of orgs) {
      const programs = await this.programRepository.find({ where: { organizationId: org.id, status: ProgramStatus.ACTIVE } });
      if (programs.length === 0) continue;
      try {
        await this.generateWorkingCapitalInsights(org.id, {
          programCount: programs.length,
          totalDiscountEarned: programs.reduce((s, p) => s + (p.performance?.totalDiscountEarned || 0), 0),
          acceptanceRate: programs.reduce((s, p) => s + (p.performance?.acceptanceRate || 0), 0) / programs.length,
        });
      } catch (error) {
        console.error(`Failed to generate insights for org ${org.id}:`, error);
      }
    }
  }

  // ==================== DASHBOARD ====================

  async getDashboard(organizationId: string): Promise<any> {
    const programs = await this.programRepository.find({ where: { organizationId } });
    const offers = await this.offerRepository.find({ where: { organizationId } });
    const payments = await this.paymentRepository.find({ where: { organizationId } });
    const insights = await this.insightRepository.find({ where: { organizationId, acknowledged: false } });

    const totalDiscountEarned = payments.reduce((s, p) => s + Number(p.discountAmount), 0);
    const totalPaymentAmount = payments.reduce((s, p) => s + Number(p.paymentAmount), 0);
    const avgDaysEarly = payments.length ? payments.reduce((s, p) => s + p.daysEarly, 0) / payments.length : 0;
    const acceptanceRate = offers.length ? offers.filter(o => o.status === OfferStatus.ACCEPTED || o.status === OfferStatus.PAID).length / offers.length * 100 : 0;

    return {
      programs: programs.length,
      activePrograms: programs.filter(p => p.status === ProgramStatus.ACTIVE).length,
      totalOffers: offers.length,
      acceptedOffers: offers.filter(o => o.status === OfferStatus.ACCEPTED).length,
      pendingOffers: offers.filter(o => o.status === OfferStatus.SENT || o.status === OfferStatus.VIEWED).length,
      totalPayments: payments.length,
      totalDiscountEarned,
      totalPaymentAmount,
      avgDaysEarly,
      acceptanceRate,
      unacknowledgedInsights: insights.length,
      programsByType: programs.reduce((acc, p) => { acc[p.type] = (acc[p.type] || 0) + 1; return acc; }, {} as Record<string, number>),
      recentPayments: payments.slice(0, 10),
      topInsights: insights.slice(0, 5),
    };
  }
}
