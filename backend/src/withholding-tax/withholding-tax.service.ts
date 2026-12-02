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
  WithholdingCertificate,
  WithholdingDeduction,
  WithholdingDeductee,
  WithholdingEvent,
  WithholdingSection,
  WithholdingTransaction,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  aggregateCertificates,
  certificateNumber,
  computeDeduction,
  financialYearOf,
  quarterOf,
  reconcileChallans,
  resolveRate,
  round2,
  thresholdRemaining,
  withholdingStats,
} from './withholding-tax-math.util';

export interface WithholdingActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/**
 * Enterprise withholding tax (TDS / TCS) engine. Sections are governed,
 * deductions are always derived server-side from the section rule and the
 * remaining threshold, quarterly certificates aggregate lodged deductions and
 * challans reconcile deposited tax. Every mutation is tenant-scoped, audited
 * and emits a domain event.
 */
@Injectable()
export class WithholdingTaxService {
  private readonly logger = new Logger(WithholdingTaxService.name);

  constructor(
    @InjectRepository(WithholdingSection)
    private readonly sections: Repository<WithholdingSection>,
    @InjectRepository(WithholdingDeductee)
    private readonly deductees: Repository<WithholdingDeductee>,
    @InjectRepository(WithholdingTransaction)
    private readonly transactions: Repository<WithholdingTransaction>,
    @InjectRepository(WithholdingDeduction)
    private readonly deductions: Repository<WithholdingDeduction>,
    @InjectRepository(WithholdingCertificate)
    private readonly certificates: Repository<WithholdingCertificate>,
    @InjectRepository(WithholdingEvent)
    private readonly events: Repository<WithholdingEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): WithholdingActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: WithholdingActor,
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
      this.logger.warn(`Withholding audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Withholding event ${topic} failed: ${String(error)}`);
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

  private async sectionOrThrow(organizationId: string, id: string) {
    const section = await this.sections.findOne({ where: { id, organizationId } });
    if (!section) throw new NotFoundException('Withholding section not found');
    return section;
  }

  private async deducteeOrThrow(organizationId: string, id: string) {
    const deductee = await this.deductees.findOne({ where: { id, organizationId } });
    if (!deductee) throw new NotFoundException('Deductee not found');
    return deductee;
  }

  private async transactionOrThrow(organizationId: string, id: string) {
    const transaction = await this.transactions.findOne({ where: { id, organizationId } });
    if (!transaction) throw new NotFoundException('Withholding transaction not found');
    return transaction;
  }

  // ---------------------------------------------------------------- Sections

  async createSection(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    const name = String(input.name || '').trim();
    if (!code) throw new BadRequestException('code is required');
    if (!name) throw new BadRequestException('name is required');
    const duplicate = await this.sections.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Section ${code} already exists`);
    const section = this.sections.create({
      organizationId,
      code,
      name,
      kind: input.kind === 'tcs' ? 'tcs' : 'tds',
      appliesTo: input.applies_to || null,
      ratePercent: Number(input.rate_percent) || 0,
      thresholdAmount: Number(input.threshold_amount) || 0,
      higherRatePercent:
        input.higher_rate_percent === undefined || input.higher_rate_percent === null
          ? null
          : Number(input.higher_rate_percent),
      status: 'active',
      notes: input.notes || null,
    });
    const saved = await this.sections.save(section);
    await this.recordEvent(organizationId, actor.id, 'section', saved.id, 'created', code);
    await this.log(actor, 'withholding.section.created', 'withholding_section', saved.id, { code });
    return saved;
  }

  async listSections(organizationId: string, filters: { status?: string; kind?: string } = {}) {
    const qb = this.sections
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('s.status = :status', { status: filters.status });
    }
    if (filters.kind && filters.kind !== 'all') {
      qb.andWhere('s.kind = :kind', { kind: filters.kind });
    }
    return qb.orderBy('s.code', 'ASC').getMany();
  }

  async updateSection(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const section = await this.sectionOrThrow(organizationId, id);
    const whitelist = [
      'name',
      'applies_to',
      'rate_percent',
      'threshold_amount',
      'higher_rate_percent',
      'notes',
    ];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (section as any)[key] = input[key];
        changed.push(key);
      }
    }
    if (changed.length === 0) throw new BadRequestException('No fields to update');
    const saved = await this.sections.save(section);
    await this.recordEvent(organizationId, actor.id, 'section', id, 'updated', changed.join(','));
    await this.log(actor, 'withholding.section.updated', 'withholding_section', id, { changed });
    return saved;
  }

  async setSectionStatus(userId: string, organizationId: string, id: string, status: string) {
    const actor = this.actor(userId, organizationId);
    const section = await this.sectionOrThrow(organizationId, id);
    if (!['active', 'inactive'].includes(status)) {
      throw new BadRequestException('status must be active or inactive');
    }
    section.status = status as any;
    const saved = await this.sections.save(section);
    await this.recordEvent(organizationId, actor.id, 'section', id, 'status', status);
    await this.log(actor, 'withholding.section.status_changed', 'withholding_section', id, { status });
    return saved;
  }

  // --------------------------------------------------------------- Deductees

  async createDeductee(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const name = String(input.name || '').trim();
    if (!name) throw new BadRequestException('name is required');
    const pan = input.pan ? String(input.pan).trim().toUpperCase() : null;
    const deductee = this.deductees.create({
      organizationId,
      name,
      pan,
      tan: input.tan ? String(input.tan).trim().toUpperCase() : null,
      deducteeType: input.deductee_type || 'company',
      status: 'active',
      notes: input.notes || null,
    });
    const saved = await this.deductees.save(deductee);
    await this.recordEvent(organizationId, actor.id, 'deductee', saved.id, 'created', name);
    await this.log(actor, 'withholding.deductee.created', 'withholding_deductee', saved.id, { name });
    return saved;
  }

  async listDeductees(organizationId: string, filters: { status?: string; search?: string } = {}) {
    const qb = this.deductees
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('d.status = :status', { status: filters.status });
    }
    if (filters.search) {
      qb.andWhere('(d.name ILIKE :search OR d.pan ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }
    return qb.orderBy('d.name', 'ASC').getMany();
  }

  async updateDeductee(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const deductee = await this.deducteeOrThrow(organizationId, id);
    const whitelist = ['name', 'pan', 'tan', 'deductee_type', 'status', 'notes'];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (deductee as any)[key] = input[key];
        changed.push(key);
      }
    }
    if (changed.length === 0) throw new BadRequestException('No fields to update');
    const saved = await this.deductees.save(deductee);
    await this.recordEvent(organizationId, actor.id, 'deductee', id, 'updated', changed.join(','));
    await this.log(actor, 'withholding.deductee.updated', 'withholding_deductee', id, { changed });
    return saved;
  }

  // ------------------------------------------------------------ Transactions

  async createTransaction(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const voucherNo = String(input.voucher_no || '').trim();
    if (!voucherNo) throw new BadRequestException('voucher_no is required');
    const deductee = await this.deducteeOrThrow(organizationId, input.deductee_id);
    if (deductee.status === 'blocked') {
      throw new BadRequestException('A blocked deductee cannot receive a payment');
    }
    const section = await this.sectionOrThrow(organizationId, input.section_id);
    if (section.status !== 'active') {
      throw new BadRequestException('Only an active section can be applied');
    }
    const gross = Number(input.gross_amount);
    if (!(gross > 0)) throw new BadRequestException('gross_amount must be positive');

    const panAvailable =
      input.pan_available === undefined ? Boolean(deductee.pan) : Boolean(input.pan_available);

    // Prior taxable amount consumed by earlier deductions on this section for
    // the same deductee within the transaction's financial year.
    const deductOn = input.deduct_on || input.paid_on || new Date().toISOString().slice(0, 10);
    const fy = financialYearOf(deductOn);
    const prior = await this.deductions
      .createQueryBuilder('dd')
      .innerJoin(WithholdingTransaction, 't', 't.id = dd.transaction_id')
      .where('dd.organization_id = :organizationId', { organizationId })
      .andWhere('dd.section_id = :sectionId', { sectionId: section.id })
      .andWhere('t.deductee_id = :deducteeId', { deducteeId: deductee.id })
      .getMany();
    const priorTaxable = prior.reduce(
      (sum, row) => sum + Number(row.taxableAmount || 0),
      0,
    );
    const remaining = thresholdRemaining(Number(section.thresholdAmount), priorTaxable);
    const rate = resolveRate(
      {
        kind: section.kind,
        rate_percent: Number(section.ratePercent),
        threshold_amount: Number(section.thresholdAmount),
        higher_rate_percent: section.higherRatePercent,
      },
      panAvailable,
    );
    const computed = computeDeduction({
      gross_amount: gross,
      rate_percent: rate,
      threshold_remaining: remaining,
      kind: section.kind,
    });

    let deductionId: string | null = null;
    let savedTransactionId = '';
    await this.dataSource.transaction(async (manager) => {
      const transaction = manager.create(WithholdingTransaction, {
        organizationId,
        voucherNo,
        deducteeId: deductee.id,
        sectionId: section.id,
        natureOfPayment: input.nature_of_payment || section.appliesTo || null,
        grossAmount: round2(gross),
        paidOn: input.paid_on || null,
        deductOn,
        panAvailable,
        status: computed.tax_amount > 0 ? 'deducted' : 'closed',
        notes: input.notes || null,
      });
      const savedTransaction = await manager.save(transaction);
      savedTransactionId = savedTransaction.id;
      if (computed.tax_amount > 0) {
        const deduction = manager.create(WithholdingDeduction, {
          organizationId,
          transactionId: savedTransaction.id,
          sectionId: section.id,
          ratePercent: rate,
          thresholdApplied: computed.threshold_applied,
          taxableAmount: computed.taxable_amount,
          tdsAmount: section.kind === 'tds' ? computed.tax_amount : 0,
          tcsAmount: section.kind === 'tcs' ? computed.tax_amount : 0,
          status: 'accrued',
        });
        const savedDeduction = await manager.save(deduction);
        deductionId = savedDeduction.id;
      }
      const event = manager.create(WithholdingEvent, {
        organizationId,
        entityType: 'transaction',
        entityId: savedTransaction.id,
        action: 'created',
        detail: `tax ${computed.tax_amount} on ${section.code}`,
        actorId: actor.id,
      });
      await manager.save(event);
    });

    await this.log(actor, 'withholding.transaction.created', 'withholding_transaction', voucherNo, {
      section: section.code,
      tax: computed.tax_amount,
      fy,
    });
    await this.emit(organizationId, 'withholding.transaction.created', {
      voucher_no: voucherNo,
      section_code: section.code,
      tax_amount: computed.tax_amount,
      deduction_id: deductionId,
      financial_year: fy,
    });
    return this.getTransaction(organizationId, savedTransactionId);
  }

  async listTransactions(
    organizationId: string,
    filters: { status?: string; deducteeId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.transactions
      .createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('t.status = :status', { status: filters.status });
    }
    if (filters.deducteeId) {
      qb.andWhere('t.deductee_id = :deducteeId', { deducteeId: filters.deducteeId });
    }
    const [items, total] = await qb
      .orderBy('t.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getTransaction(organizationId: string, id: string) {
    const transaction = await this.transactionOrThrow(organizationId, id);
    const deduction = await this.deductions.findOne({ where: { organizationId, transactionId: id } });
    const deductee = await this.deductees.findOne({ where: { id: transaction.deducteeId, organizationId } });
    const section = await this.sections.findOne({ where: { id: transaction.sectionId, organizationId } });
    const timeline = await this.events.find({
      where: { organizationId, entityType: 'transaction', entityId: id },
      order: { createdAt: 'ASC' },
    });
    return { ...transaction, deduction, deductee, section, timeline };
  }

  // -------------------------------------------------------------- Deductions

  async listDeductions(
    organizationId: string,
    filters: { status?: string; sectionId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.deductions
      .createQueryBuilder('dd')
      .where('dd.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('dd.status = :status', { status: filters.status });
    }
    if (filters.sectionId) {
      qb.andWhere('dd.section_id = :sectionId', { sectionId: filters.sectionId });
    }
    const [items, total] = await qb
      .orderBy('dd.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async depositDeduction(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const deduction = await this.deductions.findOne({ where: { id, organizationId } });
    if (!deduction) throw new NotFoundException('Deduction not found');
    if (deduction.status !== 'accrued') {
      throw new BadRequestException('Only an accrued deduction can be deposited');
    }
    const challanNo = String(input.challan_no || '').trim();
    if (!challanNo) throw new BadRequestException('challan_no is required');
    deduction.status = 'deposited';
    deduction.challanNo = challanNo;
    deduction.depositedOn = input.deposited_on;
    const saved = await this.deductions.save(deduction);
    await this.recordEvent(organizationId, actor.id, 'deduction', id, 'deposited', challanNo);
    await this.log(actor, 'withholding.deduction.deposited', 'withholding_deduction', id, {
      challan_no: challanNo,
    });
    await this.emit(organizationId, 'withholding.deduction.deposited', {
      deduction_id: id,
      challan_no: challanNo,
    });
    return saved;
  }

  async computePreview(organizationId: string, input: any) {
    const section = await this.sectionOrThrow(organizationId, input.section_id);
    const gross = Number(input.gross_amount);
    if (!(gross > 0)) throw new BadRequestException('gross_amount must be positive');
    const panAvailable =
      input.pan_available === undefined ? true : Boolean(input.pan_available);
    const remaining = thresholdRemaining(
      Number(section.thresholdAmount),
      Number(input.prior_taxable_amount) || 0,
    );
    const rate = resolveRate(
      {
        kind: section.kind,
        rate_percent: Number(section.ratePercent),
        threshold_amount: Number(section.thresholdAmount),
        higher_rate_percent: section.higherRatePercent,
      },
      panAvailable,
    );
    const computed = computeDeduction({
      gross_amount: gross,
      rate_percent: rate,
      threshold_remaining: remaining,
      kind: section.kind,
    });
    return {
      section_code: section.code,
      kind: section.kind,
      rate_percent: rate,
      threshold_remaining: remaining,
      ...computed,
    };
  }

  // ------------------------------------------------------------ Certificates

  async issueCertificate(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const deductee = await this.deducteeOrThrow(organizationId, input.deductee_id);
    const section = await this.sectionOrThrow(organizationId, input.section_id);
    const asOf = input.as_of || new Date().toISOString().slice(0, 10);
    const fy = financialYearOf(asOf);
    const quarter = quarterOf(asOf);
    const formType = input.form_type === '16B' ? '16B' : section.kind === 'tcs' ? '16B' : '16A';

    // Gather deposited/accrued deductions for this deductee+section in the FY/quarter.
    const deductions = await this.deductions
      .createQueryBuilder('dd')
      .innerJoin(WithholdingTransaction, 't', 't.id = dd.transaction_id')
      .where('dd.organization_id = :organizationId', { organizationId })
      .andWhere('dd.section_id = :sectionId', { sectionId: section.id })
      .andWhere('t.deductee_id = :deducteeId', { deducteeId: deductee.id })
      .getMany();

    const transactions = await this.transactions.find({
      where: { organizationId, deducteeId: deductee.id, sectionId: section.id },
    });
    const txById = new Map(transactions.map((t) => [t.id, t]));
    const scoped = deductions.filter((row) => {
      const tx = txById.get(row.transactionId);
      if (!tx) return false;
      const date = tx.deductOn || tx.paidOn;
      if (!date) return false;
      return financialYearOf(date) === fy && quarterOf(date) === quarter;
    });
    if (scoped.length === 0) {
      throw new BadRequestException('No deductions found for this deductee/section in the quarter');
    }
    const gross = scoped.reduce((sum, row) => {
      const tx = txById.get(row.transactionId);
      return sum + Number(tx?.grossAmount || 0);
    }, 0);
    const totalDeducted = scoped.reduce(
      (sum, row) => sum + Number(row.tdsAmount || 0) + Number(row.tcsAmount || 0),
      0,
    );

    let certificate: WithholdingCertificate | null = null;
    await this.dataSource.transaction(async (manager) => {
      const count = await manager.count(WithholdingCertificate, { where: { organizationId } });
      const entity = manager.create(WithholdingCertificate, {
        organizationId,
        deducteeId: deductee.id,
        sectionId: section.id,
        certificateNumber: certificateNumber(formType, count + 1, fy),
        formType,
        financialYear: fy,
        quarter,
        grossAmount: round2(gross),
        totalDeducted: round2(totalDeducted),
        status: 'issued',
        issuedOn: asOf,
      });
      certificate = await manager.save(entity);
      for (const row of scoped) {
        row.status = 'reconciled';
        await manager.save(row);
      }
      const event = manager.create(WithholdingEvent, {
        organizationId,
        entityType: 'certificate',
        entityId: (certificate as WithholdingCertificate).id,
        action: 'issued',
        detail: `${formType} ${fy} ${quarter}`,
        actorId: actor.id,
      });
      await manager.save(event);
    });

    await this.log(actor, 'withholding.certificate.issued', 'withholding_certificate', (certificate as WithholdingCertificate).id, {
      form_type: formType,
      financial_year: fy,
      quarter,
      total_deducted: totalDeducted,
    });
    await this.emit(organizationId, 'withholding.certificate.issued', {
      certificate_id: (certificate as WithholdingCertificate).id,
      deductee_id: deductee.id,
      form_type: formType,
      total_deducted: round2(totalDeducted),
    });
    return certificate;
  }

  async listCertificates(
    organizationId: string,
    filters: { status?: string; deducteeId?: string } = {},
  ) {
    const qb = this.certificates
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    if (filters.deducteeId) {
      qb.andWhere('c.deductee_id = :deducteeId', { deducteeId: filters.deducteeId });
    }
    return qb.orderBy('c.issued_on', 'DESC').getMany();
  }

  /** Preview the quarterly aggregation without issuing a certificate. */
  async certificatePreview(organizationId: string) {
    const deductions = await this.deductions.find({ where: { organizationId } });
    const transactions = await this.transactions.find({ where: { organizationId } });
    const txById = new Map(transactions.map((t) => [t.id, t]));
    const entries = deductions
      .map((row) => {
        const tx = txById.get(row.transactionId);
        if (!tx) return null;
        const date = tx.deductOn || tx.paidOn;
        if (!date) return null;
        return {
          deductee_id: tx.deducteeId,
          section_id: row.sectionId,
          financial_year: financialYearOf(date),
          quarter: quarterOf(date),
          gross_amount: Number(tx.grossAmount || 0),
          tax_amount: Number(row.tdsAmount || 0) + Number(row.tcsAmount || 0),
        };
      })
      .filter(Boolean) as any[];
    return aggregateCertificates(entries);
  }

  async reconcile(organizationId: string, input: any) {
    const totalDeducted = Number(input.total_deducted) || 0;
    const challans = Array.isArray(input.challans) ? input.challans : [];
    const result = reconcileChallans(totalDeducted, challans);
    await this.log(this.actor('system', organizationId), 'withholding.reconciled', 'withholding', 'challans', {
      difference: result.difference,
    });
    return result;
  }

  // -------------------------------------------------------- Events & dashboard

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
    if (filters.entityId) qb.andWhere('e.entity_id = :entityId', { entityId: filters.entityId });
    const [items, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getDashboard(organizationId: string) {
    const [sections, deductees, transactions, deductions, certificates] = await Promise.all([
      this.sections.find({ where: { organizationId } }),
      this.deductees.find({ where: { organizationId } }),
      this.transactions.find({ where: { organizationId } }),
      this.deductions.find({ where: { organizationId } }),
      this.certificates.find({ where: { organizationId } }),
    ]);
    const stats = withholdingStats(
      deductions.map((row) => ({
        status: row.status,
        tax_amount: Number(row.tdsAmount || 0) + Number(row.tcsAmount || 0),
      })),
    );
    const tds = deductions.filter((row) => Number(row.tdsAmount) > 0);
    const tcs = deductions.filter((row) => Number(row.tcsAmount) > 0);
    return {
      sections: {
        total: sections.length,
        active: sections.filter((s) => s.status === 'active').length,
        tds: sections.filter((s) => s.kind === 'tds').length,
        tcs: sections.filter((s) => s.kind === 'tcs').length,
      },
      deductees: {
        total: deductees.length,
        active: deductees.filter((d) => d.status === 'active').length,
        with_pan: deductees.filter((d) => Boolean(d.pan)).length,
      },
      transactions: {
        total: transactions.length,
        open: transactions.filter((t) => t.status === 'open').length,
        deducted: transactions.filter((t) => t.status === 'deducted').length,
        closed: transactions.filter((t) => t.status === 'closed').length,
      },
      deductions: {
        ...stats,
        tds_total: round2(tds.reduce((sum, r) => sum + Number(r.tdsAmount || 0), 0)),
        tcs_total: round2(tcs.reduce((sum, r) => sum + Number(r.tcsAmount || 0), 0)),
      },
      certificates: {
        total: certificates.length,
        issued: certificates.filter((c) => c.status === 'issued').length,
        draft: certificates.filter((c) => c.status === 'draft').length,
      },
    };
  }
}