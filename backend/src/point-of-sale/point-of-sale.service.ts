import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { PosTerminal, PosTerminalStatus, PosTerminalType } from './entities/pos-terminal.entity';
import { PosTransaction, PosTransactionStatus, PosPaymentMethod } from './entities/pos-transaction.entity';
import { PosTransactionLine } from './entities/pos-transaction-line.entity';
import {
  CreatePosTerminalDto,
  UpdatePosTerminalDto,
  ListPosTerminalsQuery,
  PosTransactionLineInput,
  CreatePosTransactionDto,
  CompletePosTransactionDto,
  VoidPosTransactionDto,
  PosStats,
  TerminalStats,
} from './dto';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';

@Injectable()
export class PointOfSaleService {
  private readonly logger = new Logger(PointOfSaleService.name);

  constructor(
    @InjectRepository(PosTerminal)
    private readonly terminalRepo: Repository<PosTerminal>,
    @InjectRepository(PosTransaction)
    private readonly transactionRepo: Repository<PosTransaction>,
    @InjectRepository(PosTransactionLine)
    private readonly lineRepo: Repository<PosTransactionLine>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== TERMINALS ====================

  async createTerminal(
    organizationId: string,
    userId: string,
    data: CreatePosTerminalDto,
  ): Promise<PosTerminal> {
    const existing = await this.terminalRepo.findOne({
      where: { terminalCode: data.terminalCode, organizationId },
    });
    if (existing) {
      throw new ConflictException('A terminal with this code already exists');
    }

    const terminal = this.terminalRepo.create({
      ...data,
      organizationId,
      createdById: userId,
      status: data.status ?? 'active',
    });

    const saved = await this.terminalRepo.save(terminal);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'pos_terminal.create',
      entityType: 'pos_terminals',
      entityId: saved.id,
      metadata: { terminalCode: saved.terminalCode, name: saved.name, type: saved.type },
    });

    this.eventEmitter.emit('pos.terminal.created', {
      organizationId,
      terminalId: saved.id,
      terminalCode: saved.terminalCode,
    });

    return saved;
  }

  async listTerminals(
    organizationId: string,
    query: ListPosTerminalsQuery,
  ): Promise<PosTerminal[]> {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 50, 100);
    const skip = (page - 1) * limit;

    const all = await this.terminalRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });

    let filtered = all;
    if (query.search) {
      const s = query.search.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.name.toLowerCase().includes(s) ||
          t.terminalCode.toLowerCase().includes(s) ||
          (t.location?.toLowerCase().includes(s) ?? false) ||
          (t.storeName?.toLowerCase().includes(s) ?? false),
      );
    }
    if (query.status) filtered = filtered.filter((t) => t.status === query.status);
    if (query.type) filtered = filtered.filter((t) => t.type === query.type);

    const start = skip;
    const end = start + limit;
    return filtered.slice(start, end);
  }

  async getTerminal(id: string, organizationId: string): Promise<PosTerminal> {
    const terminal = await this.terminalRepo.findOne({ where: { id, organizationId } });
    if (!terminal) throw new NotFoundException('POS terminal not found');
    return terminal;
  }

  async updateTerminal(
    id: string,
    organizationId: string,
    userId: string,
    data: UpdatePosTerminalDto,
  ): Promise<PosTerminal> {
    const terminal = await this.getTerminal(id, organizationId);
    Object.assign(terminal, data);
    const saved = await this.terminalRepo.save(terminal);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'pos_terminal.update',
      entityType: 'pos_terminals',
      entityId: saved.id,
      metadata: { terminalCode: saved.terminalCode, status: saved.status },
    });

    this.eventEmitter.emit('pos.terminal.updated', {
      organizationId,
      terminalId: saved.id,
    });

    return saved;
  }

  async deleteTerminal(id: string, organizationId: string): Promise<void> {
    const terminal = await this.getTerminal(id, organizationId);

    const activeTxns = await this.transactionRepo.count({
      where: { terminalId: id, organizationId, status: In(['draft', 'completed']) },
    });
    if (activeTxns > 0) {
      throw new BadRequestException(
        'Cannot delete a terminal that has draft or completed transactions',
      );
    }

    await this.terminalRepo.remove(terminal);

    await this.auditService.log({
      organizationId,
      userId: undefined,
      action: 'pos_terminal.delete',
      entityType: 'pos_terminals',
      entityId: terminal.id,
      metadata: { terminalCode: terminal.terminalCode },
    });

    this.eventEmitter.emit('pos.terminal.deleted', {
      organizationId,
      terminalId: terminal.id,
    });
  }

  async heartbeat(terminalId: string, organizationId: string): Promise<PosTerminal> {
    const terminal = await this.getTerminal(terminalId, organizationId);
    terminal.lastHeartbeat = new Date();
    const saved = await this.terminalRepo.save(terminal);
    return saved;
  }

  // ==================== TRANSACTIONS ====================

  async createTransaction(
    organizationId: string,
    userId: string,
    data: CreatePosTransactionDto,
  ): Promise<PosTransaction> {
    const terminal = await this.terminalRepo.findOne({
      where: { id: data.terminalId, organizationId },
    });
    if (!terminal) throw new NotFoundException('POS terminal not found');
    if (terminal.status !== 'active') {
      throw new BadRequestException('Terminal is not active');
    }

    const transactionNumber = `POS-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    let subtotal = 0;
    let taxAmount = 0;
    let discountAmount = 0;

    const lines = data.lines.map((line) => {
      const lineTaxRate = line.taxRate ?? 0;
      const lineDiscount = line.discountAmount ?? 0;
      const lineSubtotal = Number(line.quantity) * Number(line.unitPrice);
      const lineTax = Math.round((lineSubtotal * lineTaxRate) / 100 * 100) / 100;
      const lineTotal = lineSubtotal + lineTax - lineDiscount;
      subtotal += lineSubtotal;
      taxAmount += lineTax;
      discountAmount += lineDiscount;
      return {
        ...line,
        lineTotal,
        taxRate: lineTaxRate,
        taxAmount,
      };
    });

    // Recompute tax per line properly (above used cumulative taxAmount by mistake)
    subtotal = 0;
    taxAmount = 0;
    discountAmount = 0;
    const processedLines = data.lines.map((line) => {
      const lineTaxRate = line.taxRate ?? 0;
      const lineDiscount = line.discountAmount ?? 0;
      const lineSubtotal = Number(line.quantity) * Number(line.unitPrice);
      const lineTax = Math.round((lineSubtotal * lineTaxRate) / 100 * 100) / 100;
      const lineTotal = lineSubtotal + lineTax - lineDiscount;
      subtotal += lineSubtotal;
      taxAmount += lineTax;
      discountAmount += lineDiscount;
      return {
        productSku: line.productSku,
        productName: line.productName,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        lineTotal,
        taxRate: lineTaxRate,
        taxAmount: lineTax,
        discountAmount: lineDiscount,
      };
    });

    const total = subtotal + taxAmount - discountAmount;
    const amountTendered = Number(data.amountTendered);
    const changeDue = Math.max(0, amountTendered - total);

    const transaction = this.transactionRepo.create({
      organizationId,
      transactionNumber,
      terminalId: data.terminalId,
      cashierId: userId,
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      status: 'draft',
      subtotal,
      taxAmount,
      discountAmount,
      total,
      amountTendered,
      changeDue,
      paymentMethod: data.paymentMethod,
      transactionDate: data.transactionDate ? new Date(data.transactionDate) : new Date(),
      notes: data.notes,
      createdById: userId,
    });

    const saved = await this.transactionRepo.save(transaction);

    const lineEntities = processedLines.map((line) =>
      this.lineRepo.create({
        transactionId: saved.id,
        ...line,
      }),
    );
    await this.lineRepo.save(lineEntities);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'pos_transaction.create',
      entityType: 'pos_transactions',
      entityId: saved.id,
      metadata: { transactionNumber: saved.transactionNumber, total: saved.total },
    });

    this.eventEmitter.emit('pos.transaction.created', {
      organizationId,
      transactionId: saved.id,
      transactionNumber: saved.transactionNumber,
      terminalId: saved.terminalId,
      total: saved.total,
    });

    return { ...saved, lines: lineEntities } as any;
  }

  async completeTransaction(
    id: string,
    organizationId: string,
    userId: string,
    data: CompletePosTransactionDto,
  ): Promise<PosTransaction> {
    const transaction = await this.transactionRepo.findOne({
      where: { id, organizationId },
    });
    if (!transaction) throw new NotFoundException('Transaction not found');
    if (transaction.status !== 'draft') {
      throw new BadRequestException('Only draft transactions can be completed');
    }

    transaction.status = 'completed';
    transaction.receiptNumber = data.receiptNumber ?? `R-${transaction.transactionNumber}`;
    const saved = await this.transactionRepo.save(transaction);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'pos_transaction.complete',
      entityType: 'pos_transactions',
      entityId: saved.id,
      metadata: { transactionNumber: saved.transactionNumber, receiptNumber: saved.receiptNumber },
    });

    this.eventEmitter.emit('pos.transaction.completed', {
      organizationId,
      transactionId: saved.id,
      transactionNumber: saved.transactionNumber,
      total: saved.total,
    });

    return saved;
  }

  async voidTransaction(
    id: string,
    organizationId: string,
    userId: string,
    data: VoidPosTransactionDto,
  ): Promise<PosTransaction> {
    const transaction = await this.transactionRepo.findOne({
      where: { id, organizationId },
    });
    if (!transaction) throw new NotFoundException('Transaction not found');
    if (transaction.status === 'voided') {
      throw new BadRequestException('Transaction is already voided');
    }
    if (transaction.status === 'refunded') {
      throw new BadRequestException('Cannot void a refunded transaction');
    }

    transaction.status = 'voided';
    transaction.voidedAt = new Date();
    transaction.voidReason = data.voidReason;
    const saved = await this.transactionRepo.save(transaction);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'pos_transaction.void',
      entityType: 'pos_transactions',
      entityId: saved.id,
      metadata: { transactionNumber: saved.transactionNumber, voidReason: saved.voidReason },
    });

    this.eventEmitter.emit('pos.transaction.voided', {
      organizationId,
      transactionId: saved.id,
      transactionNumber: saved.transactionNumber,
    });

    return saved;
  }

  async listTransactions(organizationId: string): Promise<PosTransaction[]> {
    return this.transactionRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async getTransaction(id: string, organizationId: string): Promise<PosTransaction> {
    const transaction = await this.transactionRepo.findOne({
      where: { id, organizationId },
    });
    if (!transaction) throw new NotFoundException('Transaction not found');
    const lines = await this.lineRepo.find({ where: { transactionId: id } });
    return { ...transaction, lines } as any;
  }

  // ==================== STATS ====================

  async getStats(organizationId: string): Promise<PosStats> {
    const terminals = await this.terminalRepo.find({ where: { organizationId } });
    const transactions = await this.transactionRepo.find({ where: { organizationId } });

    const totalTerminals = terminals.length;
    const activeTerminals = terminals.filter((t) => t.status === 'active').length;
    const totalTransactions = transactions.length;
    const completedTransactions = transactions.filter((t) => t.status === 'completed').length;

    let totalRevenue = 0;
    let totalTax = 0;
    let totalDiscount = 0;
    let todayRevenue = 0;
    const byStatus: Record<string, number> = {};
    const byPaymentMethod: Record<string, number> = {};

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (const t of transactions) {
      byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;
      byPaymentMethod[t.paymentMethod] = (byPaymentMethod[t.paymentMethod] ?? 0) + 1;
      if (t.status === 'completed') {
        totalRevenue += Number(t.total);
        totalTax += Number(t.taxAmount);
        totalDiscount += Number(t.discountAmount);
        if (t.transactionDate >= today) {
          todayRevenue += Number(t.total);
        }
      }
    }

    return {
      totalTerminals,
      activeTerminals,
      totalTransactions,
      completedTransactions,
      totalRevenue,
      totalTax,
      totalDiscount,
      byStatus,
      byPaymentMethod,
      todayRevenue,
    };
  }

  async getTerminalStats(organizationId: string): Promise<TerminalStats[]> {
    const terminals = await this.terminalRepo.find({ where: { organizationId } });
    const transactions = await this.transactionRepo.find({ where: { organizationId } });

    const stats: TerminalStats[] = [];
    for (const t of terminals) {
      const txns = transactions.filter((tx) => tx.terminalId === t.id);
      const completed = txns.filter((tx) => tx.status === 'completed');
      const totalRevenue = completed.reduce((acc, tx) => acc + Number(tx.total), 0);
      const lastTxn = txns.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
      stats.push({
        terminalId: t.id,
        terminalCode: t.terminalCode,
        terminalName: t.name,
        transactionCount: txns.length,
        totalRevenue,
        lastTransactionAt: lastTxn?.createdAt,
      });
    }
    return stats;
  }
}
