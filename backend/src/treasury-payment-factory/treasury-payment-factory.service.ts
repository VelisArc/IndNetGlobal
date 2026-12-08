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
  BankProfile,
  Payment,
  PaymentEvent,
  PaymentFile,
  PaymentMandate,
  PaymentRun,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  buildRunTotals,
  computeExecutionDate,
  generateEndToEndId,
  generatePaymentNumber,
  generateRunNumber,
  padSeq,
  round2,
  sumAmounts,
  validateBic,
  validateIban,
  buildIso20022Pain001,
} from './payment-math.util';
import {
  CreateBankProfileDto,
  UpdateBankProfileDto,
  CreatePaymentDto,
  CreatePaymentMandateDto,
  UpdatePaymentMandateDto,
  CreatePaymentRunDto,
  ApproveRunDto,
  ReleaseRunDto,
  ExecuteRunDto,
  CancelRunDto,
  ConfirmPaymentDto,
  RejectPaymentDto,
  GenerateFileDto,
  TransmitFileDto,
  AcknowledgeFileDto,
  ListQueryDto,
} from './dto';

const MAX_ROWS = 500;

const RUN_STATUSES = [
  'draft',
  'submitted_for_approval',
  'approved',
  'released',
  'executing',
  'executed',
  'completed',
  'rejected',
  'failed',
  'cancelled',
] as const;

const PAYMENT_STATUSES = [
  'scheduled',
  'submitted_for_approval',
  'approved',
  'released',
  'executing',
  'executed',
  'confirmed',
  'rejected',
  'failed',
] as const;

const FILE_STATUSES = ['generated', 'transmitted', 'acknowledged', 'rejected', 'failed'] as const;

export interface TreasuryActor {
  id: string;
  organization_id: string;
}

@Injectable()
export class TreasuryPaymentFactoryService {
  private readonly logger = new Logger(TreasuryPaymentFactoryService.name);

  constructor(
    @InjectRepository(PaymentMandate)
    private readonly mandates: Repository<PaymentMandate>,
    @InjectRepository(BankProfile)
    private readonly banks: Repository<BankProfile>,
    @InjectRepository(PaymentRun)
    private readonly runs: Repository<PaymentRun>,
    @InjectRepository(Payment)
    private readonly payments: Repository<Payment>,
    @InjectRepository(PaymentFile)
    private readonly files: Repository<PaymentFile>,
    @InjectRepository(PaymentEvent)
    private readonly events: Repository<PaymentEvent>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): TreasuryActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: TreasuryActor,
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
      this.logger.warn(`Treasury audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Treasury event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    action: string,
    detail?: string,
    paymentId?: string,
    runId?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        paymentId: paymentId || null,
        runId: runId || null,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  private nextSequenceNumber(
    entities: Array<{ sequence?: number; runNumber?: string; paymentNumber?: string }>,
  ): number {
    const maxSeq = entities.reduce((max, e) => {
      if (typeof e.sequence === 'number' && Number.isFinite(e.sequence)) {
        return Math.max(max, e.sequence);
      }
      const ref = e.runNumber || e.paymentNumber || '';
      const match = ref.match(/(\d+)$/);
      const parsed = match ? parseInt(match[1], 10) : 0;
      return Math.max(max, parsed);
    }, entities.length);
    return maxSeq + 1;
  }

  /* ========================= Mandates ========================= */

  async listMandates(
    organizationId: string,
    filters: ListQueryDto = {},
  ) {
    const page = Math.max(1, parseInt(filters.page || '1', 10) || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, parseInt(filters.limit || '20', 10) || 20));
    const qb = this.mandates.createQueryBuilder('m').where('m.organizationId = :organizationId', { organizationId });
    if (filters.isActive !== undefined) qb.andWhere('m.isActive = :isActive', { isActive: filters.isActive === 'true' });
    const [items, total] = await qb.orderBy('m.mandateCode', 'ASC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async createMandate(userId: string, organizationId: string, input: CreatePaymentMandateDto) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.mandate_code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('mandate_code is required');
    const duplicate = await this.mandates.findOne({ where: { organizationId, mandateCode: code } });
    if (duplicate) throw new ConflictException(`Mandate code ${code} already exists`);
    if (input.beneficiary_iban && !validateIban(input.beneficiary_iban)) {
      throw new BadRequestException('beneficiary_iban is invalid');
    }
    if (input.beneficiary_bic_swift && !validateBic(input.beneficiary_bic_swift)) {
      throw new BadRequestException('beneficiary_bic_swift is invalid');
    }
    const mandate = this.mandates.create({
      organizationId,
      mandateCode: code,
      beneficiaryName: String(input.beneficiary_name).trim(),
      beneficiaryAccount: input.beneficiary_account || null,
      beneficiaryBank: input.beneficiary_bank || null,
      beneficiaryBicSwift: input.beneficiary_bic_swift || null,
      beneficiaryIban: input.beneficiary_iban || null,
      currency: String(input.currency || 'INR').toUpperCase(),
      amount: input.amount ? round2(input.amount) : null,
      paymentFrequency: (input.payment_frequency || 'on_demand') as any,
      purpose: input.purpose || null,
      referenceTemplate: input.reference_template || null,
      isActive: input.is_active ?? true,
      notes: input.notes || null,
    });
    if (!mandate.beneficiaryName) throw new BadRequestException('beneficiary_name is required');
    const saved = await this.mandates.save(mandate);
    await this.event(organizationId, actor.id, 'mandate_created', `code ${code}`, saved.id);
    await this.log(actor, 'mandate.created', 'payment_mandate', saved.id, { mandateCode: code });
    await this.emit(organizationId, 'payment_mandate.created', { mandate_id: saved.id, mandateCode: code });
    return saved;
  }

  async getMandate(organizationId: string, id: string) {
    const mandate = await this.mandates.findOne({ where: { id, organizationId } });
    if (!mandate) throw new NotFoundException('Payment mandate not found');
    return mandate;
  }

  async updateMandate(userId: string, organizationId: string, id: string, input: UpdatePaymentMandateDto) {
    const actor = this.actor(userId, organizationId);
    const mandate = await this.getMandate(organizationId, id);
    if (input.beneficiary_iban && !validateIban(input.beneficiary_iban)) {
      throw new BadRequestException('beneficiary_iban is invalid');
    }
    if (input.beneficiary_bic_swift && !validateBic(input.beneficiary_bic_swift)) {
      throw new BadRequestException('beneficiary_bic_swift is invalid');
    }
    if (input.amount !== undefined) mandate.amount = round2(input.amount);
    if (input.beneficiary_name !== undefined) mandate.beneficiaryName = String(input.beneficiary_name).trim();
    if (input.beneficiary_account !== undefined) mandate.beneficiaryAccount = input.beneficiary_account || null;
    if (input.beneficiary_bank !== undefined) mandate.beneficiaryBank = input.beneficiary_bank || null;
    if (input.beneficiary_bic_swift !== undefined) mandate.beneficiaryBicSwift = input.beneficiary_bic_swift || null;
    if (input.beneficiary_iban !== undefined) mandate.beneficiaryIban = input.beneficiary_iban || null;
    if (input.currency !== undefined) mandate.currency = String(input.currency).toUpperCase();
    if (input.payment_frequency !== undefined) mandate.paymentFrequency = input.payment_frequency as any;
    if (input.purpose !== undefined) mandate.purpose = input.purpose || null;
    if (input.reference_template !== undefined) mandate.referenceTemplate = input.reference_template || null;
    if (input.is_active !== undefined) mandate.isActive = input.is_active;
    if (input.notes !== undefined) mandate.notes = input.notes || null;
    const saved = await this.mandates.save(mandate);
    await this.event(organizationId, actor.id, 'mandate_updated', `code ${mandate.mandateCode}`, saved.id);
    await this.log(actor, 'mandate.updated', 'payment_mandate', id, { mandateCode: mandate.mandateCode });
    await this.emit(organizationId, 'payment_mandate.updated', { mandate_id: saved.id });
    return saved;
  }

  async deleteMandate(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const mandate = await this.getMandate(organizationId, id);
    const linked = await this.payments.count({ where: { organizationId, mandateId: id } });
    if (linked > 0) {
      throw new BadRequestException('Cannot delete a mandate referenced by existing payments');
    }
    await this.mandates.remove(mandate);
    await this.event(organizationId, actor.id, 'mandate_deleted', `code ${mandate.mandateCode}`, mandate.id);
    await this.log(actor, 'mandate.deleted', 'payment_mandate', id, { mandateCode: mandate.mandateCode });
    await this.emit(organizationId, 'payment_mandate.deleted', { mandate_id: mandate.id });
    return { id };
  }

  /* ========================= Bank Profiles ========================= */

  async listBankProfiles(organizationId: string, filters: ListQueryDto = {}) {
    const page = Math.max(1, parseInt(filters.page || '1', 10) || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, parseInt(filters.limit || '20', 10) || 20));
    const qb = this.banks.createQueryBuilder('b').where('b.organizationId = :organizationId', { organizationId });
    if (filters.isActive !== undefined) qb.andWhere('b.isActive = :isActive', { isActive: filters.isActive === 'true' });
    const [items, total] = await qb.orderBy('b.bankCode', 'ASC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async createBankProfile(userId: string, organizationId: string, input: CreateBankProfileDto) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.bank_code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('bank_code is required');
    const duplicate = await this.banks.findOne({ where: { organizationId, bankCode: code } });
    if (duplicate) throw new ConflictException(`Bank profile ${code} already exists`);
    if (input.bic_swift && !validateBic(input.bic_swift)) {
      throw new BadRequestException('bic_swift is invalid');
    }
    if (input.our_iban && !validateIban(input.our_iban)) {
      throw new BadRequestException('our_iban is invalid');
    }
    const bank = this.banks.create({
      organizationId,
      bankCode: code,
      bankName: String(input.bank_name).trim(),
      bicSwift: input.bic_swift || null,
      ourIban: input.our_iban || null,
      protocol: (input.protocol || 'MANUAL') as any,
      endpointUrl: input.endpoint_url || null,
      credentialsRef: input.credentials_ref || null,
      isActive: input.is_active ?? true,
      notes: input.notes || null,
    });
    if (!bank.bankName) throw new BadRequestException('bank_name is required');
    const saved = await this.banks.save(bank);
    await this.event(organizationId, actor.id, 'bank_profile_created', `bank ${code}`, saved.id);
    await this.log(actor, 'bank_profile.created', 'bank_profile', saved.id, { bankCode: code });
    await this.emit(organizationId, 'bank_profile.created', { bank_profile_id: saved.id, bankCode: code });
    return saved;
  }

  async getBankProfile(organizationId: string, id: string) {
    const bank = await this.banks.findOne({ where: { id, organizationId } });
    if (!bank) throw new NotFoundException('Bank profile not found');
    return bank;
  }

  async updateBankProfile(userId: string, organizationId: string, id: string, input: UpdateBankProfileDto) {
    const actor = this.actor(userId, organizationId);
    const bank = await this.getBankProfile(organizationId, id);
    if (input.bic_swift !== undefined && input.bic_swift && !validateBic(input.bic_swift)) {
      throw new BadRequestException('bic_swift is invalid');
    }
    if (input.our_iban !== undefined && input.our_iban && !validateIban(input.our_iban)) {
      throw new BadRequestException('our_iban is invalid');
    }
    if (input.bank_name !== undefined) bank.bankName = String(input.bank_name).trim();
    if (input.bic_swift !== undefined) bank.bicSwift = input.bic_swift || null;
    if (input.our_iban !== undefined) bank.ourIban = input.our_iban || null;
    if (input.protocol !== undefined) bank.protocol = input.protocol as any;
    if (input.endpoint_url !== undefined) bank.endpointUrl = input.endpoint_url || null;
    if (input.credentials_ref !== undefined) bank.credentialsRef = input.credentials_ref || null;
    if (input.is_active !== undefined) bank.isActive = input.is_active;
    if (input.notes !== undefined) bank.notes = input.notes || null;
    const saved = await this.banks.save(bank);
    await this.event(organizationId, actor.id, 'bank_profile_updated', `bank ${bank.bankCode}`, saved.id);
    await this.log(actor, 'bank_profile.updated', 'bank_profile', id, { bankCode: bank.bankCode });
    await this.emit(organizationId, 'bank_profile.updated', { bank_profile_id: saved.id });
    return saved;
  }

  async deleteBankProfile(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const bank = await this.getBankProfile(organizationId, id);
    const linkedRuns = await this.runs.count({ where: { organizationId, bankProfileId: id } });
    const linkedPayments = await this.payments.count({ where: { organizationId, bankProfileId: id } });
    if (linkedRuns > 0 || linkedPayments > 0) {
      throw new BadRequestException('Cannot delete a bank profile referenced by runs or payments');
    }
    await this.banks.remove(bank);
    await this.event(organizationId, actor.id, 'bank_profile_deleted', `bank ${bank.bankCode}`, bank.id);
    await this.log(actor, 'bank_profile.deleted', 'bank_profile', id, { bankCode: bank.bankCode });
    await this.emit(organizationId, 'bank_profile.deleted', { bank_profile_id: bank.id });
    return { id };
  }

  /* ========================= Payment Runs ========================= */

  async listRuns(organizationId: string, filters: ListQueryDto = {}) {
    const page = Math.max(1, parseInt(filters.page || '1', 10) || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, parseInt(filters.limit || '20', 10) || 20));
    const qb = this.runs.createQueryBuilder('r').where('r.organizationId = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('r.status = :status', { status: filters.status });
    if (filters.bank_profile_id) qb.andWhere('r.bankProfileId = :bankProfileId', { bankProfileId: filters.bank_profile_id });
    if (filters.from_date) qb.andWhere('r.createdAt >= :from', { from: filters.from_date });
    if (filters.to_date) qb.andWhere('r.createdAt <= :to', { to: filters.to_date });
    const [items, total] = await qb.orderBy('r.createdAt', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async createRun(userId: string, organizationId: string, input: CreatePaymentRunDto) {
    const actor = this.actor(userId, organizationId);
    const currency = String(input.currency || 'INR').toUpperCase();
    const existing = await this.runs.find({ where: { organizationId } });
    const sequence = this.nextSequenceNumber(existing);
    const run = this.runs.create({
      organizationId,
      runNumber: generateRunNumber(sequence),
      status: 'draft',
      totalAmount: 0,
      totalCount: 0,
      currency,
      bankProfileId: input.bank_profile_id || null,
      notes: input.notes || null,
    });
    const saved = await this.runs.save(run);
    await this.event(organizationId, actor.id, 'run_created', `run ${saved.runNumber}`, undefined, saved.id);
    await this.log(actor, 'payment_run.created', 'payment_run', saved.id, { runNumber: saved.runNumber, currency });
    await this.emit(organizationId, 'payment_run.created', { run_id: saved.id, runNumber: saved.runNumber });
    return saved;
  }

  async getRun(organizationId: string, id: string) {
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    return run;
  }

  async addPaymentToRun(userId: string, organizationId: string, runId: string, input: CreatePaymentDto) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id: runId, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    if (run.status !== 'draft') {
      throw new BadRequestException('Payments can only be added to a draft run');
    }
    const currency = String(input.currency || run.currency).toUpperCase();
    const existing = await this.payments.find({ where: { organizationId } });
    const sequence = this.nextSequenceNumber(existing);
    const payment = this.payments.create({
      organizationId,
      paymentNumber: generatePaymentNumber(sequence),
      runId,
      mandateId: input.mandate_id || null,
      status: 'scheduled',
      beneficiaryName: String(input.beneficiary_name).trim(),
      beneficiaryAccount: input.beneficiary_account || null,
      beneficiaryBank: input.beneficiary_bank || null,
      beneficiaryBicSwift: input.beneficiary_bic_swift || null,
      beneficiaryIban: input.beneficiary_iban || null,
      amount: round2(input.amount),
      currency,
      purpose: input.purpose || null,
      paymentReference: input.payment_reference || null,
      endToEndId: input.end_to_end_id || generateEndToEndId(sequence),
      mandatedExecutionDate: input.mandated_execution_date || computeExecutionDate(1),
      bankProfileId: input.bank_profile_id || run.bankProfileId || null,
      notes: input.notes || null,
    });
    if (!payment.beneficiaryName) throw new BadRequestException('beneficiary_name is required');
    if (input.amount <= 0) throw new BadRequestException('amount must be positive');
    if (input.beneficiary_iban && !validateIban(input.beneficiary_iban)) {
      throw new BadRequestException('beneficiary_iban is invalid');
    }
    if (input.beneficiary_bic_swift && !validateBic(input.beneficiary_bic_swift)) {
      throw new BadRequestException('beneficiary_bic_swift is invalid');
    }
    await this.dataSource.transaction(async (manager) => {
      const savedPayment = await manager.save(Payment, payment);
      run.totalCount = (run.totalCount || 0) + 1;
      run.totalAmount = round2((run.totalAmount || 0) + Number(savedPayment.amount));
      await manager.save(PaymentRun, run);
      await manager.save(
        manager.create(PaymentEvent, {
          organizationId,
          paymentId: savedPayment.id,
          runId: savedPayment.runId,
          action: 'payment_added',
          detail: `amount ${savedPayment.amount} ${savedPayment.currency}`,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'payment.added', 'payment', run.id, { runId, amount: payment.amount });
    await this.emit(organizationId, 'payment_run.payment_added', { run_id: run.id, payment_id: payment.id });
    return this.getRun(organizationId, runId);
  }

  async removePaymentFromRun(userId: string, organizationId: string, runId: string, paymentId: string) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id: runId, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    if (run.status !== 'draft') {
      throw new BadRequestException('Payments can only be removed from a draft run');
    }
    const payment = await this.payments.findOne({ where: { id: paymentId, organizationId, runId } });
    if (!payment) throw new NotFoundException('Payment not found in this run');
    await this.dataSource.transaction(async (manager) => {
      await manager.remove(Payment, payment);
      run.totalCount = Math.max(0, (run.totalCount || 0) - 1);
      run.totalAmount = round2(Math.max(0, (run.totalAmount || 0) - Number(payment.amount)));
      await manager.save(PaymentRun, run);
      await manager.save(
        manager.create(PaymentEvent, {
          organizationId,
          paymentId: payment.id,
          runId: payment.runId,
          action: 'payment_removed',
          detail: `amount ${payment.amount} ${payment.currency}`,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'payment.removed', 'payment', paymentId, { runId });
    await this.emit(organizationId, 'payment_run.payment_removed', { run_id: run.id, payment_id: paymentId });
    return this.getRun(organizationId, runId);
  }

  async approveRun(userId: string, organizationId: string, id: string, input: ApproveRunDto) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    if (run.status !== 'submitted_for_approval') {
      throw new BadRequestException('Only a submitted run can be approved');
    }
    if ((run.totalCount || 0) === 0) {
      throw new BadRequestException('Cannot approve an empty run');
    }
    await this.dataSource.transaction(async (manager) => {
      run.status = 'approved';
      run.approvedBy = actor.id;
      run.approvedAt = new Date();
      await manager.save(PaymentRun, run);
      await manager.save(
        manager.create(PaymentEvent, {
          organizationId,
          runId: run.id,
          action: 'run_approved',
          detail: `amount ${run.totalAmount} ${run.currency} · ${run.totalCount} payments`,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'payment_run.approved', 'payment_run', id, { runNumber: run.runNumber, total: run.totalAmount });
    await this.emit(organizationId, 'payment_run.approved', { run_id: run.id, runNumber: run.runNumber });
    return this.getRun(organizationId, id);
  }

  async rejectRun(userId: string, organizationId: string, id: string, reason: string) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    if (!['submitted_for_approval', 'approved'].includes(run.status)) {
      throw new BadRequestException('Only a submitted or approved run can be rejected');
    }
    await this.dataSource.transaction(async (manager) => {
      run.status = 'rejected';
      run.notes = (run.notes || '') + `\n[rejected] ${reason}`;
      await manager.save(PaymentRun, run);
      await manager.save(
        manager.create(PaymentEvent, {
          organizationId,
          runId: run.id,
          action: 'run_rejected',
          detail: reason,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'payment_run.rejected', 'payment_run', id, { runNumber: run.runNumber, reason });
    await this.emit(organizationId, 'payment_run.rejected', { run_id: run.id, runNumber: run.runNumber });
    return this.getRun(organizationId, id);
  }

  async releaseRun(userId: string, organizationId: string, id: string, input: ReleaseRunDto) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    if (run.status !== 'approved') {
      throw new BadRequestException('Only an approved run can be released');
    }
    await this.dataSource.transaction(async (manager) => {
      run.status = 'released';
      run.releasedBy = actor.id;
      run.releasedAt = new Date();
      await manager.save(PaymentRun, run);
      await manager.save(
        manager.create(PaymentEvent, {
          organizationId,
          runId: run.id,
          action: 'run_released',
          detail: `amount ${run.totalAmount} ${run.currency} · ${run.totalCount} payments`,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'payment_run.released', 'payment_run', id, { runNumber: run.runNumber });
    await this.emit(organizationId, 'payment_run.released', { run_id: run.id, runNumber: run.runNumber });
    return this.getRun(organizationId, id);
  }

  async executeRun(userId: string, organizationId: string, id: string, input: ExecuteRunDto) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    if (run.status !== 'released') {
      throw new BadRequestException('Only a released run can be executed');
    }
    const runPayments = await this.payments.find({ where: { organizationId, runId: id } });
    if (runPayments.length === 0) {
      throw new BadRequestException('Cannot execute a run with no payments');
    }
    await this.dataSource.transaction(async (manager) => {
      run.status = 'executing';
      await manager.save(PaymentRun, run);
      for (const payment of runPayments) {
        if (payment.status !== 'scheduled' && payment.status !== 'approved') {
          continue;
        }
        payment.status = 'executing';
        await manager.save(Payment, payment);
        await manager.save(
          manager.create(PaymentEvent, {
            organizationId,
            paymentId: payment.id,
            runId: payment.runId,
            action: 'payment_executing',
            detail: `amount ${payment.amount} ${payment.currency}`,
            actorId: actor.id,
          }),
        );
      }
      run.status = 'executed';
      run.executedBy = actor.id;
      run.executedAt = new Date();
      await manager.save(PaymentRun, run);
    });
    await this.log(actor, 'payment_run.executed', 'payment_run', id, { runNumber: run.runNumber, total: run.totalAmount });
    await this.emit(organizationId, 'payment_run.executed', { run_id: run.id, runNumber: run.runNumber });
    return this.getRun(organizationId, id);
  }

  async completeRun(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    if (run.status !== 'executed') {
      throw new BadRequestException('Only an executed run can be completed');
    }
    const runPayments = await this.payments.find({ where: { organizationId, runId: id } });
    const unconfirmed = runPayments.filter((p) => p.status !== 'confirmed' && p.status !== 'failed' && p.status !== 'rejected');
    if (unconfirmed.length > 0) {
      throw new BadRequestException(`${unconfirmed.length} payment(s) still pending confirmation`);
    }
    await this.dataSource.transaction(async (manager) => {
      run.status = 'completed';
      await manager.save(PaymentRun, run);
      await manager.save(
        manager.create(PaymentEvent, {
          organizationId,
          runId: run.id,
          action: 'run_completed',
          detail: `all ${run.totalCount} payments settled`,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'payment_run.completed', 'payment_run', id, { runNumber: run.runNumber });
    await this.emit(organizationId, 'payment_run.completed', { run_id: run.id, runNumber: run.runNumber });
    return this.getRun(organizationId, id);
  }

  async cancelRun(userId: string, organizationId: string, id: string, input: CancelRunDto) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    if (!['draft', 'submitted_for_approval', 'released'].includes(run.status)) {
      throw new BadRequestException('This run status cannot be cancelled');
    }
    await this.dataSource.transaction(async (manager) => {
      run.status = 'cancelled';
      run.notes = (run.notes || '') + `\n[cancelled] ${input.reason || 'no reason'}`;
      await manager.save(PaymentRun, run);
      await manager.save(
        manager.create(PaymentEvent, {
          organizationId,
          runId: run.id,
          action: 'run_cancelled',
          detail: input.reason || 'cancelled',
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'payment_run.cancelled', 'payment_run', id, { runNumber: run.runNumber, reason: input.reason });
    await this.emit(organizationId, 'payment_run.cancelled', { run_id: run.id, runNumber: run.runNumber });
    return this.getRun(organizationId, id);
  }

  /* ========================= Payments ========================= */

  async listPayments(organizationId: string, filters: ListQueryDto = {}) {
    const page = Math.max(1, parseInt(filters.page || '1', 10) || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, parseInt(filters.limit || '20', 10) || 20));
    const qb = this.payments.createQueryBuilder('p').where('p.organizationId = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('p.payment_status = :status', { status: filters.status });
    if (filters.run_id) qb.andWhere('p.runId = :runId', { runId: filters.run_id });
    if (filters.mandate_id) qb.andWhere('p.mandateId = :mandateId', { mandateId: filters.mandate_id });
    if (filters.bank_profile_id) qb.andWhere('p.bankProfileId = :bankProfileId', { bankProfileId: filters.bank_profile_id });
    if (filters.from_date) qb.andWhere('p.createdAt >= :from', { from: filters.from_date });
    if (filters.to_date) qb.andWhere('p.createdAt <= :to', { to: filters.to_date });
    const [items, total] = await qb.orderBy('p.createdAt', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async getPayment(organizationId: string, id: string) {
    const payment = await this.payments.findOne({ where: { id, organizationId } });
    if (!payment) throw new NotFoundException('Payment not found');
    return payment;
  }

  async createPayment(userId: string, organizationId: string, input: CreatePaymentDto) {
    const actor = this.actor(userId, organizationId);
    const currency = String(input.currency || 'INR').toUpperCase();
    if (input.amount <= 0) throw new BadRequestException('amount must be positive');
    if (input.beneficiary_iban && !validateIban(input.beneficiary_iban)) {
      throw new BadRequestException('beneficiary_iban is invalid');
    }
    if (input.beneficiary_bic_swift && !validateBic(input.beneficiary_bic_swift)) {
      throw new BadRequestException('beneficiary_bic_swift is invalid');
    }
    if (input.run_id) {
      const run = await this.runs.findOne({ where: { id: input.run_id, organizationId } });
      if (!run) throw new NotFoundException('Payment run not found');
      if (run.status !== 'draft') {
        throw new BadRequestException('Payments can only be added to a draft run');
      }
      return this.addPaymentToRun(userId, organizationId, input.run_id, input);
    }
    const existing = await this.payments.find({ where: { organizationId } });
    const sequence = this.nextSequenceNumber(existing);
    const payment = this.payments.create({
      organizationId,
      paymentNumber: generatePaymentNumber(sequence),
      status: 'scheduled',
      beneficiaryName: String(input.beneficiary_name).trim(),
      beneficiaryAccount: input.beneficiary_account || null,
      beneficiaryBank: input.beneficiary_bank || null,
      beneficiaryBicSwift: input.beneficiary_bic_swift || null,
      beneficiaryIban: input.beneficiary_iban || null,
      amount: round2(input.amount),
      currency,
      purpose: input.purpose || null,
      paymentReference: input.payment_reference || null,
      endToEndId: input.end_to_end_id || generateEndToEndId(sequence),
      mandatedExecutionDate: input.mandated_execution_date || computeExecutionDate(1),
      bankProfileId: input.bank_profile_id || null,
      notes: input.notes || null,
    });
    if (!payment.beneficiaryName) throw new BadRequestException('beneficiary_name is required');
    const saved = await this.payments.save(payment);
    await this.event(organizationId, actor.id, 'payment_created', `payment ${saved.paymentNumber}`, saved.id);
    await this.log(actor, 'payment.created', 'payment', saved.id, { paymentNumber: saved.paymentNumber, amount: saved.amount });
    await this.emit(organizationId, 'payment.created', { payment_id: saved.id, paymentNumber: saved.paymentNumber });
    return saved;
  }

  async submitPaymentForApproval(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const payment = await this.getPayment(organizationId, id);
    if (payment.status !== 'scheduled') {
      throw new BadRequestException('Only a scheduled payment can be submitted for approval');
    }
    payment.status = 'submitted_for_approval';
    const saved = await this.payments.save(payment);
    await this.event(organizationId, actor.id, 'payment_submitted_for_approval', `payment ${saved.paymentNumber}`, saved.id);
    await this.log(actor, 'payment.submitted_for_approval', 'payment', id, { paymentNumber: saved.paymentNumber });
    await this.emit(organizationId, 'payment.submitted_for_approval', { payment_id: saved.id });
    return saved;
  }

  async approvePayment(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const payment = await this.getPayment(organizationId, id);
    if (payment.status !== 'submitted_for_approval') {
      throw new BadRequestException('Only a submitted payment can be approved');
    }
    payment.status = 'approved';
    const saved = await this.payments.save(payment);
    await this.event(organizationId, actor.id, 'payment_approved', `payment ${saved.paymentNumber}`, saved.id);
    await this.log(actor, 'payment.approved', 'payment', id, { paymentNumber: saved.paymentNumber });
    await this.emit(organizationId, 'payment.approved', { payment_id: saved.id });
    return saved;
  }

  async confirmPayment(userId: string, organizationId: string, id: string, input: ConfirmPaymentDto) {
    const actor = this.actor(userId, organizationId);
    const payment = await this.getPayment(organizationId, id);
    if (!['executed', 'released'].includes(payment.status)) {
      throw new BadRequestException('Only an executed or released payment can be confirmed');
    }
    payment.status = 'confirmed';
    payment.confirmationReference = input.confirmation_reference;
    payment.confirmationAt = new Date();
    const saved = await this.payments.save(payment);
    await this.event(organizationId, actor.id, 'payment_confirmed', `payment ${saved.paymentNumber} ref ${input.confirmation_reference}`, saved.id);
    await this.log(actor, 'payment.confirmed', 'payment', id, { paymentNumber: saved.paymentNumber, confirmationReference: input.confirmation_reference });
    await this.emit(organizationId, 'payment.confirmed', { payment_id: saved.id, confirmationReference: input.confirmation_reference });
    return saved;
  }

  async rejectPayment(userId: string, organizationId: string, id: string, input: RejectPaymentDto) {
    const actor = this.actor(userId, organizationId);
    const payment = await this.getPayment(organizationId, id);
    if (!['scheduled', 'submitted_for_approval', 'approved', 'executing'].includes(payment.status)) {
      throw new BadRequestException('This payment status cannot be rejected');
    }
    payment.status = 'rejected';
    payment.rejectionReason = input.rejection_reason;
    const saved = await this.payments.save(payment);
    await this.event(organizationId, actor.id, 'payment_rejected', `payment ${saved.paymentNumber} reason ${input.rejection_reason}`, saved.id);
    await this.log(actor, 'payment.rejected', 'payment', id, { paymentNumber: saved.paymentNumber, reason: input.rejection_reason });
    await this.emit(organizationId, 'payment.rejected', { payment_id: saved.id, reason: input.rejection_reason });
    return saved;
  }

  async deletePayment(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const payment = await this.getPayment(organizationId, id);
    if (payment.status !== 'scheduled' && payment.status !== 'rejected') {
      throw new BadRequestException('Only scheduled or rejected payments can be deleted');
    }
    if (payment.runId) {
      await this.removePaymentFromRun(userId, organizationId, payment.runId, id);
      return { id };
    }
    await this.payments.remove(payment);
    await this.event(organizationId, actor.id, 'payment_deleted', `payment ${payment.paymentNumber}`, id);
    await this.log(actor, 'payment.deleted', 'payment', id, { paymentNumber: payment.paymentNumber });
    await this.emit(organizationId, 'payment.deleted', { payment_id: id });
    return { id };
  }

  /* ========================= Payment Files ========================= */

  async listFiles(organizationId: string, filters: ListQueryDto = {}) {
    const page = Math.max(1, parseInt(filters.page || '1', 10) || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, parseInt(filters.limit || '20', 10) || 20));
    const qb = this.files.createQueryBuilder('f').where('f.organizationId = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') qb.andWhere('f.file_status = :status', { status: filters.status });
    if (filters.run_id) qb.andWhere('f.runId = :runId', { runId: filters.run_id });
    const [items, total] = await qb.orderBy('f.createdAt', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async generateFile(userId: string, organizationId: string, runId: string, input: GenerateFileDto) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id: runId, organizationId } });
    if (!run) throw new NotFoundException('Payment run not found');
    if (run.status !== 'approved' && run.status !== 'released') {
      throw new BadRequestException('Only an approved or released run can generate a payment file');
    }
    const existingFile = await this.files.findOne({ where: { organizationId, runId } });
    if (existingFile) {
      throw new ConflictException(`A payment file already exists for run ${run.runNumber}`);
    }
    const runPayments = await this.payments.find({ where: { organizationId, runId } });
    if (runPayments.length === 0) {
      throw new BadRequestException('Cannot generate a file for a run with no payments');
    }
    const totals = buildRunTotals(runPayments);
    const messageId = `MSG-${new Date().getUTCFullYear()}-${padSeq(runPayments.length + 1, 6)}`;
    const { xml, recordCount, controlSum } = buildIso20022Pain001({
      messageId,
      creationDateTime: new Date().toISOString(),
      initiatingParty: run.organizationId,
      debtorIban: undefined,
      debtorBic: undefined,
      payments: runPayments.map((p) => ({
        paymentNumber: p.paymentNumber,
        endToEndId: p.endToEndId || p.paymentNumber,
        amount: p.amount,
        currency: p.currency,
        mandatedExecutionDate: p.mandatedExecutionDate || null,
        beneficiaryName: p.beneficiaryName,
        beneficiaryAccount: p.beneficiaryAccount || null,
        beneficiaryBank: p.beneficiaryBank || null,
        beneficiaryBicSwift: p.beneficiaryBicSwift || null,
        beneficiaryIban: p.beneficiaryIban || null,
        paymentReference: p.paymentReference || null,
      })),
    });
    const fileName = input.file_name || `pain001_${run.runNumber}_${new Date().getTime()}.xml`;
    const file = this.files.create({
      organizationId,
      fileName,
      runId,
      recordCount,
      totalAmount: controlSum,
      status: 'generated',
      fileContent: xml,
    });
    const saved = await this.files.save(file);
    await this.dataSource.transaction(async (manager) => {
      run.fileId = saved.id;
      await manager.save(PaymentRun, run);
      await manager.save(
        manager.create(PaymentEvent, {
          organizationId,
          runId: run.id,
          action: 'file_generated',
          detail: `file ${fileName} · ${recordCount} payments · ${controlSum.toFixed(2)} ${run.currency}`,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'payment_file.generated', 'payment_file', saved.id, { fileName, recordCount, total: controlSum });
    await this.emit(organizationId, 'payment_file.generated', { file_id: saved.id, fileName, runId });
    return saved;
  }

  async transmitFile(userId: string, organizationId: string, id: string, input: TransmitFileDto) {
    const actor = this.actor(userId, organizationId);
    const file = await this.files.findOne({ where: { id, organizationId } });
    if (!file) throw new NotFoundException('Payment file not found');
    if (file.status !== 'generated') {
      throw new BadRequestException('Only a generated file can be transmitted');
    }
    const run = await this.runs.findOne({ where: { id: file.runId, organizationId } });
    file.status = 'transmitted';
    file.transmittedAt = new Date();
    const saved = await this.files.save(file);
    await this.event(organizationId, actor.id, 'file_transmitted', `file ${file.fileName}`, undefined, file.runId);
    await this.log(actor, 'payment_file.transmitted', 'payment_file', id, { fileName: file.fileName });
    await this.emit(organizationId, 'payment_file.transmitted', { file_id: saved.id, fileName: file.fileName, runId: file.runId });
    return saved;
  }

  async acknowledgeFile(userId: string, organizationId: string, id: string, input: AcknowledgeFileDto) {
    const actor = this.actor(userId, organizationId);
    const file = await this.files.findOne({ where: { id, organizationId } });
    if (!file) throw new NotFoundException('Payment file not found');
    if (file.status !== 'transmitted') {
      throw new BadRequestException('Only a transmitted file can be acknowledged');
    }
    file.status = 'acknowledged';
    file.acknowledgedAt = new Date();
    const saved = await this.files.save(file);
    await this.event(organizationId, actor.id, 'file_acknowledged', `file ${file.fileName} ref ${input.acknowledgement_reference}`, undefined, file.runId);
    await this.log(actor, 'payment_file.acknowledged', 'payment_file', id, { fileName: file.fileName, acknowledgementReference: input.acknowledgement_reference });
    await this.emit(organizationId, 'payment_file.acknowledged', { file_id: saved.id, fileName: file.fileName });
    return saved;
  }

  async rejectFile(userId: string, organizationId: string, id: string, reason: string) {
    const actor = this.actor(userId, organizationId);
    const file = await this.files.findOne({ where: { id, organizationId } });
    if (!file) throw new NotFoundException('Payment file not found');
    if (!['generated', 'transmitted'].includes(file.status)) {
      throw new BadRequestException('Only a generated or transmitted file can be rejected');
    }
    file.status = 'rejected';
    file.rejectionReason = reason;
    const saved = await this.files.save(file);
    await this.event(organizationId, actor.id, 'file_rejected', `file ${file.fileName} reason ${reason}`, undefined, file.runId);
    await this.log(actor, 'payment_file.rejected', 'payment_file', id, { fileName: file.fileName, reason });
    await this.emit(organizationId, 'payment_file.rejected', { file_id: saved.id, fileName: file.fileName });
    return saved;
  }

  /* ========================= Dashboard ========================= */

  async getDashboard(organizationId: string) {
    const [runs, payments, files] = await Promise.all([
      this.runs.find({ where: { organizationId } }),
      this.payments.find({ where: { organizationId } }),
      this.files.find({ where: { organizationId } }),
    ]);
    const byStatus = (items: any[], key: string) => items.reduce((acc, it) => {
      acc[(it as any)[key] || 'unknown'] = (acc[(it as any)[key] || 'unknown'] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const totalAmount = sumAmounts(payments.map((p) => p.amount));
    const confirmed = payments.filter((p) => p.status === 'confirmed').length;
    const pending = payments.filter((p) => p.status === 'scheduled' || p.status === 'submitted_for_approval' || p.status === 'approved' || p.status === 'executing').length;
    const failed = payments.filter((p) => p.status === 'failed' || p.status === 'rejected').length;
    return {
      runs: { total: runs.length, ...byStatus(runs, 'status') },
      payments: { total: payments.length, totalAmount, ...byStatus(payments, 'status') },
      files: { total: files.length, ...byStatus(files, 'status') },
      confirmed_payments: confirmed,
      pending_payments: pending,
      failed_payments: failed,
    };
  }

  async listEvents(organizationId: string, filters: { paymentId?: string; runId?: string } = {}) {
    const qb = this.events.createQueryBuilder('e').where('e.organizationId = :organizationId', { organizationId });
    if (filters.paymentId) qb.andWhere('e.paymentId = :paymentId', { paymentId: filters.paymentId });
    if (filters.runId) qb.andWhere('e.runId = :runId', { runId: filters.runId });
    return qb.orderBy('e.createdAt', 'DESC').take(MAX_ROWS).getMany();
  }

  async exportPaymentsCsv(organizationId: string) {
    const payments = await this.payments.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
    const lines = [
      ['Payment Number', 'Run', 'Status', 'Beneficiary', 'Account', 'IBAN', 'BIC/SWIFT', 'Amount', 'Currency', 'Purpose', 'Reference', 'End-to-End', 'Execution Date', 'Created At'],
      ...payments.map((p) => [
        p.paymentNumber,
        p.runId || '',
        p.status,
        p.beneficiaryName,
        p.beneficiaryAccount || '',
        p.beneficiaryIban || '',
        p.beneficiaryBicSwift || '',
        Number(p.amount),
        p.currency,
        p.purpose || '',
        p.paymentReference || '',
        p.endToEndId || '',
        p.mandatedExecutionDate || '',
        p.createdAt,
      ]),
    ];
    return {
      filename: `treasury-payments-${new Date().toISOString().slice(0, 10)}.csv`,
      mime_type: 'text/csv',
      content: lines.map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'),
    };
  }

  private padSeq(seq: number, width = 6): string {
    return String(seq).padStart(width, '0');
  }

}
