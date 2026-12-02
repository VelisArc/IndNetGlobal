import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import {
  TaxDetermination,
  TaxExemptionCertificate,
  TaxFilingPeriod,
  TaxJurisdiction,
  TaxRate,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  computeInvoice,
  computeTax,
  dueDateForPeriod,
  periodEnd,
  resolveRate,
  round2,
  summarizeFiling,
  validateExemption,
  type RateCategory,
  type RoundingMethod,
  type SupplyType,
} from './indirect-tax-math.util';

export interface TaxActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Multi-jurisdiction indirect-tax determination, certificates and filing. */
@Injectable()
export class IndirectTaxService {
  private readonly logger = new Logger(IndirectTaxService.name);

  constructor(
    @InjectRepository(TaxJurisdiction)
    private readonly jurisdictions: Repository<TaxJurisdiction>,
    @InjectRepository(TaxRate)
    private readonly rates: Repository<TaxRate>,
    @InjectRepository(TaxExemptionCertificate)
    private readonly certificates: Repository<TaxExemptionCertificate>,
    @InjectRepository(TaxDetermination)
    private readonly determinations: Repository<TaxDetermination>,
    @InjectRepository(TaxFilingPeriod)
    private readonly filings: Repository<TaxFilingPeriod>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): TaxActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: TaxActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Indirect tax audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`Indirect tax event ${topic} failed: ${String(error)}`);
    }
  }

  private async jurisdictionOrThrow(organizationId: string, id: string) {
    const jurisdiction = await this.jurisdictions.findOne({
      where: { id, organizationId },
    });
    if (!jurisdiction) throw new NotFoundException('Tax jurisdiction not found');
    return jurisdiction;
  }

  // ---- Jurisdictions -----------------------------------------------------

  async createJurisdiction(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const name = String(input.name || '').trim();
    if (!name) throw new BadRequestException('name is required');
    const country = String(input.country || '').trim().toUpperCase();
    if (country.length !== 2) throw new BadRequestException('country must be a 2-letter code');
    const duplicate = await this.jurisdictions.findOne({
      where: { organizationId, code },
    });
    if (duplicate) throw new ConflictException(`Jurisdiction ${code} already exists`);
    const saved = await this.jurisdictions.save(
      this.jurisdictions.create({
        organizationId,
        code,
        name,
        country,
        taxSystem: input.tax_system || 'vat',
        baseRatePct: round2(Number(input.base_rate_pct) || 0),
        currency: String(input.currency || 'USD').toUpperCase(),
        filingFrequency: input.filing_frequency || 'monthly',
        reverseCharge: input.reverse_charge !== false,
        notes: input.notes || null,
      }),
    );
    await this.log(actor, 'indirect_tax.jurisdiction.created', 'tax_jurisdiction', saved.id, {
      code,
    });
    return saved;
  }

  async listJurisdictions(organizationId: string) {
    return this.jurisdictions.find({
      where: { organizationId },
      order: { code: 'ASC' },
    });
  }

  // ---- Rates -------------------------------------------------------------

  async createRate(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    await this.jurisdictionOrThrow(organizationId, input.jurisdiction_id);
    const ratePct = Number(input.rate_pct);
    if (!Number.isFinite(ratePct) || ratePct < 0 || ratePct > 100) {
      throw new BadRequestException('rate_pct must be between 0 and 100');
    }
    if (input.effective_to && String(input.effective_to) < String(input.effective_from)) {
      throw new BadRequestException('effective_to must not be before effective_from');
    }
    const saved = await this.rates.save(
      this.rates.create({
        organizationId,
        jurisdictionId: input.jurisdiction_id,
        category: input.category || 'standard',
        supplyType: input.supply_type || 'goods',
        region: input.region || null,
        ratePct,
        effectiveFrom: input.effective_from,
        effectiveTo: input.effective_to || null,
        notes: input.notes || null,
      }),
    );
    await this.log(actor, 'indirect_tax.rate.created', 'tax_rate', saved.id, {
      jurisdiction_id: input.jurisdiction_id,
      rate_pct: ratePct,
    });
    return saved;
  }

  async listRates(organizationId: string, jurisdictionId?: string) {
    const qb = this.rates
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });
    if (jurisdictionId) qb.andWhere('r.jurisdiction_id = :jurisdictionId', { jurisdictionId });
    return qb.orderBy('r.effective_from', 'DESC').take(MAX_ROWS).getMany();
  }

  // ---- Certificates ------------------------------------------------------

  async createCertificate(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    await this.jurisdictionOrThrow(organizationId, input.jurisdiction_id);
    const code = String(input.code || '').trim();
    const partyName = String(input.party_name || '').trim();
    if (!code) throw new BadRequestException('code is required');
    if (!partyName) throw new BadRequestException('party_name is required');
    if (input.expires_on && String(input.expires_on) < String(input.issued_on)) {
      throw new BadRequestException('expires_on must not be before issued_on');
    }
    const saved = await this.certificates.save(
      this.certificates.create({
        organizationId,
        code,
        jurisdictionId: input.jurisdiction_id,
        partyName,
        exemptionKind: input.exemption_kind || 'resale',
        issuedOn: input.issued_on,
        expiresOn: input.expires_on || null,
        status: 'active',
        notes: input.notes || null,
      }),
    );
    await this.log(actor, 'indirect_tax.certificate.created', 'tax_exemption_certificate', saved.id, {
      code,
    });
    return saved;
  }

  async listCertificates(organizationId: string, status?: string) {
    const qb = this.certificates
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (status && status !== 'all') qb.andWhere('c.status = :status', { status });
    return qb.orderBy('c.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async revokeCertificate(
    userId: string,
    organizationId: string,
    id: string,
    notes?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const certificate = await this.certificates.findOne({
      where: { id, organizationId },
    });
    if (!certificate) throw new NotFoundException('Certificate not found');
    if (certificate.status === 'revoked') {
      throw new BadRequestException('Certificate is already revoked');
    }
    certificate.status = 'revoked';
    if (notes !== undefined) certificate.notes = notes || null;
    const saved = await this.certificates.save(certificate);
    await this.log(actor, 'indirect_tax.certificate.revoked', 'tax_exemption_certificate', id);
    await this.emit(organizationId, 'indirect_tax.certificate.revoked', {
      certificate_id: id,
    });
    return saved;
  }

  // ---- Determination -----------------------------------------------------

  async determine(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const jurisdiction = await this.jurisdictionOrThrow(
      organizationId,
      input.jurisdiction_id,
    );
    const reference = String(input.reference || '').trim();
    if (!reference) throw new BadRequestException('reference is required');
    const base = Number(input.taxable_base);
    if (!Number.isFinite(base) || base < 0) {
      throw new BadRequestException('taxable_base must be zero or positive');
    }
    const determinedAt = input.determined_at || new Date().toISOString().slice(0, 10);
    const supplyType: SupplyType = input.supply_type === 'services' ? 'services' : 'goods';
    const requestedCategory: RateCategory = (input.category || 'standard') as RateCategory;
    const roundingMethod: RoundingMethod = (input.rounding_method || 'line') as RoundingMethod;

    const applicable = await this.rates.find({
      where: { organizationId, jurisdictionId: jurisdiction.id },
    });
    const rate = resolveRate(applicable as any, {
      date: determinedAt,
      category: requestedCategory,
      supplyType,
      region: input.region || null,
    });
    if (!rate) {
      throw new BadRequestException(
        `No effective ${requestedCategory} rate for ${jurisdiction.code} on ${determinedAt}`,
      );
    }

    let category = requestedCategory;
    let exempt = category === 'exempt' || category === 'zero';
    let certificateId: string | null = null;
    if (input.certificate_id) {
      const certificate = await this.certificates.findOne({
        where: { id: input.certificate_id, organizationId },
      });
      if (!certificate) throw new NotFoundException('Certificate not found');
      certificateId = certificate.id;
      const check = validateExemption(certificate as any, determinedAt);
      if (check.valid) {
        category = 'exempt';
        exempt = true;
      } else if (requestedCategory !== 'exempt') {
        throw new BadRequestException(`Exemption certificate ${check.reason}`);
      }
    }

    const reverseCharge =
      jurisdiction.reverseCharge && input.direction === 'purchase'
        ? true
        : Boolean(input.reverse_charge);

    const result = computeTax({
      taxableBase: base,
      ratePct: Number(rate.ratePct),
      category,
      reverseCharge,
      roundingMethod,
    });

    const saved = await this.determinations.save(
      this.determinations.create({
        organizationId,
        reference,
        jurisdictionId: jurisdiction.id,
        direction: input.direction === 'purchase' ? 'purchase' : 'sale',
        supplyType,
        category,
        region: input.region || null,
        taxableBase: result.taxableBase,
        ratePct: result.ratePct,
        taxAmount: result.taxAmount,
        reverseCharge: result.reverseCharge,
        exempt: result.exempt,
        certificateId,
        roundingMethod,
        currency: jurisdiction.currency,
        determinedAt,
        notes: input.notes || null,
      }),
    );
    await this.log(actor, 'indirect_tax.determination.created', 'tax_determination', saved.id, {
      reference,
      tax_amount: result.taxAmount,
    });
    await this.emit(organizationId, 'indirect_tax.determination.created', {
      determination_id: saved.id,
      reference,
      tax_amount: result.taxAmount,
    });
    return saved;
  }

  async listDeterminations(
    organizationId: string,
    filters: { jurisdictionId?: string; direction?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.determinations
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId });
    if (filters.jurisdictionId) {
      qb.andWhere('d.jurisdiction_id = :jurisdictionId', {
        jurisdictionId: filters.jurisdictionId,
      });
    }
    if (filters.direction && filters.direction !== 'all') {
      qb.andWhere('d.direction = :direction', { direction: filters.direction });
    }
    const [items, total] = await qb
      .orderBy('d.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  /** Preview a multi-line invoice total without persisting a determination. */
  async previewInvoice(organizationId: string, input: any) {
    const jurisdiction = await this.jurisdictionOrThrow(
      organizationId,
      input.jurisdiction_id,
    );
    const lines = Array.isArray(input.lines) ? input.lines : [];
    if (lines.length === 0) throw new BadRequestException('lines are required');
    const method: RoundingMethod = (input.rounding_method || 'line') as RoundingMethod;
    const rates = await this.rates.find({
      where: { organizationId, jurisdictionId: jurisdiction.id },
    });
    const resolved = lines.map((line: any) => {
      const rate = resolveRate(rates as any, {
        date: input.determined_at || new Date().toISOString().slice(0, 10),
        category: (line.category || 'standard') as RateCategory,
        supplyType: line.supply_type === 'services' ? 'services' : 'goods',
        region: line.region || null,
      });
      if (!rate) {
        throw new BadRequestException(
          `No effective rate for ${jurisdiction.code} on line ${line.reference || ''}`,
        );
      }
      return {
        taxableBase: Number(line.taxable_base) || 0,
        ratePct: Number(rate.ratePct),
        category: (line.category || 'standard') as RateCategory,
        reverseCharge: Boolean(line.reverse_charge),
      };
    });
    const totals = computeInvoice(resolved, method);
    return { ...totals, currency: jurisdiction.currency, lines: resolved.length };
  }

  // ---- Filing ------------------------------------------------------------

  async prepareFiling(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const jurisdiction = await this.jurisdictionOrThrow(
      organizationId,
      input.jurisdiction_id,
    );
    const period = String(input.period || '').trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      throw new BadRequestException('period must be YYYY-MM');
    }
    const existing = await this.filings.findOne({
      where: { organizationId, jurisdictionId: jurisdiction.id, period },
    });
    if (existing && existing.status !== 'open') {
      throw new ConflictException(`Filing for ${period} is ${existing.status}`);
    }
    const end = periodEnd(period);
    const start = `${period}-01`;
    const rows = await this.determinations
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId })
      .andWhere('d.jurisdiction_id = :jurisdictionId', { jurisdictionId: jurisdiction.id })
      .andWhere('d.determined_at >= :start', { start })
      .andWhere('d.determined_at <= :end', { end })
      .getMany();
    const summary = summarizeFiling(
      rows.map((row) => ({
        direction: row.direction as 'sale' | 'purchase',
        taxableBase: Number(row.taxableBase),
        taxAmount: Number(row.taxAmount),
      })),
    );
    const dueDate = dueDateForPeriod(period);
    const filing = existing || this.filings.create({ organizationId });
    filing.jurisdictionId = jurisdiction.id;
    filing.period = period;
    filing.dueDate = dueDate;
    filing.status = 'prepared';
    filing.preparedAt = new Date();
    filing.taxableSales = summary.taxableSales;
    filing.outputTax = summary.outputTax;
    filing.taxablePurchases = summary.taxablePurchases;
    filing.inputTax = summary.inputTax;
    filing.netPayable = summary.netPayable;
    const saved = await this.filings.save(filing);
    await this.log(actor, 'indirect_tax.filing.prepared', 'tax_filing_period', saved.id, {
      period,
      net_payable: summary.netPayable,
    });
    await this.emit(organizationId, 'indirect_tax.filing.prepared', {
      filing_id: saved.id,
      period,
      net_payable: summary.netPayable,
    });
    return saved;
  }

  async listFilings(organizationId: string, status?: string) {
    const qb = this.filings
      .createQueryBuilder('f')
      .where('f.organization_id = :organizationId', { organizationId });
    if (status && status !== 'all') qb.andWhere('f.status = :status', { status });
    return qb.orderBy('f.period', 'DESC').take(MAX_ROWS).getMany();
  }

  private async transitionFiling(
    userId: string,
    organizationId: string,
    id: string,
    from: string[],
    to: 'filed' | 'paid',
  ) {
    const actor = this.actor(userId, organizationId);
    const filing = await this.filings.findOne({ where: { id, organizationId } });
    if (!filing) throw new NotFoundException('Filing not found');
    if (!from.includes(filing.status)) {
      throw new BadRequestException(
        `Cannot mark ${filing.period} as ${to} from ${filing.status}`,
      );
    }
    await this.dataSource.transaction(async (manager) => {
      filing.status = to;
      if (to === 'filed') filing.filedAt = new Date();
      if (to === 'paid') filing.paidAt = new Date();
      await manager.save(TaxFilingPeriod, filing);
    });
    await this.log(actor, `indirect_tax.filing.${to}`, 'tax_filing_period', id, {
      period: filing.period,
    });
    await this.emit(organizationId, `indirect_tax.filing.${to}`, {
      filing_id: id,
      period: filing.period,
    });
    return filing;
  }

  fileFiling(userId: string, organizationId: string, id: string) {
    return this.transitionFiling(userId, organizationId, id, ['prepared'], 'filed');
  }

  payFiling(userId: string, organizationId: string, id: string) {
    return this.transitionFiling(userId, organizationId, id, ['filed'], 'paid');
  }

  // ---- Dashboard ---------------------------------------------------------

  async getDashboard(organizationId: string) {
    const [jurisdictions, determinations, filings, certificates] = await Promise.all([
      this.jurisdictions.find({ where: { organizationId } }),
      this.determinations.find({ where: { organizationId } }),
      this.filings.find({ where: { organizationId } }),
      this.certificates.find({ where: { organizationId } }),
    ]);
    const today = new Date().toISOString().slice(0, 10);
    const outputTax = determinations
      .filter((row) => row.direction === 'sale')
      .reduce((sum, row) => sum + Number(row.taxAmount), 0);
    const inputTax = determinations
      .filter((row) => row.direction === 'purchase')
      .reduce((sum, row) => sum + Number(row.taxAmount), 0);
    return {
      jurisdictions: {
        total: jurisdictions.length,
        systems: Array.from(new Set(jurisdictions.map((j) => j.taxSystem))),
      },
      determinations: {
        total: determinations.length,
        exempt: determinations.filter((row) => row.exempt).length,
        reverse_charge: determinations.filter((row) => row.reverseCharge).length,
      },
      output_tax: round2(outputTax),
      input_tax: round2(inputTax),
      net_position: round2(outputTax - inputTax),
      filings: {
        total: filings.length,
        open: filings.filter((row) => row.status === 'open').length,
        prepared: filings.filter((row) => row.status === 'prepared').length,
        filed: filings.filter((row) => row.status === 'filed').length,
        overdue: filings.filter(
          (row) => row.status !== 'paid' && String(row.dueDate) < today,
        ).length,
      },
      certificates: {
        total: certificates.length,
        active: certificates.filter((row) => row.status === 'active').length,
        expiring: certificates.filter(
          (row) =>
            row.status === 'active' &&
            row.expiresOn &&
            String(row.expiresOn) >= today &&
            String(row.expiresOn) <= addDays(today, 30),
        ).length,
      },
    };
  }
}

function addDays(date: string, days: number): string {
  const value = new Date(date);
  if (!Number.isFinite(value.getTime())) return date;
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}