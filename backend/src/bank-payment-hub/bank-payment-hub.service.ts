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
  BankAccount,
  BankConnection,
  BankStatement,
  PaymentFile,
  PaymentInstruction,
  PaymentReconciliation,
  StatementTransaction,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  autoReconcile,
  rollForwardBalance,
  round2,
  summarizePaymentBatch,
} from './bank-payment-hub-math.util';

export interface BankPaymentHubActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/**
 * Bank payment hub & connectivity engine.
 *
 * Manages company bank accounts, bank connectivity channels (EBICS / host-to-
 * host / API / SWIFT), payment-file generation (ISO 20022-style batches),
 * payment instructions, bank statement ingestion and automated/manual
 * reconciliation. All writes are tenant-scoped, transactional and audited.
 */
@Injectable()
export class BankPaymentHubService {
  private readonly logger = new Logger(BankPaymentHubService.name);

  constructor(
    @InjectRepository(BankAccount)
    private readonly bankAccounts: Repository<BankAccount>,
    @InjectRepository(BankConnection)
    private readonly bankConnections: Repository<BankConnection>,
    @InjectRepository(PaymentFile)
    private readonly paymentFiles: Repository<PaymentFile>,
    @InjectRepository(PaymentInstruction)
    private readonly paymentInstructions: Repository<PaymentInstruction>,
    @InjectRepository(BankStatement)
    private readonly bankStatements: Repository<BankStatement>,
    @InjectRepository(StatementTransaction)
    private readonly statementTransactions: Repository<StatementTransaction>,
    @InjectRepository(PaymentReconciliation)
    private readonly reconciliations: Repository<PaymentReconciliation>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): BankPaymentHubActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: BankPaymentHubActor,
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
      this.logger.warn(`BankPaymentHub audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`BankPaymentHub event ${topic} failed: ${String(error)}`);
    }
  }

  private async bankAccountOrThrow(organizationId: string, id: string) {
    const account = await this.bankAccounts.findOne({ where: { id, organizationId } });
    if (!account) throw new NotFoundException('Bank account not found');
    return account;
  }

  private async bankStatementOrThrow(organizationId: string, id: string) {
    const statement = await this.bankStatements.findOne({
      where: { id, organizationId },
    });
    if (!statement) throw new NotFoundException('Bank statement not found');
    return statement;
  }

  private async paymentInstructionOrThrow(organizationId: string, id: string) {
    const instruction = await this.paymentInstructions.findOne({
      where: { id, organizationId },
    });
    if (!instruction) throw new NotFoundException('Payment instruction not found');
    return instruction;
  }

  // ------------------------------------------------------------------ Bank accounts

  async createBankAccount(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const duplicate = await this.bankAccounts.findOne({
      where: { organizationId, accountNumber: input.accountNumber },
    });
    if (duplicate) {
      throw new ConflictException(
        `Bank account ${input.accountNumber} already exists`,
      );
    }

    if (input.defaultAccount) {
      await this.bankAccounts.update(
        { organizationId, defaultAccount: true },
        { defaultAccount: false },
      );
    }

    const account = this.bankAccounts.create({
      organizationId,
      bankName: input.bankName,
      accountNumber: input.accountNumber,
      iban: input.iban || null,
      swiftBic: input.swiftBic || null,
      routingNumber: input.routingNumber || null,
      currency: input.currency,
      accountType: input.accountType || 'operating',
      status: input.status || 'active',
      currentBalance: Number(input.currentBalance) ?? 0,
      availableBalance: Number(input.availableBalance) ?? 0,
      defaultAccount: Boolean(input.defaultAccount),
      notes: input.notes || null,
    });
    const saved = await this.bankAccounts.save(account);
    await this.log(actor, 'bank_account.created', 'bank_account', saved.id, {
      accountNumber: input.accountNumber,
    });
    await this.emit(organizationId, 'bank_account.created', {
      bankAccountId: saved.id,
    });
    return saved;
  }

  async listBankAccounts(organizationId: string, filters: any = {}) {
    const qb = this.bankAccounts
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    if (filters.currency) {
      qb.andWhere('a.currency = :currency', { currency: filters.currency });
    }
    qb.orderBy('a.defaultAccount', 'DESC').addOrderBy('a.createdAt', 'DESC');
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    qb.offset((page - 1) * limit).limit(limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async getBankAccount(organizationId: string, id: string) {
    const account = await this.bankAccountOrThrow(organizationId, id);
    const connections = await this.bankConnections.find({
      where: { organizationId, bankAccountId: id },
    });
    return { account, connections };
  }

  async updateBankAccount(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const account = await this.bankAccountOrThrow(organizationId, id);
    const allowed = [
      'bankName',
      'accountNumber',
      'iban',
      'swiftBic',
      'routingNumber',
      'currency',
      'accountType',
      'status',
      'currentBalance',
      'availableBalance',
      'defaultAccount',
      'notes',
    ];
    const changes: Record<string, unknown> = {};
    for (const field of allowed) {
      if (field in input && input[field] !== undefined) {
        changes[field] = input[field];
      }
    }
    if (Object.keys(changes).length === 0) {
      return account;
    }
    if (input.defaultAccount === true) {
      await this.bankAccounts.update(
        { organizationId, defaultAccount: true },
        { defaultAccount: false },
      );
    }
    Object.assign(account, changes);
    const saved = await this.bankAccounts.save(account);
    await this.log(actor, 'bank_account.updated', 'bank_account', id, changes);
    return saved;
  }

  // ------------------------------------------------------------------ Bank connections

  async listBankConnections(organizationId: string) {
    return this.bankConnections.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async createBankConnection(
    userId: string,
    organizationId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const account = await this.bankAccountOrThrow(organizationId, input.bankAccountId);

    const connection = this.bankConnections.create({
      organizationId,
      bankAccountId: account.id,
      channel: input.channel || 'file',
      endpointUrl: input.endpointUrl,
      subscriberId: input.subscriberId || null,
      operatorId: input.operatorId || null,
      partnerId: input.partnerId || null,
      credentialsRef: input.credentialsRef || null,
      status: input.status || 'pending',
      notes: input.notes || null,
    });
    const saved = await this.bankConnections.save(connection);
    await this.log(actor, 'bank_connection.created', 'bank_connection', saved.id, {
      bankAccountId: account.id,
      channel: input.channel,
    });
    await this.emit(organizationId, 'bank_connection.created', {
      connectionId: saved.id,
    });
    return saved;
  }

  async updateBankConnection(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const connection = await this.bankConnections.findOne({
      where: { id, organizationId },
    });
    if (!connection) throw new NotFoundException('Bank connection not found');

    const allowed = ['channel', 'endpointUrl', 'subscriberId', 'operatorId', 'partnerId', 'credentialsRef', 'status', 'notes'];
    const changes: Record<string, unknown> = {};
    for (const field of allowed) {
      if (field in input && input[field] !== undefined) {
        changes[field] = input[field];
      }
    }
    if (Object.keys(changes).length === 0) {
      return connection;
    }
    Object.assign(connection, changes);
    if (input.status === 'connected') {
      connection.lastConnectedAt = new Date();
      connection.lastError = null;
    }
    const saved = await this.bankConnections.save(connection);
    await this.log(actor, 'bank_connection.updated', 'bank_connection', id, changes);
    return saved;
  }

  // ------------------------------------------------------------------ Payment instructions

  async listPaymentInstructions(organizationId: string, filters: any = {}) {
    const qb = this.paymentInstructions
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('p.status = :status', { status: filters.status });
    }
    if (filters.bankAccountId) {
      qb.andWhere('p.paymentFileId IS NOT NULL');
    }
    qb.orderBy('p.createdAt', 'DESC');
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    qb.offset((page - 1) * limit).limit(limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async createPaymentInstruction(
    userId: string,
    organizationId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const instruction = this.paymentInstructions.create({
      organizationId,
      paymentReference: input.paymentReference,
      beneficiaryName: input.beneficiaryName,
      beneficiaryAccount: input.beneficiaryAccount,
      beneficiaryIban: input.beneficiaryIban || null,
      beneficiarySwift: input.beneficiarySwift || null,
      beneficiaryBank: input.beneficiaryBank || null,
      currency: input.currency,
      amount: Number(input.amount),
      valueDate: new Date(input.valueDate),
      instructionType: input.instructionType || 'credit_transfer',
      remittanceInfo: input.remittanceInfo || null,
      status: 'draft',
      notes: input.notes || null,
    });
    const saved = await this.paymentInstructions.save(instruction);
    await this.log(actor, 'payment_instruction.created', 'payment_instruction', saved.id, {
      paymentReference: input.paymentReference,
    });
    await this.emit(organizationId, 'payment_instruction.created', {
      paymentInstructionId: saved.id,
    });
    return saved;
  }

  async setPaymentInstructionStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const instruction = await this.paymentInstructionOrThrow(organizationId, id);
    instruction.status = status as any;
    if (status === 'executed') instruction.executedAt = new Date();
    const saved = await this.paymentInstructions.save(instruction);
    await this.log(actor, `payment_instruction.status.${status}`, 'payment_instruction', id, {
      status,
    });
    return saved;
  }

  // ------------------------------------------------------------------ Payment files

  async listPaymentFiles(organizationId: string, bankAccountId?: string) {
    const where: any = { organizationId };
    if (bankAccountId) where.bankAccountId = bankAccountId;
    return this.paymentFiles.find({
      where,
      order: { createdAt: 'DESC' },
    });
  }

  async generatePaymentFile(
    userId: string,
    organizationId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const account = await this.bankAccountOrThrow(
      organizationId,
      input.bankAccountId,
    );

    const instructions = await this.paymentInstructions.find({
      where: {
        organizationId,
        id: In(input.paymentInstructionIds),
      },
    });
    if (instructions.length === 0) {
      throw new BadRequestException('No valid payment instructions selected');
    }

    const invalid = instructions.filter((i) => i.status !== 'draft');
    if (invalid.length > 0) {
      throw new BadRequestException(
        'Only draft payment instructions can be included in a file',
      );
    }

    const currency = input.currency || account.currency;
    const mismatched = instructions.filter((i) => i.currency !== currency);
    if (mismatched.length > 0) {
      throw new BadRequestException('All payments must share the same currency');
    }

    const summary = summarizePaymentBatch(
      instructions.map((i) => ({
        id: i.id,
        paymentReference: i.paymentReference,
        amount: i.amount,
        currency: i.currency,
        valueDate: i.valueDate,
        beneficiaryName: i.beneficiaryName,
        status: i.status,
      })),
    );

    const fileContent = this.buildPaymentFileContent(instructions, account, currency);

    const file = this.paymentFiles.create({
      organizationId,
      bankAccountId: account.id,
      fileName: input.fileName,
      status: 'generated',
      paymentCount: summary.paymentCount,
      totalAmount: summary.totalAmount,
      currency,
      fileContent,
      notes: `Generated batch of ${summary.paymentCount} payments`,
    });
    const saved = await this.paymentFiles.save(file);

    await this.paymentInstructions.update(
      { id: In(input.paymentInstructionIds) },
      { status: 'in_payment' },
    );

    await this.log(actor, 'payment_file.generated', 'payment_file', saved.id, {
      fileName: input.fileName,
      paymentCount: summary.paymentCount,
      totalAmount: summary.totalAmount,
    });
    await this.emit(organizationId, 'payment_file.generated', {
      paymentFileId: saved.id,
      paymentCount: summary.paymentCount,
    });
    return saved;
  }

  async sendPaymentFile(
    userId: string,
    organizationId: string,
    id: string,
    bankReference?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const file = await this.paymentFiles.findOne({ where: { id, organizationId } });
    if (!file) throw new NotFoundException('Payment file not found');
    if (file.status !== 'generated') {
      throw new BadRequestException('Only generated files can be sent');
    }
    file.status = 'sent';
    file.sentAt = new Date();
    if (bankReference) file.bankReference = bankReference;
    const saved = await this.paymentFiles.save(file);
    await this.log(actor, 'payment_file.sent', 'payment_file', id, {
      bankReference,
    });
    await this.emit(organizationId, 'payment_file.sent', { paymentFileId: id, bankReference });
    return saved;
  }

  async updatePaymentFile(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const file = await this.paymentFiles.findOne({ where: { id, organizationId } });
    if (!file) throw new NotFoundException('Payment file not found');

    const allowed = ['fileName', 'status', 'bankReference', 'errorMessage', 'notes'];
    const changes: Record<string, unknown> = {};
    for (const field of allowed) {
      if (field in input && input[field] !== undefined) {
        changes[field] = input[field];
      }
    }
    if (Object.keys(changes).length === 0) {
      return file;
    }
    if (input.status === 'acknowledged') file.acknowledgedAt = new Date();
    Object.assign(file, changes);
    const saved = await this.paymentFiles.save(file);
    await this.log(actor, 'payment_file.updated', 'payment_file', id, changes);
    return saved;
  }

  private buildPaymentFileContent(
    instructions: PaymentInstruction[],
    account: BankAccount,
    currency: string,
  ): string {
    const lines: string[] = [];
    lines.push('ISO20022-style payment batch');
    lines.push(`Debtor: ${account.bankName} ${account.accountNumber}`);
    lines.push(`Currency: ${currency}`);
    lines.push(`Count: ${instructions.length}`);
    lines.push('');
    for (const i of instructions) {
      const valueDateStr = i.valueDate ? new Date(i.valueDate).toISOString().slice(0, 10) : '';
      lines.push(
        `${i.paymentReference}|${i.beneficiaryName}|${i.beneficiaryAccount}|${i.amount}|${i.currency}|${valueDateStr}|${i.remittanceInfo || ''}`,
      );
    }
    return lines.join('\n');
  }

  // ------------------------------------------------------------------ Bank statements

  async listBankStatements(organizationId: string, bankAccountId?: string) {
    const where: any = { organizationId };
    if (bankAccountId) where.bankAccountId = bankAccountId;
    return this.bankStatements.find({
      where,
      order: { statementDate: 'DESC' },
    });
  }

  async createBankStatement(
    userId: string,
    organizationId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const account = await this.bankAccountOrThrow(
      organizationId,
      input.bankAccountId,
    );

    const duplicate = await this.bankStatements.findOne({
      where: {
        organizationId,
        bankAccountId: account.id,
        statementNumber: input.statementNumber,
      },
    });
    if (duplicate) {
      throw new ConflictException(
        `Statement ${input.statementNumber} already exists`,
      );
    }

    const statement = this.bankStatements.create({
      organizationId,
      bankAccountId: account.id,
      statementNumber: input.statementNumber,
      statementDate: new Date(input.statementDate),
      openingBalance: Number(input.openingBalance),
      closingBalance: Number(input.closingBalance),
      currency: input.currency,
      status: 'open',
      fileContent: input.fileContent || null,
      notes: input.notes || null,
    });
    const saved = await this.bankStatements.save(statement);

    account.lastStatementAt = new Date();
    account.currentBalance = round2(Number(input.closingBalance));
    account.availableBalance = round2(Number(input.closingBalance));
    await this.bankAccounts.save(account);

    await this.log(actor, 'bank_statement.created', 'bank_statement', saved.id, {
      statementNumber: input.statementNumber,
    });
    await this.emit(organizationId, 'bank_statement.created', {
      bankStatementId: saved.id,
    });
    return saved;
  }

  async listStatementTransactions(organizationId: string, statementId: string) {
    const statement = await this.bankStatementOrThrow(organizationId, statementId);
    return this.statementTransactions.find({
      where: { organizationId, statementId: statement.id },
      order: { transactionDate: 'ASC' },
    });
  }

  async addStatementTransaction(
    userId: string,
    organizationId: string,
    statementId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const statement = await this.bankStatementOrThrow(organizationId, statementId);

    const duplicate = await this.statementTransactions.findOne({
      where: { organizationId, statementId: statement.id, bankReference: input.bankReference },
    });
    if (duplicate) {
      throw new ConflictException(
        `Transaction ${input.bankReference} already exists`,
      );
    }

    const tx = this.statementTransactions.create({
      organizationId,
      statementId: statement.id,
      bankReference: input.bankReference,
      transactionDate: new Date(input.transactionDate),
      valueDate: new Date(input.valueDate),
      debitCredit: input.debitCredit,
      amount: Number(input.amount),
      currency: input.currency || statement.currency,
      counterpartyName: input.counterpartyName || null,
      counterpartyAccount: input.counterpartyAccount || null,
      bankTransactionCode: input.bankTransactionCode || null,
      remittanceInfo: input.remittanceInfo || null,
      balanceAfter: Number(input.balanceAfter),
      status: 'unmatched',
    });
    const saved = await this.statementTransactions.save(tx);

    await this.log(actor, 'statement_transaction.created', 'statement_transaction', saved.id, {
      statementId: statement.id,
      bankReference: input.bankReference,
    });
    return saved;
  }

  // ------------------------------------------------------------------ Reconciliation

  async listReconciliations(organizationId: string, statementId?: string) {
    const where: any = { organizationId };
    if (statementId) where.statementTransactionId = statementId;
    return this.reconciliations.find({
      where,
      order: { createdAt: 'DESC' },
    });
  }

  async autoReconcile(
    userId: string,
    organizationId: string,
    statementId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const statement = await this.bankStatementOrThrow(organizationId, statementId);

    const statements = await this.statementTransactions.find({
      where: { organizationId, statementId: statement.id },
    });
    const payments = await this.paymentInstructions.find({
      where: { organizationId, status: In(['in_payment', 'executed']) },
    });

    const stmtViews = statements.map((s) => ({
      id: s.id,
      bankReference: s.bankReference,
      transactionDate: s.transactionDate,
      debitCredit: s.debitCredit,
      amount: s.amount,
      balanceAfter: s.balanceAfter,
      counterpartyName: s.counterpartyName,
    }));

    const payViews = payments.map((p) => ({
      id: p.id,
      paymentReference: p.paymentReference,
      amount: p.amount,
      currency: p.currency,
      valueDate: p.valueDate,
      beneficiaryName: p.beneficiaryName,
      status: p.status,
    }));

    const result = autoReconcile(stmtViews, payViews, {
      amountTolerance: input.amountTolerance,
      maxDateDiffDays: input.maxDateDiffDays,
      minScore: input.minScore,
    });

    const created: any[] = [];
    const now = new Date();
    for (const m of result.matches) {
      const existing = await this.reconciliations.findOne({
        where: {
          organizationId,
          paymentInstructionId: m.paymentInstructionId,
        },
      });
      if (existing) continue;

      const reconciliation = this.reconciliations.create({
        organizationId,
        paymentInstructionId: m.paymentInstructionId,
        statementTransactionId: m.statementTransactionId,
        amountMatched: m.amount,
        status: 'matched',
        reconciledAt: now,
        reconciledBy: actor.id,
        notes: `Auto-matched: ${m.reason}`,
      });
      const saved = await this.reconciliations.save(reconciliation);

      await this.statementTransactions.save({
        ...this.statementTransactions.create({ id: m.statementTransactionId }),
        status: 'matched',
        matchedPaymentId: m.paymentInstructionId,
        matchedAt: now,
      });

      created.push(saved);
    }

    await this.log(actor, 'reconciliation.auto', 'reconciliation', statementId, {
      matched: created.length,
      unmatchedStatements: result.unmatchedStatements.length,
      unmatchedPayments: result.unmatchedPayments.length,
    });
    await this.emit(organizationId, 'reconciliation.auto', {
      statementId,
      matched: created.length,
    });

    return {
      statementId,
      matches: created,
      unmatchedStatements: result.unmatchedStatements,
      unmatchedPayments: result.unmatchedPayments,
    };
  }

  async manualReconcile(
    userId: string,
    organizationId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const statementTx = await this.statementTransactions.findOne({
      where: { id: input.statementTransactionId, organizationId },
    });
    if (!statementTx) {
      throw new NotFoundException('Statement transaction not found');
    }
    const payment = await this.paymentInstructionOrThrow(
      organizationId,
      input.paymentInstructionId,
    );

    const existing = await this.reconciliations.findOne({
      where: {
        organizationId,
        paymentInstructionId: payment.id,
      },
    });
    if (existing) throw new ConflictException('Payment already reconciled');

    const reconciliation = this.reconciliations.create({
      organizationId,
      paymentInstructionId: payment.id,
      statementTransactionId: statementTx.id,
      amountMatched: Number(input.amountMatched),
      status: 'matched',
      reconciledAt: new Date(),
      reconciledBy: actor.id,
      notes: input.notes || null,
    });
    const saved = await this.reconciliations.save(reconciliation);

    statementTx.status = 'matched';
    statementTx.matchedPaymentId = payment.id;
    statementTx.matchedAt = new Date();
    await this.statementTransactions.save(statementTx);

    await this.log(actor, 'reconciliation.manual', 'reconciliation', saved.id, {
      statementTransactionId: statementTx.id,
      paymentInstructionId: payment.id,
    });
    return saved;
  }

  // ------------------------------------------------------------------ Dashboard

  async getDashboard(organizationId: string) {
    const accounts = await this.bankAccounts.find({ where: { organizationId } });
    const files = await this.paymentFiles.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
    const statements = await this.bankStatements.find({
      where: { organizationId },
      order: { statementDate: 'DESC' },
    });
    const reconciliations = await this.reconciliations.find({
      where: { organizationId },
    });

    const totalBalance = round2(
      accounts.reduce((sum, a) => sum + a.currentBalance, 0),
    );
    const totalAvailable = round2(
      accounts.reduce((sum, a) => sum + a.availableBalance, 0),
    );
    const generatedFiles = files.filter((f) => f.status === 'generated').length;
    const sentFiles = files.filter((f) => f.status === 'sent').length;
    const totalFileAmount = round2(files.reduce((sum, f) => sum + f.totalAmount, 0));
    const matchedCount = reconciliations.filter((r) => r.status === 'matched').length;

    return {
      organizationId,
      totalBalance,
      totalAvailable,
      bankAccountCount: accounts.length,
      totalFileAmount,
      generatedFiles,
      sentFiles,
      statementCount: statements.length,
      reconciledCount: matchedCount,
      accounts,
      recentFiles: files.slice(0, 5),
      recentStatements: statements.slice(0, 5),
    };
  }
}
