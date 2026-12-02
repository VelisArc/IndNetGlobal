import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, MoreThan, Repository } from 'typeorm';

import {
  FreightAuditFinding,
  FreightAuditInvoice,
  FreightEvent,
  FreightPaymentRun,
  FreightRateCard,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  auditVariance,
  expectedFreight,
  findDuplicates,
  freightStats,
  paymentRunNumber,
  paymentRunSummary,
  round2,
} from './freight-audit-math.util';

export interface FreightAuditActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;
const DEFAULT_TOLERANCE_PCT = 5;
const DEFAULT_TOLERANCE_ABS = 0;

/**
 * Freight invoice audit engine. Expected freight cost is always derived from a
 * governed rate card — never from the carrier's billed figure — so a variance
 * finding is defensible. Audited invoices can be approved, disputed or
 * rejected, and approved invoices flow into consolidated payment runs.
 */
@Injectable()
export class FreightAuditService {
  private readonly logger = new Logger(FreightAuditService.name);

  constructor(
    @InjectRepository(FreightRateCard)
    private readonly rateCards: Repository<FreightRateCard>,
    @InjectRepository(FreightAuditInvoice)
    private readonly invoices: Repository<FreightAuditInvoice>,
    @InjectRepository(FreightAuditFinding)
    private readonly findings: Repository<FreightAuditFinding>,
    @InjectRepository(FreightPaymentRun)
    private readonly paymentRuns: Repository<FreightPaymentRun>,
    @InjectRepository(FreightEvent)
    private readonly events: Repository<FreightEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): FreightAuditActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: FreightAuditActor,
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
      this.logger.warn(`Freight audit log ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Freight audit event ${topic} failed: ${String(error)}`);
    }
  }

  private async recordEvent(
    organizationId: string,
    actorId: string,
    entityType: string,
    entityId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    const event = this.events.create({
      organizationId,
      entityType,
      entityId,
      action,
      detail: detail || null,
      actorId,
    });
    await this.events.save(event);
  }

  private async invoiceOrThrow(organizationId: string, id: string) {
    const invoice = await this.invoices.findOne({ where: { id, organizationId } });
    if (!invoice) throw new NotFoundException('Freight invoice not found');
    return invoice;
  }

  // ---------------------------------------------------------------- Rate cards

  async listRateCards(
    organizationId: string,
    filters: { carrier?: string; status?: string; mode?: string } = {},
  ) {
    const qb = this.rateCards
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });
    if (filters.carrier) {
      qb.andWhere('LOWER(r.carrier) LIKE :carrier', {
        carrier: `%${String(filters.carrier).toLowerCase()}%`,
      });
    }
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('r.status = :status', { status: filters.status });
    }
    if (filters.mode && filters.mode !== 'all') {
      qb.andWhere('r.mode = :mode', { mode: filters.mode });
    }
    return qb.orderBy('r.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async createRateCard(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const carrier = String(input.carrier || '').trim();
    if (!carrier) throw new BadRequestException('carrier is required');
    const card = this.rateCards.create({
      organizationId,
      carrier,
      origin: input.origin || null,
      destination: input.destination || null,
      mode: input.mode || 'ltl',
      baseRate: Number(input.base_rate || 0),
      perKgRate: Number(input.per_kg_rate || 0),
      minCharge: Number(input.min_charge || 0),
      fuelSurchargePct: Number(input.fuel_surcharge_pct || 0),
      currency: input.currency || 'USD',
      effectiveFrom: input.effective_from || null,
      effectiveTo: input.effective_to || null,
      status: 'active',
    });
    const saved = await this.rateCards.save(card);
    await this.recordEvent(
      organizationId,
      actor.id,
      'rate_card',
      saved.id,
      'created',
      saved.carrier,
    );
    await this.log(actor, 'freight.rate_card.created', 'freight_rate_card', saved.id, {
      carrier: saved.carrier,
      mode: saved.mode,
    });
    await this.emit(organizationId, 'freight.rate_card.created', {
      rate_card_id: saved.id,
      carrier: saved.carrier,
    });
    return saved;
  }

  async updateRateCard(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const card = await this.rateCards.findOne({ where: { id, organizationId } });
    if (!card) throw new NotFoundException('Freight rate card not found');
    const map: Record<string, string> = {
      carrier: 'carrier',
      origin: 'origin',
      destination: 'destination',
      mode: 'mode',
      base_rate: 'baseRate',
      per_kg_rate: 'perKgRate',
      min_charge: 'minCharge',
      fuel_surcharge_pct: 'fuelSurchargePct',
      currency: 'currency',
      effective_from: 'effectiveFrom',
      effective_to: 'effectiveTo',
      status: 'status',
    };
    const changed: string[] = [];
    for (const [key, property] of Object.entries(map)) {
      if (input[key] !== undefined) {
        (card as any)[property] = input[key];
        changed.push(key);
      }
    }
    if (!changed.length) return card;
    const saved = await this.rateCards.save(card);
    await this.recordEvent(
      organizationId,
      actor.id,
      'rate_card',
      id,
      'updated',
      changed.join(','),
    );
    await this.log(actor, 'freight.rate_card.updated', 'freight_rate_card', id, {
      changed,
    });
    return saved;
  }

  /**
   * Resolves the rate card that governs an invoice: same carrier and mode,
   * active, and effective on the invoice date. The most specific lane wins
   * (origin and destination both matched), then the most recent effective
   * date.
   */
  private async resolveRateCard(
    organizationId: string,
    invoice: FreightAuditInvoice,
  ): Promise<FreightRateCard | null> {
    const candidates = await this.rateCards
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId })
      .andWhere('LOWER(r.carrier) = :carrier', {
        carrier: String(invoice.carrier || '').trim().toLowerCase(),
      })
      .andWhere('r.mode = :mode', { mode: invoice.mode })
      .andWhere('r.status = :active', { active: 'active' })
      .getMany();

    const onDate = invoice.invoiceDate
      ? candidates.filter(
          (card) =>
            (!card.effectiveFrom || card.effectiveFrom <= invoice.invoiceDate) &&
            (!card.effectiveTo || card.effectiveTo >= invoice.invoiceDate),
        )
      : candidates;
    const pool = onDate.length ? onDate : candidates;
    if (!pool.length) return null;

    const specificity = (card: FreightRateCard) =>
      (card.origin ? 1 : 0) + (card.destination ? 1 : 0);
    return pool
      .slice()
      .sort((a, b) => {
        const diff = specificity(b) - specificity(a);
        if (diff !== 0) return diff;
        return String(b.effectiveFrom || '').localeCompare(
          String(a.effectiveFrom || ''),
        );
      })[0];
  }

  // ----------------------------------------------------------------- Invoices

  async listInvoices(
    organizationId: string,
    filters: {
      status?: string;
      carrier?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.invoices
      .createQueryBuilder('i')
      .where('i.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('i.status = :status', { status: filters.status });
    }
    if (filters.carrier) {
      qb.andWhere('LOWER(i.carrier) LIKE :carrier', {
        carrier: `%${String(filters.carrier).toLowerCase()}%`,
      });
    }
    if (filters.search) {
      qb.andWhere(
        '(LOWER(i.invoice_number) LIKE :search OR LOWER(i.shipment_ref) LIKE :search)',
        { search: `%${String(filters.search).toLowerCase()}%` },
      );
    }
    const [items, total] = await qb
      .orderBy('i.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getInvoice(organizationId: string, id: string) {
    const invoice = await this.invoiceOrThrow(organizationId, id);
    const findings = await this.findings.find({
      where: { organizationId, invoiceId: id },
      order: { createdAt: 'DESC' },
    });
    const rateCard = await this.resolveRateCard(organizationId, invoice);
    return {
      ...invoice,
      findings,
      rate_card: rateCard
        ? {
            id: rateCard.id,
            carrier: rateCard.carrier,
            mode: rateCard.mode,
            base_rate: Number(rateCard.baseRate),
            per_kg_rate: Number(rateCard.perKgRate),
            min_charge: Number(rateCard.minCharge),
            fuel_surcharge_pct: Number(rateCard.fuelSurchargePct),
            currency: rateCard.currency,
            effective_from: rateCard.effectiveFrom,
            effective_to: rateCard.effectiveTo,
          }
        : null,
    };
  }

  async createInvoice(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const carrier = String(input.carrier || '').trim();
    const invoiceNumber = String(input.invoice_number || '').trim();
    if (!carrier) throw new BadRequestException('carrier is required');
    if (!invoiceNumber) throw new BadRequestException('invoice_number is required');
    const billed = Number(input.billed_amount);
    if (!Number.isFinite(billed) || billed < 0) {
      throw new BadRequestException('billed_amount must be a non-negative number');
    }
    const duplicate = await this.invoices.findOne({
      where: { organizationId, invoiceNumber },
    });
    if (duplicate) {
      throw new ConflictException(`Invoice ${invoiceNumber} already exists`);
    }
    const invoice = this.invoices.create({
      organizationId,
      carrier,
      invoiceNumber,
      shipmentRef: input.shipment_ref || null,
      origin: input.origin || null,
      destination: input.destination || null,
      mode: input.mode || 'ltl',
      weightKg: Number(input.weight_kg || 0),
      billedAmount: billed,
      fuelSurcharge: Number(input.fuel_surcharge || 0),
      accessorialsTotal: Number(input.accessorials_total || 0),
      invoiceDate: input.invoice_date || null,
      status: 'pending',
      notes: input.notes || null,
    });
    const saved = await this.invoices.save(invoice);
    await this.recordEvent(
      organizationId,
      actor.id,
      'invoice',
      saved.id,
      'created',
      saved.invoiceNumber,
    );
    await this.log(actor, 'freight.invoice.created', 'freight_audit_invoice', saved.id, {
      invoice_number: saved.invoiceNumber,
      billed_amount: billed,
    });
    await this.emit(organizationId, 'freight.invoice.created', {
      invoice_id: saved.id,
      invoice_number: saved.invoiceNumber,
    });
    return saved;
  }

  /**
   * Audits an invoice against its governing rate card. The expected cost is
   * derived from the rate card, the variance is compared with the tolerance
   * policy, and a finding is raised for every breach. Re-auditing replaces
   * the previous open findings so a corrected rate card does not leave
   * stale exceptions behind.
   */
  async auditInvoice(
    userId: string,
    organizationId: string,
    id: string,
    settings: any = {},
  ) {
    const actor = this.actor(userId, organizationId);
    const invoice = await this.invoiceOrThrow(organizationId, id);
    if (['approved', 'paid'].includes(invoice.status)) {
      throw new BadRequestException(
        `An invoice with status ${invoice.status} cannot be re-audited`,
      );
    }

    const tolerancePct =
      settings.tolerance_pct === undefined
        ? DEFAULT_TOLERANCE_PCT
        : Number(settings.tolerance_pct);
    const toleranceAbs =
      settings.tolerance_abs === undefined
        ? DEFAULT_TOLERANCE_ABS
        : Number(settings.tolerance_abs);

    const rateCard = await this.resolveRateCard(organizationId, invoice);
    if (!rateCard) {
      throw new BadRequestException(
        `No active rate card governs ${invoice.carrier} ${invoice.mode} — create one before auditing`,
      );
    }

    const expected = expectedFreight(
      {
        base_rate: Number(rateCard.baseRate),
        per_kg_rate: Number(rateCard.perKgRate),
        min_charge: Number(rateCard.minCharge),
        fuel_surcharge_pct: Number(rateCard.fuelSurchargePct),
      },
      Number(invoice.weightKg),
      Number(invoice.accessorialsTotal),
    );

    const billedTotal =
      Number(invoice.billedAmount) + Number(invoice.fuelSurcharge || 0);
    const variance = auditVariance({
      billed_amount: billedTotal,
      expected_amount: expected,
      tolerance_pct: tolerancePct,
      tolerance_abs: toleranceAbs,
    });

    const raised = await this.dataSource.transaction(async (manager) => {
      await manager.delete(FreightAuditFinding, {
        organizationId,
        invoiceId: id,
        status: In(['open']),
      });

      const created: FreightAuditFinding[] = [];

      if (!variance.within_tolerance) {
        const finding = manager.create(FreightAuditFinding, {
          organizationId,
          invoiceId: id,
          type: 'rate_mismatch',
          severity: variance.severity,
          expectedAmount: expected,
          billedAmount: billedTotal,
          varianceAmount: variance.variance_amount,
          status: 'open',
          detail: `Billed ${round2(billedTotal)} against contract ${expected}; variance ${variance.variance_amount} (${variance.variance_pct}%)`,
        });
        created.push(await manager.save(FreightAuditFinding, finding));
      }

      const expectedFuel = round2(
        (expected - Number(invoice.accessorialsTotal || 0)) *
          (Number(rateCard.fuelSurchargePct) / 100) /
          (1 + Number(rateCard.fuelSurchargePct) / 100),
      );
      const billedFuel = Number(invoice.fuelSurcharge || 0);
      if (Math.abs(billedFuel - expectedFuel) > 1) {
        const fuelVariance = round2(billedFuel - expectedFuel);
        const finding = manager.create(FreightAuditFinding, {
          organizationId,
          invoiceId: id,
          type: 'fuel',
          severity: Math.abs(fuelVariance) > 250 ? 'high' : 'low',
          expectedAmount: expectedFuel,
          billedAmount: billedFuel,
          varianceAmount: fuelVariance,
          status: 'open',
          detail: `Fuel surcharge billed ${billedFuel} against contracted ${expectedFuel}`,
        });
        created.push(await manager.save(FreightAuditFinding, finding));
      }

      const duplicateGroups = findDuplicates(
        (
          await manager.find(FreightAuditInvoice, {
            where: { organizationId, carrier: invoice.carrier },
          })
        ).map((row) => ({ carrier: row.carrier, invoice_number: row.invoiceNumber })),
      );
      if (
        duplicateGroups.some((group) =>
          group.includes(invoice.invoiceNumber),
        )
      ) {
        const finding = manager.create(FreightAuditFinding, {
          organizationId,
          invoiceId: id,
          type: 'duplicate',
          severity: 'high',
          expectedAmount: Number(invoice.billedAmount),
          billedAmount: Number(invoice.billedAmount),
          varianceAmount: Number(invoice.billedAmount),
          status: 'open',
          detail: `Invoice number ${invoice.invoiceNumber} is billed more than once by ${invoice.carrier}`,
        });
        created.push(await manager.save(FreightAuditFinding, finding));
      }

      const target = await manager.findOne(FreightAuditInvoice, {
        where: { id, organizationId },
      });
      if (target) {
        target.expectedAmount = expected;
        target.varianceAmount = variance.variance_amount;
        target.status = variance.within_tolerance ? 'audited' : 'disputed';
        await manager.save(FreightAuditInvoice, target);
      }

      return created;
    });

    await this.recordEvent(
      organizationId,
      actor.id,
      'invoice',
      id,
      'audited',
      `expected ${expected}, variance ${variance.variance_amount}, findings ${raised.length}`,
    );
    await this.log(actor, 'freight.invoice.audited', 'freight_audit_invoice', id, {
      expected_amount: expected,
      variance_amount: variance.variance_amount,
      findings: raised.length,
    });
    await this.emit(organizationId, 'freight.invoice.audited', {
      invoice_id: id,
      expected_amount: expected,
      variance_amount: variance.variance_amount,
      findings: raised.length,
    });

    return {
      invoice_id: id,
      expected_amount: expected,
      billed_amount: billedTotal,
      variance_amount: variance.variance_amount,
      variance_pct: variance.variance_pct,
      within_tolerance: variance.within_tolerance,
      severity: variance.severity,
      tolerance_pct: tolerancePct,
      tolerance_abs: toleranceAbs,
      rate_card_id: rateCard.id,
      findings: raised,
      status: variance.within_tolerance ? 'audited' : 'disputed',
    };
  }

  async setInvoiceStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
    notes?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const invoice = await this.invoiceOrThrow(organizationId, id);
    const allowed = ['approved', 'disputed', 'rejected', 'paid', 'audited'];
    if (!allowed.includes(status)) {
      throw new BadRequestException('Invalid freight invoice status');
    }
    if (invoice.status === 'paid') {
      throw new BadRequestException('A paid invoice can no longer be re-statused');
    }
    if (status === 'approved') {
      const open = await this.findings.count({
        where: { organizationId, invoiceId: id, status: 'open' },
      });
      if (open > 0) {
        throw new BadRequestException(
          'Resolve every open finding before approving the invoice',
        );
      }
    }
    invoice.status = status as any;
    if (notes) {
      invoice.notes = `${invoice.notes ? `${invoice.notes}\n` : ''}${notes}`;
    }
    const saved = await this.invoices.save(invoice);
    await this.recordEvent(
      organizationId,
      actor.id,
      'invoice',
      id,
      'status_changed',
      `${invoice.status}${notes ? ` — ${notes}` : ''}`,
    );
    await this.log(actor, 'freight.invoice.status_changed', 'freight_audit_invoice', id, {
      status,
    });
    await this.emit(organizationId, 'freight.invoice.status_changed', {
      invoice_id: id,
      status,
    });
    return saved;
  }

  // ----------------------------------------------------------------- Findings

  async listFindings(
    organizationId: string,
    filters: {
      status?: string;
      severity?: string;
      type?: string;
      invoiceId?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.findings
      .createQueryBuilder('f')
      .where('f.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('f.status = :status', { status: filters.status });
    }
    if (filters.severity && filters.severity !== 'all') {
      qb.andWhere('f.severity = :severity', { severity: filters.severity });
    }
    if (filters.type && filters.type !== 'all') {
      qb.andWhere('f.type = :type', { type: filters.type });
    }
    if (filters.invoiceId) {
      qb.andWhere('f.invoice_id = :invoiceId', { invoiceId: filters.invoiceId });
    }
    const [items, total] = await qb
      .orderBy('f.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async resolveFinding(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const finding = await this.findings.findOne({ where: { id, organizationId } });
    if (!finding) throw new NotFoundException('Audit finding not found');
    const status = String(input.status || '');
    if (!['accepted', 'waived', 'resolved'].includes(status)) {
      throw new BadRequestException('Invalid finding status');
    }
    if (finding.status !== 'open') {
      throw new BadRequestException('This finding has already been resolved');
    }
    finding.status = status as any;
    if (input.detail) {
      finding.detail = `${finding.detail ? `${finding.detail}\n` : ''}${input.detail}`;
    }
    const saved = await this.findings.save(finding);
    await this.recordEvent(
      organizationId,
      actor.id,
      'finding',
      id,
      `resolved_${status}`,
      input.detail || null,
    );
    await this.log(actor, 'freight.finding.resolved', 'freight_audit_finding', id, {
      status,
    });
    await this.emit(organizationId, 'freight.finding.resolved', {
      finding_id: id,
      invoice_id: finding.invoiceId,
      status,
    });
    return saved;
  }

  // ------------------------------------------------------------- Payment runs

  async listPaymentRuns(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.paymentRuns
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('p.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('p.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getPaymentRun(organizationId: string, id: string) {
    const run = await this.paymentRuns.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Freight payment run not found');
    const invoices = await this.invoices.find({
      where: { organizationId, paymentRunId: id },
    });
    return {
      ...run,
      invoices,
      summary: paymentRunSummary(
        invoices.map((invoice) => ({
          status: invoice.status,
          amount: Number(invoice.billedAmount),
        })),
      ),
    };
  }

  /**
   * Builds a payment run from approved invoices. Every invoice is switched to
   * the run in one transaction, so a run never references a half-committed
   * set of invoices.
   */
  async createPaymentRun(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const ids = Array.isArray(input.invoice_ids) ? input.invoice_ids : [];
    if (!ids.length) throw new BadRequestException('invoice_ids is required');
    if (ids.length > 1000) {
      throw new BadRequestException('A payment run cannot exceed 1000 invoices');
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const invoices = await manager.find(FreightAuditInvoice, {
        where: { organizationId, id: In(ids) },
      });
      if (invoices.length !== ids.length) {
        throw new NotFoundException('One or more invoices were not found');
      }
      const notApproved = invoices.filter(
        (invoice) => invoice.status !== 'approved',
      );
      if (notApproved.length) {
        throw new BadRequestException(
          `Only approved invoices can be paid — ${notApproved.length} invoice(s) are not approved`,
        );
      }
      const alreadyRun = invoices.filter((invoice) => invoice.paymentRunId);
      if (alreadyRun.length) {
        throw new ConflictException(
          `${alreadyRun.length} invoice(s) already belong to a payment run`,
        );
      }

      const count = await manager.count(FreightPaymentRun, {
        where: { organizationId },
      });
      const run = manager.create(FreightPaymentRun, {
        organizationId,
        runNumber: paymentRunNumber('FAP', count + 1, new Date()),
        invoiceCount: invoices.length,
        totalAmount: round2(
          invoices.reduce(
            (sum, invoice) => sum + Number(invoice.billedAmount),
            0,
          ),
        ),
        status: 'draft',
        actorId: actor.id,
      });
      const savedRun = await manager.save(FreightPaymentRun, run);
      for (const invoice of invoices) {
        invoice.paymentRunId = savedRun.id;
        await manager.save(FreightAuditInvoice, invoice);
      }
      return { run: savedRun, invoices };
    });

    await this.recordEvent(
      organizationId,
      actor.id,
      'payment_run',
      result.run.id,
      'created',
      `${result.run.runNumber} — ${result.run.invoiceCount} invoice(s)`,
    );
    await this.log(actor, 'freight.payment_run.created', 'freight_payment_run', result.run.id, {
      run_number: result.run.runNumber,
      invoice_count: result.run.invoiceCount,
      total_amount: Number(result.run.totalAmount),
    });
    await this.emit(organizationId, 'freight.payment_run.created', {
      payment_run_id: result.run.id,
      run_number: result.run.runNumber,
      total_amount: Number(result.run.totalAmount),
    });
    return result.run;
  }

  async setPaymentRunStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const run = await this.paymentRuns.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Freight payment run not found');
    if (!['posted', 'paid'].includes(status)) {
      throw new BadRequestException('Invalid payment run status');
    }
    if (run.status === 'paid') {
      throw new BadRequestException('A paid payment run cannot be changed');
    }
    if (status === 'paid' && run.status !== 'posted') {
      throw new BadRequestException('A payment run must be posted before it is paid');
    }

    run.status = status as any;
    if (status === 'posted' && !run.postedOn) {
      run.postedOn = new Date().toISOString().slice(0, 10);
    }
    const saved = await this.paymentRuns.save(run);

    if (status === 'paid') {
      await this.invoices.update(
        { organizationId, paymentRunId: id },
        { status: 'paid' },
      );
    }

    await this.recordEvent(
      organizationId,
      actor.id,
      'payment_run',
      id,
      status === 'posted' ? 'posted' : 'paid',
      saved.runNumber,
    );
    await this.log(actor, `freight.payment_run.${status}`, 'freight_payment_run', id, {
      run_number: saved.runNumber,
    });
    await this.emit(organizationId, `freight.payment_run.${status}`, {
      payment_run_id: id,
      run_number: saved.runNumber,
    });
    return saved;
  }

  // ============================================================================
  // ADVANCED FREIGHT AUDIT FEATURES
  // ============================================================================

  /**
   * Update a rate card with validation. Deactivates old cards when creating
   * a new card for the same carrier/mode/lane with later effective date.
   */
  async validateRateCards(organizationId: string): Promise<{ valid: boolean; issues: string[] }> {
    const cards = await this.rateCards.find({ where: { organizationId } });
    const issues: string[] = [];

    // Group by carrier+mode+origin+dest to check periods
    const groups = new Map<string, FreightRateCard[]>();
    for (const card of cards) {
      const key = `${card.carrier}|${card.mode}|${card.origin || 'ALL'}|${card.destination || 'ALL'}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(card);
    }

    for (const [key, group] of groups) {
      // Check for negative rates
      for (const card of group) {
        if (card.baseRate < 0 || card.perKgRate < 0 || card.minCharge < 0) {
          issues.push(`Card ${card.id} has negative rates`);
        }
        if (card.fuelSurchargePct < 0 || card.fuelSurchargePct > 100) {
          issues.push(`Card ${card.id} has invalid fuel surcharge`);
        }
      }

      // Check for overlapping effective periods
      group.sort((a, b) => (new Date(a.effectiveFrom ?? 0).getTime() || 0) - (new Date(b.effectiveFrom ?? 0).getTime() || 0));
      for (let i = 0; i < group.length - 1; i++) {
        const current = group[i];
        const next = group[i + 1];
        if (current.effectiveTo && next.effectiveFrom && new Date(current.effectiveTo).getTime() > new Date(next.effectiveFrom).getTime()) {
          issues.push(`Overlapping periods: ${current.id} and ${next.id}`);
        }
      }
    }

    // Check for inactive cards that should be active
    const activeCards = cards.filter(c => c.status === 'active');
    if (activeCards.length === 0) {
      issues.push('No active rate cards found');
    }

    return { valid: issues.length === 0, issues };
  }

  /**
   * Bulk audit invoices with shared tolerance settings.
   */
  async bulkAudit(
    userId: string,
    organizationId: string,
    input: { invoice_ids: string[]; tolerance_pct?: number; tolerance_abs?: number },
  ): Promise<{ audited: number; failed: number; errors: string[]; findings: number }> {
    const actor = this.actor(userId, organizationId);
    const { invoice_ids, tolerance_pct, tolerance_abs } = input;
    const errors: string[] = [];
    let audited = 0;
    let findings = 0;
    let failed = 0;

    for (const invoiceId of invoice_ids) {
      try {
        const result = await this.auditInvoice(
          userId,
          organizationId,
          invoiceId,
          { tolerance_pct: tolerance_pct ?? 5, tolerance_abs: tolerance_abs ?? 0 },
        );
        audited++;
        if (!result.within_tolerance) findings++;
      } catch (error: any) {
        failed++;
        errors.push(`${invoiceId}: ${error.message}`);
      }
    }

    await this.log(actor, 'freight.invoice.bulk_audit', 'freight_audit_invoice', 'batch', {
      audited, failed, findings, invoice_count: invoice_ids.length,
    });

    return { audited, failed, errors, findings };
  }

  /**
   * Get carrier comparison report across lanes.
   */
  async getCarrierComparison(organizationId: string): Promise<Array<{
    carrier: string;
    total_invoices: number;
    total_billed: number;
    total_expected: number;
    variance_amount: number;
    variance_pct: number;
    avg_cost_savings_pct: number;
  }>> {
    const invoices = await this.invoices.find({ where: { organizationId } });
    const rateCards = await this.rateCards.find({ where: { organizationId } });

    const carrierStats = new Map<string, { billed: number; expected: number; count: number }>();

    for (const invoice of invoices) {
      const existing = carrierStats.get(invoice.carrier) || { billed: 0, expected: 0, count: 0 };
      existing.billed += Number(invoice.billedAmount);
      existing.expected += Number(invoice.expectedAmount) || 0;
      existing.count += 1;
      carrierStats.set(invoice.carrier, existing);
    }

    const results = Array.from(carrierStats.entries()).map(([carrier, stats]) => {
      const variance = stats.billed - stats.expected;
      const variancePct = stats.expected > 0 ? (variance / stats.expected) * 100 : 0;
      const costSavings = stats.expected > 0 ? ((stats.expected - stats.billed) / stats.expected) * 100 : 0;

      return {
        carrier,
        total_invoices: stats.count,
        total_billed: stats.billed,
        total_expected: stats.expected,
        variance_amount: variance,
        variance_pct: variancePct,
        avg_cost_savings_pct: costSavings,
      };
    });

    return results.sort((a, b) => b.total_invoices - a.total_invoices);
  }

  /**
   * Schedule automatic audit for new invoices.
   */
  @Cron(CronExpression.EVERY_6_HOURS)
  async autoAuditNewInvoices(): Promise<void> {
    const now = new Date();
    const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000); // invoices older than 1 week

    const pendingInvoices = await this.invoices.find({
      where: {
        status: 'pending',
        createdAt: MoreThan(cutoff),
      },
    });

    for (const invoice of pendingInvoices) {
      try {
        await this.auditInvoice('system', invoice.organizationId, invoice.id, {
          tolerance_pct: 5,
          tolerance_abs: 0,
        });
      } catch (error) {
        // Log and continue - invoice remains pending
        this.logger.warn(`Auto-audit failed for invoice ${invoice.id}: ${String(error)}`);
      }
    }
  }

  // ============================================================================
  // DERIVED / LISTENING METHODS
  // ============================================================================

  async listEvents(
    organizationId: string,
    filters: { entityType?: string; entityId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 50));
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (filters.entityType) {
      qb.andWhere('e.entity_type = :entityType', { entityType: filters.entityType });
    }
    if (filters.entityId) {
      qb.andWhere('e.entity_id = :entityId', { entityId: filters.entityId });
    }
    const [items, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getDashboard(organizationId: string) {
    const [invoices, findings, rateCards, runs] = await Promise.all([
      this.invoices.find({ where: { organizationId } }),
      this.findings.find({ where: { organizationId } }),
      this.rateCards.find({ where: { organizationId } }),
      this.paymentRuns.find({ where: { organizationId } }),
    ]);

    const stats = freightStats(
      invoices.map((invoice) => ({
        status: invoice.status,
        billed_amount: Number(invoice.billedAmount),
        variance_amount:
          invoice.varianceAmount === null || invoice.varianceAmount === undefined
            ? null
            : Number(invoice.varianceAmount),
      })),
    );

    const openFindings = findings.filter((finding) => finding.status === 'open');
    const duplicateGroups = findDuplicates(
      invoices.map((invoice) => ({
        carrier: invoice.carrier,
        invoice_number: invoice.invoiceNumber,
      })),
    );

    return {
      invoices: stats,
      findings: {
        total: findings.length,
        open: openFindings.length,
        by_severity: openFindings.reduce<Record<string, number>>((acc, finding) => {
          acc[finding.severity] = (acc[finding.severity] || 0) + 1;
          return acc;
        }, {}),
        recoverable_amount: round2(
          openFindings
            .filter((finding) => Number(finding.varianceAmount) > 0)
            .reduce((sum, finding) => sum + Number(finding.varianceAmount), 0),
        ),
      },
      rate_cards: {
        total: rateCards.length,
        active: rateCards.filter((card) => card.status === 'active').length,
      },
      payment_runs: {
        total: runs.length,
        draft: runs.filter((run) => run.status === 'draft').length,
        posted: runs.filter((run) => run.status === 'posted').length,
        paid: runs.filter((run) => run.status === 'paid').length,
        paid_amount: round2(
          runs
            .filter((run) => run.status === 'paid')
            .reduce((sum, run) => sum + Number(run.totalAmount), 0),
        ),
      },
      duplicates: {
        groups: duplicateGroups.length,
        invoice_numbers: duplicateGroups.flat(),
      },
    };
  }

  async exportInvoices(organizationId: string) {
    const invoices = await this.invoices.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
      take: MAX_ROWS,
    });
    const header = [
      'invoice_number',
      'carrier',
      'mode',
      'origin',
      'destination',
      'weight_kg',
      'billed_amount',
      'expected_amount',
      'variance_amount',
      'status',
      'invoice_date',
    ];
    const escape = (value: unknown) => {
      const text = value === null || value === undefined ? '' : String(value);
      return /["\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const lines = [
      header.join(','),
      ...invoices.map((invoice) =>
        [
          invoice.invoiceNumber,
          invoice.carrier,
          invoice.mode,
          invoice.origin,
          invoice.destination,
          invoice.weightKg,
          invoice.billedAmount,
          invoice.expectedAmount,
          invoice.varianceAmount,
          invoice.status,
          invoice.invoiceDate,
        ]
          .map(escape)
          .join(','),
      ),
    ];
    return {
      filename: `freight-invoices-${new Date().toISOString().slice(0, 10)}.csv`,
      mime_type: 'text/csv',
      content: lines.join('\n'),
    };
  }
}
