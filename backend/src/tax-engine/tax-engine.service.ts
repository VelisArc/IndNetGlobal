import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import {
  TaxDocument,
  TaxDocumentLine,
  TaxEvent,
  TaxExemption,
  TaxRate,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  computeLine,
  isReverseCharge,
  resolveRate,
  resolveSupplyType,
  round2,
  summarize,
} from './tax-engine-math.util';

export interface TaxActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Multi-jurisdiction tax determination, rate governance and exemptions. */
@Injectable()
export class TaxEngineService {
  private readonly logger = new Logger(TaxEngineService.name);

  constructor(
    @InjectRepository(TaxRate)
    private readonly rates: Repository<TaxRate>,
    @InjectRepository(TaxDocument)
    private readonly documents: Repository<TaxDocument>,
    @InjectRepository(TaxDocumentLine)
    private readonly lines: Repository<TaxDocumentLine>,
    @InjectRepository(TaxExemption)
    private readonly exemptions: Repository<TaxExemption>,
    @InjectRepository(TaxEvent)
    private readonly events: Repository<TaxEvent>,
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
      this.logger.warn(`tax audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`tax event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    documentId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        documentId,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  // ---- Rate governance -------------------------------------------------

  async createRate(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    if (input.effective_to && String(input.effective_to) < String(input.effective_from)) {
      throw new BadRequestException('effective_to must be on or after effective_from');
    }
    const rate = this.rates.create({
      organizationId,
      code,
      name: String(input.name || '').trim(),
      jurisdiction: String(input.jurisdiction || '').trim().toUpperCase(),
      category: input.category || 'gst',
      ratePct: round2(Number(input.rate_pct) || 0),
      effectiveFrom: input.effective_from,
      effectiveTo: input.effective_to || null,
      active: true,
      notes: input.notes || null,
    });
    if (!rate.name || !rate.jurisdiction) {
      throw new BadRequestException('name and jurisdiction are required');
    }
    const saved = await this.rates.save(rate);
    await this.log(actor, 'tax.rate.created', 'tax_rate', saved.id, { code });
    return saved;
  }

  async listRates(organizationId: string, filters: { jurisdiction?: string } = {}) {
    const qb = this.rates
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });
    if (filters.jurisdiction) {
      qb.andWhere('r.jurisdiction = :jurisdiction', {
        jurisdiction: filters.jurisdiction.toUpperCase(),
      });
    }
    return qb.orderBy('r.jurisdiction', 'ASC').addOrderBy('r.effective_from', 'DESC').take(MAX_ROWS).getMany();
  }

  async retireRate(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const rate = await this.rates.findOne({ where: { id, organizationId } });
    if (!rate) throw new NotFoundException('Tax rate not found');
    if (!rate.active) throw new BadRequestException('Tax rate is already retired');
    rate.active = false;
    rate.effectiveTo = new Date().toISOString().slice(0, 10);
    const saved = await this.rates.save(rate);
    await this.log(actor, 'tax.rate.retired', 'tax_rate', id, { code: rate.code });
    return saved;
  }

  // ---- Exemption governance -------------------------------------------

  async createExemption(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    if (input.valid_to && String(input.valid_to) < String(input.valid_from)) {
      throw new BadRequestException('valid_to must be on or after valid_from');
    }
    const exemption = this.exemptions.create({
      organizationId,
      code,
      customerRef: String(input.customer_ref || '').trim(),
      jurisdiction: String(input.jurisdiction || 'all').trim().toUpperCase(),
      exemptionPct:
        input.exemption_pct === undefined ? 100 : round2(Number(input.exemption_pct)),
      reason: String(input.reason || '').trim(),
      validFrom: input.valid_from,
      validTo: input.valid_to || null,
      active: true,
    });
    if (!exemption.customerRef || !exemption.reason) {
      throw new BadRequestException('customer_ref and reason are required');
    }
    const saved = await this.exemptions.save(exemption);
    await this.log(actor, 'tax.exemption.created', 'tax_exemption', saved.id, { code });
    return saved;
  }

  async listExemptions(organizationId: string, customerRef?: string) {
    const qb = this.exemptions
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (customerRef) qb.andWhere('e.customer_ref = :customerRef', { customerRef });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  private async resolveExemption(
    organizationId: string,
    customerRef: string,
    jurisdiction: string,
    date: string,
  ): Promise<number> {
    if (!customerRef) return 0;
    const day = String(date).slice(0, 10);
    const rows = await this.exemptions
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere('e.customer_ref = :customerRef', { customerRef })
      .andWhere('e.active = true')
      .getMany();
    const match = rows.find((row) => {
      const from = String(row.validFrom).slice(0, 10);
      const to = row.validTo ? String(row.validTo).slice(0, 10) : null;
      const jurisdictionOk =
        !row.jurisdiction ||
        row.jurisdiction === 'ALL' ||
        row.jurisdiction === jurisdiction.toUpperCase();
      const dateOk = from <= day && (!to || to >= day);
      return jurisdictionOk && dateOk;
    });
    return match ? Math.max(0, Math.min(100, Number(match.exemptionPct))) : 0;
  }

  // ---- Determination ---------------------------------------------------

  async createDocument(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const reference = String(input.reference || '').trim();
    if (!reference) throw new BadRequestException('reference is required');
    const duplicate = await this.documents.findOne({ where: { organizationId, reference } });
    if (duplicate) throw new ConflictException(`Reference ${reference} already exists`);
    const category = input.category || 'gst';
    const supplierRegion = String(input.supplier_region || '').trim().toUpperCase();
    const recipientRegion = String(input.recipient_region || '').trim().toUpperCase();
    if (!supplierRegion || !recipientRegion) {
      throw new BadRequestException('supplier_region and recipient_region are required');
    }
    if (!Array.isArray(input.lines) || input.lines.length === 0) {
      throw new BadRequestException('At least one line is required');
    }
    if (input.lines.length > 200) {
      throw new BadRequestException('A document cannot exceed 200 lines');
    }
    const documentDate = input.document_date;
    const supplyType = resolveSupplyType(supplierRegion, recipientRegion);

    const allRates = await this.rates.find({ where: { organizationId, active: true } });
    const computed = [];
    let lineNo = 0;
    for (const raw of input.lines) {
      lineNo += 1;
      const taxable = Number(raw.taxable_amount);
      if (!Number.isFinite(taxable) || taxable < 0) {
        throw new BadRequestException(`Line ${lineNo} taxable_amount must be >= 0`);
      }
      let ratePct: number;
      if (raw.tax_rate_code) {
        const code = String(raw.tax_rate_code).trim().toUpperCase();
        const matches = allRates.filter(
          (rate) => rate.code === code && rate.jurisdiction === supplierRegion,
        );
        if (matches.length === 0) {
          throw new BadRequestException(`Unknown tax_rate_code ${code} for ${supplierRegion}`);
        }
        ratePct = resolveRate(
          matches.map((rate) => ({
            rate_pct: Number(rate.ratePct),
            effective_from: rate.effectiveFrom,
            effective_to: rate.effectiveTo,
          })),
          documentDate,
        );
      } else {
        ratePct = Number(raw.rate_pct) || 0;
      }
      const exempt = raw.exempt === true;
      const exemptionPct = exempt
        ? 100
        : raw.exemption_pct !== undefined
          ? Number(raw.exemption_pct)
          : await this.resolveExemption(
              organizationId,
              String(input.customer_ref || ''),
              supplierRegion,
              documentDate,
            );
      const result = computeLine({
        taxable_amount: taxable,
        rate_pct: ratePct,
        supply_type: supplyType,
        exempt,
        exemption_pct: exemptionPct,
        charge_basis: raw.charge_basis === 'reverse' ? 'reverse' : 'forward',
      });
      computed.push({ lineNo, description: String(raw.description || `Line ${lineNo}`), result });
    }

    const summary = summarize(computed.map((row) => row.result));
    const chargeBasis = isReverseCharge(computed.map((row) => row.result))
      ? 'reverse'
      : 'forward';

    const document = await this.dataSource.transaction(async (manager) => {
      const doc = manager.create(TaxDocument, {
        organizationId,
        reference,
        category,
        supplierRegion,
        recipientRegion,
        supplyType,
        chargeBasis: chargeBasis as any,
        documentDate,
        currency: String(input.currency || 'INR').toUpperCase(),
        taxableAmount: summary.taxable,
        exemptAmount: summary.exempt,
        centralTax: summary.central,
        stateTax: summary.state,
        integratedTax: summary.integrated,
        totalTax: summary.tax,
        grandTotal: summary.total,
        status: 'draft',
        notes: input.notes || null,
      });
      const savedDoc = await manager.save(doc);
      const lineRows = computed.map((row) =>
        manager.create(TaxDocumentLine, {
          organizationId,
          documentId: savedDoc.id,
          lineNo: row.lineNo,
          description: row.description,
          taxableAmount: row.result.taxable_amount,
          ratePct: row.result.rate_pct,
          exemptAmount: row.result.exempt_amount,
          effectiveTaxable: row.result.effective_taxable,
          taxAmount: row.result.tax_amount,
          centralTax: row.result.split.central,
          stateTax: row.result.split.state,
          integratedTax: row.result.split.integrated,
          chargeBasis: row.result.charge_basis,
        }),
      );
      await manager.save(lineRows);
      await manager.save(
        this.events.create({
          organizationId,
          documentId: savedDoc.id,
          action: 'determined',
          detail: `${supplyType} · tax ${summary.tax} · total ${summary.total}`,
          actorId: actor.id,
        }),
      );
      return savedDoc;
    });

    await this.log(actor, 'tax.document.created', 'tax_document', document.id, {
      reference,
      total_tax: summary.tax,
    });
    await this.emit(organizationId, 'tax.document.determined', {
      document_id: document.id,
      reference,
      total_tax: summary.tax,
    });
    return this.getDocument(organizationId, document.id);
  }

  async listDocuments(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.documents
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('d.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('d.document_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getDocument(organizationId: string, id: string) {
    const document = await this.documents.findOne({ where: { id, organizationId } });
    if (!document) throw new NotFoundException('Tax document not found');
    const [lines, events] = await Promise.all([
      this.lines.find({ where: { organizationId, documentId: id }, order: { lineNo: 'ASC' } }),
      this.events.find({ where: { organizationId, documentId: id }, order: { createdAt: 'DESC' } }),
    ]);
    return { ...document, lines, events };
  }

  async finalizeDocument(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const document = await this.documents.findOne({ where: { id, organizationId } });
    if (!document) throw new NotFoundException('Tax document not found');
    if (document.status !== 'draft') {
      throw new BadRequestException('Only a draft document can be finalized');
    }
    document.status = 'finalized';
    document.finalizedAt = new Date();
    const saved = await this.documents.save(document);
    await this.event(organizationId, actor.id, id, 'finalized', document.reference);
    await this.log(actor, 'tax.document.finalized', 'tax_document', id, {
      reference: document.reference,
    });
    await this.emit(organizationId, 'tax.document.finalized', {
      document_id: id,
      reference: document.reference,
    });
    return this.getDocument(organizationId, id);
  }

  async voidDocument(userId: string, organizationId: string, id: string, reason?: string) {
    const actor = this.actor(userId, organizationId);
    const document = await this.documents.findOne({ where: { id, organizationId } });
    if (!document) throw new NotFoundException('Tax document not found');
    if (document.status === 'voided') {
      throw new BadRequestException('Document is already voided');
    }
    document.status = 'voided';
    document.notes = reason || document.notes;
    const saved = await this.documents.save(document);
    await this.event(organizationId, actor.id, id, 'voided', reason);
    await this.log(actor, 'tax.document.voided', 'tax_document', id, { reason });
    await this.emit(organizationId, 'tax.document.voided', { document_id: id, reason });
    return this.getDocument(organizationId, id);
  }

  async recomputeDocument(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const document = await this.documents.findOne({ where: { id, organizationId } });
    if (!document) throw new NotFoundException('Tax document not found');
    if (document.status !== 'draft') {
      throw new BadRequestException('Only a draft document can be recomputed');
    }
    const lines = await this.lines.find({
      where: { organizationId, documentId: id },
      order: { lineNo: 'ASC' },
    });
    const allRates = await this.rates.find({
      where: { organizationId, active: true },
    });
    const recomputed = [];
    for (const line of lines) {
      let ratePct = Number(line.ratePct);
      const matches = allRates.filter(
        (rate) =>
          rate.jurisdiction === document.supplierRegion && rate.category === document.category,
      );
      if (matches.length > 0) {
        ratePct = resolveRate(
          matches.map((rate) => ({
            rate_pct: Number(rate.ratePct),
            effective_from: rate.effectiveFrom,
            effective_to: rate.effectiveTo,
          })),
          document.documentDate,
        );
      }
      const result = computeLine({
        taxable_amount: Number(line.taxableAmount),
        rate_pct: ratePct,
        supply_type: document.supplyType as any,
        exempt: Number(line.exemptAmount) >= Number(line.taxableAmount),
        exemption_pct:
          Number(line.taxableAmount) > 0
            ? (Number(line.exemptAmount) / Number(line.taxableAmount)) * 100
            : 0,
        charge_basis: line.chargeBasis === 'reverse' ? 'reverse' : 'forward',
      });
      recomputed.push(result);
      line.ratePct = result.rate_pct;
      line.exemptAmount = result.exempt_amount;
      line.effectiveTaxable = result.effective_taxable;
      line.taxAmount = result.tax_amount;
      line.centralTax = result.split.central;
      line.stateTax = result.split.state;
      line.integratedTax = result.split.integrated;
      line.chargeBasis = result.charge_basis as any;
    }
    const summary = summarize(recomputed);
    await this.dataSource.transaction(async (manager) => {
      await manager.save(lines);
      document.taxableAmount = summary.taxable;
      document.exemptAmount = summary.exempt;
      document.centralTax = summary.central;
      document.stateTax = summary.state;
      document.integratedTax = summary.integrated;
      document.totalTax = summary.tax;
      document.grandTotal = summary.total;
      document.chargeBasis = (isReverseCharge(recomputed) ? 'reverse' : 'forward') as any;
      await manager.save(document);
      await manager.save(
        this.events.create({
          organizationId,
          documentId: id,
          action: 'recomputed',
          detail: `tax ${summary.tax} · total ${summary.total}`,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'tax.document.recomputed', 'tax_document', id, {
      total_tax: summary.tax,
    });
    return this.getDocument(organizationId, id);
  }

  async getDashboard(organizationId: string) {
    const documents = await this.documents.find({ where: { organizationId } });
    const rates = await this.rates.find({ where: { organizationId, active: true } });
    const live = documents.filter((doc) => doc.status !== 'voided');
    const totalTax = live.reduce((sum, doc) => sum + Number(doc.totalTax), 0);
    const reverse = live.filter((doc) => doc.chargeBasis === 'reverse').length;
    const byJurisdiction = new Map<string, number>();
    for (const rate of rates) {
      byJurisdiction.set(rate.jurisdiction, (byJurisdiction.get(rate.jurisdiction) || 0) + 1);
    }
    return {
      documents: {
        total: documents.length,
        draft: documents.filter((doc) => doc.status === 'draft').length,
        finalized: documents.filter((doc) => doc.status === 'finalized').length,
        voided: documents.filter((doc) => doc.status === 'voided').length,
      },
      active_rates: rates.length,
      reverse_charge_documents: reverse,
      total_tax_determinated: round2(totalTax),
      jurisdictions: Array.from(byJurisdiction.entries()).map(([jurisdiction, count]) => ({
        jurisdiction,
        rates: count,
      })),
    };
  }

  async listEvents(organizationId: string, documentId?: string) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (documentId) qb.andWhere('e.document_id = :documentId', { documentId });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async exportDocumentCsv(organizationId: string, id: string) {
    const document = await this.documents.findOne({ where: { id, organizationId } });
    if (!document) throw new NotFoundException('Tax document not found');
    const lines = await this.lines.find({
      where: { organizationId, documentId: id },
      order: { lineNo: 'ASC' },
    });
    const rows = [
      ['Line', 'Description', 'Taxable', 'Rate %', 'Exempt', 'Effective taxable', 'Central', 'State', 'Integrated', 'Tax', 'Charge basis'],
      ...lines.map((line) => [
        line.lineNo,
        `"${String(line.description).replace(/"/g, '""')}"`,
        Number(line.taxableAmount),
        Number(line.ratePct),
        Number(line.exemptAmount),
        Number(line.effectiveTaxable),
        Number(line.centralTax),
        Number(line.stateTax),
        Number(line.integratedTax),
        Number(line.taxAmount),
        line.chargeBasis,
      ]),
    ];
    return {
      filename: `tax-document-${document.reference}.csv`,
      mime_type: 'text/csv',
      content: rows.map((row) => row.join(',')).join('\n'),
    };
  }
}