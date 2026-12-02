import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuditService } from '../audit/audit.service';
import {
  DiscountOffer,
  DiscountPayment,
  DiscountProgram,
  SupplierDiscountProfile,
} from './entities/dynamic-discounting.entity';
import {
  cashForecast,
  recommendOffer,
  summarizeOffers,
} from './discounting-math.util';

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number) => Math.round(n * 100) / 100;
const parseDate = (v: unknown): Date | null => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
};
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class DynamicDiscountingService {
  private readonly logger = new Logger(DynamicDiscountingService.name);

  constructor(
    @InjectRepository(DiscountProgram)
    private readonly programRepo: Repository<DiscountProgram>,
    @InjectRepository(DiscountOffer)
    private readonly offerRepo: Repository<DiscountOffer>,
    @InjectRepository(DiscountPayment)
    private readonly paymentRepo: Repository<DiscountPayment>,
    @InjectRepository(SupplierDiscountProfile)
    private readonly profileRepo: Repository<SupplierDiscountProfile>,
    private readonly audit: AuditService,
  ) {}

  private async auditEvent(
    orgId: string,
    userId: string | null,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: orgId,
        actor_user_id: userId || undefined,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Audit write failed for ${action}: ${String(error)}`);
    }
  }

  private async getProgram(orgId: string, id: string): Promise<DiscountProgram> {
    const program = await this.programRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!program) throw new NotFoundException('Discount program not found');
    return program;
  }

  private async getOffer(orgId: string, id: string): Promise<DiscountOffer> {
    const offer = await this.offerRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!offer) throw new NotFoundException('Discount offer not found');
    return offer;
  }

  // ==========================================================
  // PROGRAMS
  // ==========================================================

  async createProgram(
    orgId: string,
    userId: string,
    dto: {
      name: string;
      currency?: string;
      min_annualized_return?: number;
      min_discount_pct?: number;
      max_discount_pct?: number;
      min_days_early?: number;
      max_days_early?: number;
      applies_to?: 'all' | 'listed';
      supplier_ids?: string[];
      budget?: number;
      funding_source?: string;
    },
  ) {
    if (!dto?.name?.trim()) throw new BadRequestException('name is required');
    const minPct = num(dto.min_discount_pct) || 0.5;
    const maxPct = num(dto.max_discount_pct) || 8;
    if (minPct < 0 || maxPct < minPct || maxPct > 100)
      throw new BadRequestException('Invalid discount percentage boundaries');
    const program = await this.programRepo.save(
      this.programRepo.create({
        organization_id: orgId,
        name: dto.name.trim(),
        currency: (dto.currency || 'INR').toUpperCase(),
        min_annualized_return: num(dto.min_annualized_return) || 12,
        min_discount_pct: minPct,
        max_discount_pct: maxPct,
        min_days_early: Math.max(1, num(dto.min_days_early) || 1),
        max_days_early: num(dto.max_days_early) || 90,
        applies_to: dto.applies_to === 'listed' ? 'listed' : 'all',
        supplier_ids: Array.isArray(dto.supplier_ids) ? dto.supplier_ids : [],
        budget: dto.budget != null ? num(dto.budget) : null,
        budget_used: 0,
        funding_source: dto.funding_source || null,
        status: 'active',
        created_by: userId,
      } as unknown) as DiscountProgram,
    );
    await this.auditEvent(orgId, userId, 'discount.program.create', 'discount_program', program.id);
    return program;
  }

  async listPrograms(
    orgId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, num(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, num(filters.limit) || 20));
    const qb = this.programRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('p.status = :status', { status: filters.status });
    qb.orderBy('p.created_at', 'DESC').skip((page - 1) * limit).take(limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async getProgramById(orgId: string, id: string) {
    return this.getProgram(orgId, id);
  }

  async updateProgram(
    orgId: string,
    userId: string,
    id: string,
    dto: Partial<DiscountProgram>,
  ) {
    const program = await this.getProgram(orgId, id);
    if (dto.max_discount_pct !== undefined && dto.min_discount_pct !== undefined) {
      if (num(dto.max_discount_pct) < num(dto.min_discount_pct))
        throw new BadRequestException('max_discount_pct must be >= min_discount_pct');
    }
    const allowed = [
      'name',
      'currency',
      'min_annualized_return',
      'min_discount_pct',
      'max_discount_pct',
      'min_days_early',
      'max_days_early',
      'applies_to',
      'supplier_ids',
      'budget',
      'funding_source',
      'status',
    ];
    for (const key of allowed) {
      if ((dto as any)[key] !== undefined) (program as any)[key] = (dto as any)[key];
    }
    const saved = await this.programRepo.save(program);
    await this.auditEvent(orgId, userId, 'discount.program.update', 'discount_program', saved.id, dto as any);
    return saved;
  }

  // ==========================================================
  // OFFER GENERATION
  // ==========================================================

  async generateOffers(
    orgId: string,
    userId: string,
    body: {
      program_id: string;
      invoices: Array<{
        supplier_id?: string;
        supplier_name?: string;
        invoice_id?: string;
        invoice_number: string;
        invoice_amount: number;
        invoice_date: string;
        due_date: string;
      }>;
    },
  ) {
    const program = await this.getProgram(orgId, body?.program_id);
    if (program.status !== 'active')
      throw new BadRequestException('Discount program is not active');
    if (!Array.isArray(body?.invoices) || body.invoices.length === 0)
      throw new BadRequestException('invoices array is required');
    if (body.invoices.length > 200)
      throw new BadRequestException('A single run may generate at most 200 offers');

    const committed = num(
      await this.offerRepo
        .createQueryBuilder('o')
        .select('COALESCE(SUM(o.discount_amount), 0)', 'total')
        .where('o.organization_id = :orgId', { orgId })
        .andWhere('o.program_id = :programId', { programId: program.id })
        .andWhere("o.status IN ('offered','accepted','paid')")
        .getRawOne()
        .then((r: any) => r?.total),
    );
    let remainingBudget = program.budget != null ? num(program.budget) - committed : Infinity;
    const created: DiscountOffer[] = [];
    const skipped: Array<{ invoice_number: string; reason: string }> = [];

    for (const inv of body.invoices) {
      if (!inv?.invoice_number || !inv?.due_date || !inv?.invoice_amount) {
        skipped.push({ invoice_number: inv?.invoice_number || '(missing)', reason: 'incomplete invoice data' });
        continue;
      }
      if (program.applies_to === 'listed' && !program.supplier_ids?.includes(inv.supplier_id || '')) {
        skipped.push({ invoice_number: inv.invoice_number, reason: 'supplier not enrolled' });
        continue;
      }
      const duplicate = await this.offerRepo.findOne({
        where: {
          organization_id: orgId,
          program_id: program.id,
          invoice_number: inv.invoice_number,
        },
      });
      if (duplicate) {
        skipped.push({ invoice_number: inv.invoice_number, reason: 'offer already exists' });
        continue;
      }
      const due = parseDate(inv.due_date);
      if (!due) {
        skipped.push({ invoice_number: inv.invoice_number, reason: 'invalid due_date' });
        continue;
      }
      const rec = recommendOffer(program, due, new Date());
      if (rec.discount_pct <= 0) {
        skipped.push({ invoice_number: inv.invoice_number, reason: 'outside discount window' });
        continue;
      }
      const amount = num(inv.invoice_amount);
      const discountAmount = round2(amount * (rec.discount_pct / 100));
      if (discountAmount > remainingBudget) {
        skipped.push({ invoice_number: inv.invoice_number, reason: 'program budget exhausted' });
        continue;
      }
      remainingBudget -= discountAmount;
      const payBy = new Date(due.getTime() - rec.days_early * 86_400_000);
      const offer = await this.offerRepo.save(
        this.offerRepo.create({
          organization_id: orgId,
          program_id: program.id,
          supplier_id: inv.supplier_id || null,
          supplier_name: inv.supplier_name || null,
          invoice_id: inv.invoice_id || null,
          invoice_number: inv.invoice_number,
          invoice_amount: round2(amount),
          invoice_date: inv.invoice_date || isoDate(new Date()),
          due_date: isoDate(due),
          days_early: rec.days_early,
          offer_type: 'dynamic',
          discount_pct: rec.discount_pct,
          discount_amount: discountAmount,
          net_amount: round2(amount - discountAmount),
          effective_apr: rec.effective_apr,
          pay_by_date: isoDate(payBy),
          status: 'offered',
          offered_at: new Date(),
          metadata: {},
          created_by: userId,
        } as unknown) as DiscountOffer,
      );
      created.push(offer);
      await this.touchProfile(orgId, inv.supplier_id, inv.supplier_name, {
        countAsOffer: true,
      });
    }

    await this.auditEvent(orgId, userId, 'discount.offers.generate', 'discount_program', program.id, {
      created: created.length,
      skipped: skipped.length,
    });
    return { created: created.length, skipped, offers: created };
  }

  private async touchProfile(
    orgId: string,
    supplierId: string | null | undefined,
    supplierName: string | null | undefined,
    opts: {
      countAsOffer?: boolean;
      captured?: boolean;
      discountPct?: number;
      discountAmount?: number;
    } = {},
  ): Promise<void> {
    if (!supplierId) return;
    let profile = await this.profileRepo.findOne({
      where: { organization_id: orgId, supplier_id: supplierId },
    });
    if (!profile) {
      profile = this.profileRepo.create({
        organization_id: orgId,
        supplier_id: supplierId,
        supplier_name: supplierName || '',
      } as unknown) as SupplierDiscountProfile;
    }
    if (opts.countAsOffer) profile.offers_total += 1;
    if (opts.captured) {
      const accepted = profile.offers_accepted + 1;
      profile.offers_accepted = accepted;
      profile.total_discount_captured = round2(
        num(profile.total_discount_captured) + num(opts.discountAmount),
      );
      // Running mean of the actual discount percentages, not of currency.
      profile.avg_discount_pct = round2(
        (num(profile.avg_discount_pct) * (accepted - 1) + num(opts.discountPct)) / accepted,
      );
    }
    profile.last_offer_at = new Date();
    await this.profileRepo.save(profile);
  }

  // ==========================================================
  // OFFER LIFECYCLE
  // ==========================================================

  async listOffers(
    orgId: string,
    filters: {
      program_id?: string;
      supplier_id?: string;
      status?: string;
      from?: string;
      to?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, num(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, num(filters.limit) || 20));
    const qb = this.offerRepo
      .createQueryBuilder('o')
      .where('o.organization_id = :orgId', { orgId });
    if (filters.program_id)
      qb.andWhere('o.program_id = :program_id', { program_id: filters.program_id });
    if (filters.supplier_id)
      qb.andWhere('o.supplier_id = :supplier_id', { supplier_id: filters.supplier_id });
    if (filters.status) qb.andWhere('o.status = :status', { status: filters.status });
    if (filters.from) qb.andWhere('o.offered_at >= :from', { from: new Date(filters.from) });
    if (filters.to) qb.andWhere('o.offered_at <= :to', { to: new Date(filters.to) });
    qb.orderBy('o.offered_at', 'DESC').skip((page - 1) * limit).take(limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async getOfferById(orgId: string, id: string) {
    return this.getOffer(orgId, id);
  }

  async acceptOffer(orgId: string, userId: string, id: string, payByDate?: string) {
    const offer = await this.getOffer(orgId, id);
    if (offer.status !== 'offered')
      throw new ConflictException(`Offer is ${offer.status}, not offered`);
    if (payByDate) offer.pay_by_date = payByDate;
    offer.status = 'accepted';
    offer.decided_by = userId;
    offer.decided_at = new Date();
    const saved = await this.offerRepo.save(offer);
    await this.auditEvent(orgId, userId, 'discount.offer.accept', 'discount_offer', saved.id, {
      discount_amount: saved.discount_amount,
    });
    return saved;
  }

  async declineOffer(orgId: string, userId: string, id: string, reason?: string) {
    const offer = await this.getOffer(orgId, id);
    if (offer.status !== 'offered')
      throw new ConflictException(`Offer is ${offer.status}, not offered`);
    offer.status = 'declined';
    offer.decided_by = userId;
    offer.decided_at = new Date();
    offer.metadata = { ...(offer.metadata || {}), decline_reason: reason || '' };
    const saved = await this.offerRepo.save(offer);
    await this.auditEvent(orgId, userId, 'discount.offer.decline', 'discount_offer', saved.id);
    return saved;
  }

  async voidOffer(orgId: string, userId: string, id: string, reason?: string) {
    const offer = await this.getOffer(orgId, id);
    if (offer.status === 'paid' || offer.status === 'void')
      throw new ConflictException(`Cannot void a ${offer.status} offer`);
    offer.status = 'void';
    offer.metadata = { ...(offer.metadata || {}), void_reason: reason || '' };
    const saved = await this.offerRepo.save(offer);
    await this.auditEvent(orgId, userId, 'discount.offer.void', 'discount_offer', saved.id);
    return saved;
  }

  async markPaid(
    orgId: string,
    userId: string,
    id: string,
    dto: { method?: string; reference?: string; amount_paid?: number } = {},
  ) {
    const offer = await this.getOffer(orgId, id);
    if (offer.status !== 'accepted')
      throw new ConflictException('Only accepted offers can be marked paid');
    const amountPaid = dto.amount_paid != null ? num(dto.amount_paid) : num(offer.net_amount);
    const payment = await this.paymentRepo.save(
      this.paymentRepo.create({
        organization_id: orgId,
        offer_id: offer.id,
        amount_paid: round2(amountPaid),
        discount_captured: round2(num(offer.discount_amount)),
        method: dto.method || 'bank_transfer',
        reference: dto.reference || null,
        paid_at: new Date(),
        created_by: userId,
      } as unknown) as DiscountPayment,
    );
    offer.status = 'paid';
    offer.paid_at = new Date();
    offer.payment_reference = dto.reference || payment.id;
    await this.offerRepo.save(offer);

    const program = await this.programRepo.findOne({ where: { id: offer.program_id } });
    if (program) {
      program.budget_used = round2(num(program.budget_used) + num(offer.discount_amount));
      await this.programRepo.save(program);
    }
    await this.touchProfile(orgId, offer.supplier_id, offer.supplier_name, {
      captured: true,
      discountPct: num(offer.discount_pct),
      discountAmount: num(offer.discount_amount),
    });
    await this.auditEvent(orgId, userId, 'discount.offer.paid', 'discount_offer', offer.id, {
      payment_id: payment.id,
      discount_captured: offer.discount_amount,
    });
    return payment;
  }

  async listPayments(
    orgId: string,
    filters: { offer_id?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, num(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, num(filters.limit) || 20));
    const qb = this.paymentRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId });
    if (filters.offer_id) qb.andWhere('p.offer_id = :offer_id', { offer_id: filters.offer_id });
    qb.orderBy('p.paid_at', 'DESC').skip((page - 1) * limit).take(limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async listSupplierProfiles(orgId: string) {
    return this.profileRepo.find({
      where: { organization_id: orgId },
      order: { total_discount_captured: 'DESC' },
    });
  }

  // ==========================================================
  // ANALYTICS
  // ==========================================================

  async summary(orgId: string, programId?: string) {
    const qb = this.offerRepo.createQueryBuilder('o').where('o.organization_id = :orgId', { orgId });
    if (programId) qb.andWhere('o.program_id = :programId', { programId });
    const offers = await qb.getMany();
    const s = summarizeOffers(offers as any);
    const captured = await this.paymentRepo
      .createQueryBuilder('p')
      .select('COALESCE(SUM(p.discount_captured), 0)', 'total')
      .where('p.organization_id = :orgId', { orgId })
      .getRawOne();
    return {
      ...s,
      realized_savings: round2(num(captured?.total)),
      expired_count: offers.filter((o) => o.status === 'expired').length,
      declined_count: offers.filter((o) => o.status === 'declined').length,
      generated_at: new Date().toISOString(),
    };
  }

  async bySupplier(orgId: string) {
    const profiles = await this.listSupplierProfiles(orgId);
    return profiles.map((p) => ({
      supplier_id: p.supplier_id,
      supplier_name: p.supplier_name,
      offers_total: p.offers_total,
      offers_accepted: p.offers_accepted,
      acceptance_rate_pct:
        p.offers_total > 0 ? round2((p.offers_accepted / p.offers_total) * 100) : 0,
      total_discount_captured: round2(num(p.total_discount_captured)),
      avg_discount_pct: num(p.avg_discount_pct),
      last_offer_at: p.last_offer_at,
    }));
  }

  async forecast(orgId: string, days = 30) {
    const offers = await this.offerRepo.find({ where: { organization_id: orgId } });
    return {
      horizon_days: Math.max(1, num(days) || 30),
      committed_cash: cashForecast(offers as any, days),
      generated_at: new Date().toISOString(),
    };
  }

  // ==========================================================
  // SCHEDULED MAINTENANCE
  // ==========================================================

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async expireStaleOffers(): Promise<void> {
    try {
      const today = isoDate(new Date());
      const stale = await this.offerRepo
        .createQueryBuilder('o')
        .where("o.status = 'offered'")
        .andWhere('o.pay_by_date < :today', { today })
        .getMany();
      for (const offer of stale) {
        offer.status = 'expired';
        offer.metadata = { ...(offer.metadata || {}), expired_automatically: true };
        await this.offerRepo.save(offer);
      }
      if (stale.length > 0)
        this.logger.log(`Expired ${stale.length} stale discount offers.`);
    } catch (error) {
      this.logger.error(`Discount offer expiry cron failed: ${String(error)}`);
    }
  }
}
