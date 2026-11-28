import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { Payment, PaymentType, PaymentMethod, PaymentStatus } from '../entities/payment.entity';
import { Invoice } from '../entities/invoice.entity';
import { InvoiceStatus } from '../entities/invoice.entity';
import { BankAccount } from '../entities/bank-account.entity';
import { Account, AccountSubType } from '../entities/account.entity';
import { FinancialTransaction, TransactionType, TransactionStatus, TransactionSource } from '../entities/financial-transaction.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CreatePaymentDto, UpdatePaymentDto, PaymentQueryDto, ProcessPaymentDto, RefundPaymentDto, CancelPaymentDto } from '../dto';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
}

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(private readonly db: DataSource) {}

  private org(actor: Actor): string {
    if (!actor.organization_id) {
      throw new ForbiddenException('A workspace is required');
    }
    return actor.organization_id;
  }

  private base(actor: Actor, manager: EntityManager = this.db.manager): SelectQueryBuilder<Payment> {
    return manager
      .getRepository(Payment)
      .createQueryBuilder('payment')
      .where('payment.organization_id = :org', { org: this.org(actor) });
  }

  private async getPayment(actor: Actor, id: string, manager: EntityManager = this.db.manager): Promise<Payment> {
    const payment = await this.base(actor, manager)
      .andWhere('payment.id = :id', { id })
      .getOne();

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    return payment;
  }

  async list(actor: Actor, query: PaymentQueryDto) {
    const qb = this.base(actor);

    if (query.type) qb.andWhere('payment.type = :type', { type: query.type });
    if (query.method) qb.andWhere('payment.method = :method', { method: query.method });
    if (query.status) qb.andWhere('payment.status = :status', { status: query.status });
    if (query.start_date) qb.andWhere('payment.payment_date >= :start_date', { start_date: query.start_date });
    if (query.end_date) qb.andWhere('payment.payment_date <= :end_date', { end_date: query.end_date });
    if (query.customer_id) qb.andWhere('payment.customer_id = :customer_id', { customer_id: query.customer_id });
    if (query.vendor_id) qb.andWhere('payment.vendor_id = :vendor_id', { vendor_id: query.vendor_id });
    if (query.invoice_id) qb.andWhere('payment.invoice_id = :invoice_id', { invoice_id: query.invoice_id });
    if (query.bank_account_id) qb.andWhere('payment.bank_account_id = :bank_account_id', { bank_account_id: query.bank_account_id });
    if (query.search?.trim()) {
      qb.andWhere(
        '(LOWER(payment.payment_number) LIKE :search OR LOWER(payment.reference_number) LIKE :search OR LOWER(payment.customer_name) LIKE :search OR LOWER(payment.vendor_name) LIKE :search)',
        { search: `%${query.search.trim().toLowerCase()}%` },
      );
    }

    const [items, total] = await qb
      .leftJoinAndSelect('payment.invoice', 'invoice')
      .leftJoinAndSelect('payment.bank_account', 'bank_account')
      .leftJoinAndSelect('payment.created_by', 'creator')
      .leftJoinAndSelect('payment.approved_by', 'approver')
      .orderBy('payment.payment_date', 'DESC')
      .addOrderBy('payment.id', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.ceil(total / query.limit),
    };
  }

  async detail(actor: Actor, id: string) {
    const payment = await this.getPayment(actor, id);

    const transactions = await this.db
      .getRepository(FinancialTransaction)
      .createQueryBuilder('txn')
      .leftJoinAndSelect('txn.account', 'account')
      .where('txn.payment_id = :id AND txn.organization_id = :org', { id, org: this.org(actor) })
      .orderBy('txn.type', 'DESC')
      .addOrderBy('txn.id', 'ASC')
      .getMany();

    const refunds = await this.db
      .getRepository(Payment)
      .createQueryBuilder('refund')
      .where('refund.parent_payment_id = :id AND refund.organization_id = :org', { id, org: this.org(actor) })
      .orderBy('refund.payment_date', 'DESC')
      .getMany();

    return {
      ...payment,
      transactions,
      refunds,
    };
  }

  private async generatePaymentNumber(actor: Actor, manager: EntityManager, type: PaymentType): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = type === PaymentType.RECEIVED ? `RCP-${year}-` : `PAY-${year}-`;

    const lastPayment = await manager
      .getRepository(Payment)
      .createQueryBuilder('p')
      .where('p.organization_id = :org', { org: this.org(actor) })
      .andWhere('p.type = :type', { type })
      .andWhere('p.payment_number LIKE :prefix', { prefix: `${prefix}%` })
      .orderBy('p.payment_number', 'DESC')
      .getOne();

    let sequence = 1;
    if (lastPayment) {
      const lastSeq = parseInt(lastPayment.payment_number.replace(prefix, ''), 10);
      if (!isNaN(lastSeq)) {
        sequence = lastSeq + 1;
      }
    }

    return `${prefix}${sequence.toString().padStart(6, '0')}`;
  }

  async create(actor: Actor, dto: CreatePaymentDto) {
    return this.db.transaction(async (manager) => {
      const paymentNumber = await this.generatePaymentNumber(actor, manager, dto.type);

      // Validate invoice if provided
      let invoice: Invoice | null = null;
      if (dto.invoice_id) {
        invoice = await manager.getRepository(Invoice).findOne({
          where: { id: dto.invoice_id, organization_id: this.org(actor) },
        });
        if (!invoice) {
          throw new NotFoundException('Invoice not found');
        }
      }

      // Validate bank account if provided
      if (dto.bank_account_id) {
        const bankAccount = await manager.getRepository(BankAccount).findOne({
          where: { id: dto.bank_account_id, organization_id: this.org(actor) },
        });
        if (!bankAccount) {
          throw new NotFoundException('Bank account not found');
        }
        if (!bankAccount.is_active) {
          throw new BadRequestException('Bank account is not active');
        }
        if (dto.type === PaymentType.RECEIVED && !bankAccount.allow_receipts) {
          throw new BadRequestException('Bank account does not allow receipts');
        }
        if (dto.type === PaymentType.PAID && !bankAccount.allow_payments) {
          throw new BadRequestException('Bank account does not allow payments');
        }
      }

      const baseAmount = dto.currency !== 'USD' ? dto.amount * (dto.exchange_rate || 1) : dto.amount;
      const baseFeeAmount = dto.fee_amount ? dto.fee_amount * (dto.exchange_rate || 1) : 0;
      const netAmount = dto.amount - (dto.fee_amount || 0);
      const baseNetAmount = baseAmount - baseFeeAmount;

      const payment = manager.getRepository(Payment).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        payment_number: paymentNumber,
        type: dto.type,
        method: dto.method,
        status: PaymentStatus.PENDING,
        payment_date: new Date(dto.payment_date),
        currency: dto.currency || 'USD',
        exchange_rate: dto.exchange_rate || 1,
        amount: dto.amount,
        base_amount: baseAmount,
        fee_amount: dto.fee_amount || 0,
        base_fee_amount: baseFeeAmount,
        net_amount: netAmount,
        base_net_amount: baseNetAmount,
        description: dto.description || '',
        memo: dto.memo || '',
        customer_id: dto.customer_id || null,
        customer_name: dto.customer_name || '',
        vendor_id: dto.vendor_id || null,
        vendor_name: dto.vendor_name || '',
        invoice_id: dto.invoice_id || null,
        bank_account_id: dto.bank_account_id || null,
        check_number: dto.check_number || '',
        check_date: dto.check_date ? new Date(dto.check_date) : null,
        transaction_id: dto.transaction_id || '',
        authorization_code: dto.authorization_code || '',
        gateway_reference: dto.gateway_reference || '',
        gateway_name: dto.gateway_name || '',
      });

      const savedPayment = await manager.getRepository(Payment).save(payment);

      // If linked to invoice, update invoice status
      if (invoice) {
        await this.applyPaymentToInvoice(manager, invoice, savedPayment, actor);
      }

      return this.getPayment(actor, savedPayment.id, manager);
    });
  }

  private async applyPaymentToInvoice(
    manager: EntityManager,
    invoice: Invoice,
    payment: Payment,
    actor: Actor
  ) {
    const paymentAmount = payment.type === PaymentType.RECEIVED ? payment.net_amount : -payment.net_amount;
    const basePaymentAmount = payment.type === PaymentType.RECEIVED ? payment.base_net_amount : -payment.base_net_amount;

    invoice.amount_paid = Number(invoice.amount_paid) + paymentAmount;
    invoice.base_amount_paid = Number(invoice.base_amount_paid) + basePaymentAmount;
    invoice.amount_due = Number(invoice.total_amount) - invoice.amount_paid;
    invoice.base_amount_due = Number(invoice.base_total_amount) - invoice.base_amount_paid;

    if (invoice.amount_due <= 0.01) {
      invoice.status = InvoiceStatus.PAID;
      invoice.paid_date = new Date();
    } else if (invoice.amount_paid > 0) {
      invoice.status = InvoiceStatus.PARTIAL;
    }

    await manager.getRepository(Invoice).save(invoice);
  }

  async update(actor: Actor, id: string, dto: UpdatePaymentDto) {
    return this.db.transaction(async (manager) => {
      const payment = await this.getPayment(actor, id, manager);

      if (payment.status !== PaymentStatus.PENDING) {
        throw new BadRequestException('Can only update pending payments');
      }

      if (dto.payment_date) payment.payment_date = new Date(dto.payment_date);
      if (dto.currency) payment.currency = dto.currency;
      if (dto.exchange_rate) payment.exchange_rate = dto.exchange_rate;
      if (dto.fee_amount !== undefined) payment.fee_amount = dto.fee_amount;
      if (dto.description !== undefined) payment.description = dto.description || '';
      if (dto.memo !== undefined) payment.memo = dto.memo || '';
      if (dto.check_number !== undefined) payment.check_number = dto.check_number;
      if (dto.check_date) payment.check_date = new Date(dto.check_date);
      if (dto.transaction_id !== undefined) payment.transaction_id = dto.transaction_id;
      if (dto.authorization_code !== undefined) payment.authorization_code = dto.authorization_code;

      // Recalculate base amounts if currency or exchange rate changed
      if (dto.currency || dto.exchange_rate || dto.fee_amount !== undefined) {
        const currency = dto.currency || payment.currency;
        const exchangeRate = dto.exchange_rate || payment.exchange_rate;
        const feeAmount = dto.fee_amount !== undefined ? dto.fee_amount : payment.fee_amount;

        payment.base_amount = currency !== 'USD' ? payment.amount * exchangeRate : payment.amount;
        payment.base_fee_amount = currency !== 'USD' ? feeAmount * exchangeRate : feeAmount;
        payment.net_amount = payment.amount - feeAmount;
        payment.base_net_amount = payment.base_amount - payment.base_fee_amount;
      }

      return manager.getRepository(Payment).save(payment);
    });
  }

  async process(actor: Actor, id: string, dto: ProcessPaymentDto) {
    return this.db.transaction(async (manager) => {
      const payment = await this.getPayment(actor, id, manager);

      if (payment.status !== PaymentStatus.PENDING) {
        throw new BadRequestException('Can only process pending payments');
      }

      // Update payment with gateway info
      if (dto.transaction_id) payment.transaction_id = dto.transaction_id;
      if (dto.authorization_code) payment.authorization_code = dto.authorization_code;
      if (dto.gateway_reference) payment.gateway_reference = dto.gateway_reference;
      if (dto.gateway_name) payment.gateway_name = dto.gateway_name;
      if (dto.fee_amount !== undefined) {
        payment.fee_amount = dto.fee_amount;
        const exchangeRate = payment.exchange_rate || 1;
        payment.base_fee_amount = payment.currency !== 'USD' ? dto.fee_amount * exchangeRate : dto.fee_amount;
        payment.net_amount = payment.amount - dto.fee_amount;
        payment.base_net_amount = payment.base_amount - payment.base_fee_amount;
      }

      payment.status = PaymentStatus.COMPLETED;
      payment.processed_by_id = actor.id;
      payment.processed_at = new Date();

      const savedPayment = await manager.getRepository(Payment).save(payment);

      // Create financial transactions
      await this.createPaymentTransactions(manager, savedPayment, actor);

      // If linked to invoice, update invoice
      if (payment.invoice_id) {
        const invoice = await manager.getRepository(Invoice).findOne({
          where: { id: payment.invoice_id, organization_id: this.org(actor) },
        });
        if (invoice) {
          await this.applyPaymentToInvoice(manager, invoice, savedPayment, actor);
        }
      }

      // Update bank account balance
      if (payment.bank_account_id) {
        const bankAccount = await manager.getRepository(BankAccount).findOne({
          where: { id: payment.bank_account_id, organization_id: this.org(actor) },
        });
        if (bankAccount) {
          const amount = payment.type === PaymentType.RECEIVED ? payment.net_amount : -payment.net_amount;
          bankAccount.current_balance = Number(bankAccount.current_balance) + amount;
          bankAccount.ledger_balance = Number(bankAccount.ledger_balance) + amount;
          await manager.getRepository(BankAccount).save(bankAccount);
        }
      }

      return this.getPayment(actor, savedPayment.id, manager);
    });
  }

  private async createPaymentTransactions(
    manager: EntityManager,
    payment: Payment,
    actor: Actor
  ) {
    const transactions = [];

    // Determine accounts based on payment type
    let debitAccount: Account;
    let creditAccount: Account;

    if (payment.type === PaymentType.RECEIVED) {
      // Debit: Bank/Cash account, Credit: Accounts Receivable
      if (payment.bank_account_id) {
        const bankAccount = await manager.getRepository(BankAccount).findOne({
          where: { id: payment.bank_account_id },
          relations: ['gl_account'],
        });
        if (bankAccount?.gl_account) {
          debitAccount = bankAccount.gl_account;
        }
      }
      // Default to cash account
      if (!debitAccount) {
        debitAccount = await manager.getRepository(Account).findOne({
          where: { organization_id: this.org(actor), sub_type: AccountSubType.CASH, is_active: true },
        });
      }

      creditAccount = await manager.getRepository(Account).findOne({
        where: { organization_id: this.org(actor), sub_type: AccountSubType.ACCOUNTS_RECEIVABLE, is_active: true },
      });
    } else {
      // Debit: Accounts Payable, Credit: Bank/Cash account
      debitAccount = await manager.getRepository(Account).findOne({
        where: { organization_id: this.org(actor), sub_type: AccountSubType.ACCOUNTS_PAYABLE, is_active: true },
      });

      if (payment.bank_account_id) {
        const bankAccount = await manager.getRepository(BankAccount).findOne({
          where: { id: payment.bank_account_id },
          relations: ['gl_account'],
        });
        if (bankAccount?.gl_account) {
          creditAccount = bankAccount.gl_account;
        }
      }
      if (!creditAccount) {
        creditAccount = await manager.getRepository(Account).findOne({
        where: { organization_id: this.org(actor), sub_type: AccountSubType.CASH, is_active: true },
        });
      }
    }

    if (!debitAccount || !creditAccount) {
      this.logger.warn(`Could not find required accounts for payment ${payment.id}`);
      return;
    }

    // Create debit transaction
    transactions.push(
      manager.getRepository(FinancialTransaction).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        reference_number: `${payment.payment_number}-001`,
        transaction_date: payment.payment_date,
        posting_date: payment.processed_at,
        type: TransactionType.DEBIT,
        amount: payment.net_amount,
        base_amount: payment.base_net_amount,
        currency: payment.currency,
        exchange_rate: payment.exchange_rate,
        description: `Payment ${payment.payment_number}: ${payment.description}`,
        status: TransactionStatus.POSTED,
        source: TransactionSource.PAYMENT,
        source_id: payment.id,
        account_id: debitAccount.id,
        payment_id: payment.id,
        posted_by_id: actor.id,
        posted_at: new Date(),
      })
    );

    // Create credit transaction
    transactions.push(
      manager.getRepository(FinancialTransaction).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        reference_number: `${payment.payment_number}-002`,
        transaction_date: payment.payment_date,
        posting_date: payment.processed_at,
        type: TransactionType.CREDIT,
        amount: payment.net_amount,
        base_amount: payment.base_net_amount,
        currency: payment.currency,
        exchange_rate: payment.exchange_rate,
        description: `Payment ${payment.payment_number}: ${payment.description}`,
        status: TransactionStatus.POSTED,
        source: TransactionSource.PAYMENT,
        source_id: payment.id,
        account_id: creditAccount.id,
        payment_id: payment.id,
        posted_by_id: actor.id,
        posted_at: new Date(),
      })
    );

    await manager.getRepository(FinancialTransaction).save(transactions);

    // Update account balances
    for (const txn of transactions) {
      const account = await manager.getRepository(Account).findOne({
        where: { id: txn.account_id, organization_id: this.org(actor) },
      });
      if (account) {
        const signedAmount = txn.type === TransactionType.DEBIT ? Number(txn.amount) : -Number(txn.amount);
        account.current_balance = Number(account.current_balance) + signedAmount;
        await manager.getRepository(Account).save(account);
      }
    }
  }

  async refund(actor: Actor, id: string, dto: RefundPaymentDto) {
    return this.db.transaction(async (manager) => {
      const payment = await this.getPayment(actor, id, manager);

      if (payment.status !== PaymentStatus.COMPLETED) {
        throw new BadRequestException('Can only refund completed payments');
      }

      if (dto.amount > payment.net_amount) {
        throw new BadRequestException('Refund amount cannot exceed payment amount');
      }

      // Check if already partially refunded
      const existingRefunds = await manager.getRepository(Payment).find({
        where: { parent_payment_id: id, organization_id: this.org(actor) },
      });
      const totalRefunded = existingRefunds.reduce((sum, r) => sum + Number(r.amount), 0);
      if (totalRefunded + dto.amount > payment.net_amount) {
        throw new BadRequestException('Total refunds would exceed payment amount');
      }

      const refundNumber = await this.generatePaymentNumber(actor, manager, PaymentType.REFUND);

      const refund = manager.getRepository(Payment).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        payment_number: refundNumber,
        type: PaymentType.REFUND,
        method: payment.method,
        status: PaymentStatus.COMPLETED,
        payment_date: new Date(),
        currency: payment.currency,
        exchange_rate: payment.exchange_rate,
        amount: dto.amount,
        base_amount: dto.amount * (payment.exchange_rate || 1),
        fee_amount: 0,
        base_fee_amount: 0,
        net_amount: dto.amount,
        base_net_amount: dto.amount * (payment.exchange_rate || 1),
        description: `Refund for ${payment.payment_number}: ${dto.reason}`,
        memo: dto.reason,
        customer_id: payment.customer_id,
        customer_name: payment.customer_name,
        vendor_id: payment.vendor_id,
        vendor_name: payment.vendor_name,
        invoice_id: payment.invoice_id,
        bank_account_id: payment.bank_account_id,
        parent_payment_id: payment.id,
        transaction_id: dto.refund_transaction_id,
        processed_by_id: actor.id,
        processed_at: new Date(),
      });

      const savedRefund = await manager.getRepository(Payment).save(refund);

      // Create refund transactions (reverse of original)
      await this.createRefundTransactions(manager, payment, savedRefund, actor);

      // Update original payment status
      if (totalRefunded + dto.amount >= payment.net_amount - 0.01) {
        payment.status = PaymentStatus.REFUNDED;
      } else {
        payment.status = PaymentStatus.PARTIALLY_REFUNDED;
      }
      await manager.getRepository(Payment).save(payment);

      // Update invoice if linked
      if (payment.invoice_id) {
        const invoice = await manager.getRepository(Invoice).findOne({
          where: { id: payment.invoice_id, organization_id: this.org(actor) },
        });
        if (invoice) {
          invoice.amount_paid = Number(invoice.amount_paid) - dto.amount;
          invoice.base_amount_paid = Number(invoice.base_amount_paid) - (dto.amount * (payment.exchange_rate || 1));
          invoice.amount_due = Number(invoice.total_amount) - invoice.amount_paid;
          invoice.base_amount_due = Number(invoice.base_total_amount) - invoice.base_amount_paid;

          if (invoice.amount_paid <= 0.01) {
            invoice.status = InvoiceStatus.SENT;
            invoice.paid_date = null;
          } else {
            invoice.status = InvoiceStatus.PARTIAL;
          }

          await manager.getRepository(Invoice).save(invoice);
        }
      }

      // Update bank account balance
      if (payment.bank_account_id) {
        const bankAccount = await manager.getRepository(BankAccount).findOne({
          where: { id: payment.bank_account_id, organization_id: this.org(actor) },
        });
        if (bankAccount) {
          const amount = payment.type === PaymentType.RECEIVED ? -dto.amount : dto.amount;
          bankAccount.current_balance = Number(bankAccount.current_balance) + amount;
          bankAccount.ledger_balance = Number(bankAccount.ledger_balance) + amount;
          await manager.getRepository(BankAccount).save(bankAccount);
        }
      }

      return this.getPayment(actor, savedRefund.id, manager);
    });
  }

  private async createRefundTransactions(
    manager: EntityManager,
    originalPayment: Payment,
    refund: Payment,
    actor: Actor
  ) {
    // Find the original transactions
    const originalTransactions = await manager.getRepository(FinancialTransaction).find({
      where: { payment_id: originalPayment.id, organization_id: this.org(actor) },
    });

    const refundTransactions = originalTransactions.map((txn, index) => {
      const reversedType = txn.type === TransactionType.DEBIT ? TransactionType.CREDIT : TransactionType.DEBIT;
      const refundRatio = refund.amount / originalPayment.net_amount;

      return manager.getRepository(FinancialTransaction).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        reference_number: `${refund.payment_number}-${(index + 1).toString().padStart(3, '0')}`,
        transaction_date: new Date(),
        posting_date: new Date(),
        type: reversedType,
        amount: Number(txn.amount) * refundRatio,
        base_amount: Number(txn.base_amount) * refundRatio,
        currency: txn.currency,
        exchange_rate: txn.exchange_rate,
        description: `Refund: ${txn.description}`,
        status: TransactionStatus.POSTED,
        source: TransactionSource.PAYMENT,
        source_id: refund.id,
        account_id: txn.account_id,
        payment_id: refund.id,
        posted_by_id: actor.id,
        posted_at: new Date(),
      });
    });

    await manager.getRepository(FinancialTransaction).save(refundTransactions);

    // Reverse account balances
    for (const txn of refundTransactions) {
      const account = await manager.getRepository(Account).findOne({
        where: { id: txn.account_id, organization_id: this.org(actor) },
      });
      if (account) {
        const signedAmount = txn.type === TransactionType.DEBIT ? Number(txn.amount) : -Number(txn.amount);
        account.current_balance = Number(account.current_balance) + signedAmount;
        await manager.getRepository(Account).save(account);
      }
    }
  }

  async cancel(actor: Actor, id: string, dto: CancelPaymentDto) {
    return this.db.transaction(async (manager) => {
      const payment = await this.getPayment(actor, id, manager);

      if (payment.status === PaymentStatus.COMPLETED) {
        throw new BadRequestException('Cannot cancel a completed payment. Process a refund instead.');
      }

      if (payment.status === PaymentStatus.CANCELLED) {
        throw new BadRequestException('Payment is already cancelled');
      }

      payment.status = PaymentStatus.CANCELLED;
      payment.cancelled_by_id = actor.id;
      payment.cancelled_at = new Date();
      payment.cancellation_reason = dto.cancellation_reason;

      return manager.getRepository(Payment).save(payment);
    });
  }

  async delete(actor: Actor, id: string) {
    return this.db.transaction(async (manager) => {
      const payment = await this.getPayment(actor, id, manager);

      if (payment.status !== PaymentStatus.PENDING) {
        throw new BadRequestException('Can only delete pending payments');
      }

      await manager.getRepository(Payment).remove(payment);

      return { success: true };
    });
  }
}
