import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalDate,
  optionalUuid,
  requireDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { BankStatement, BANK_STATEMENT_STATUS, BankStatementStatus } from './entities/bank-statement.entity';
import { BankTransaction, BANK_TRANSACTION_TYPE, BankTransactionType, BANK_TRANSACTION_STATUS, BankTransactionStatus } from './entities/bank-transaction.entity';
import { ReconciliationMatch, ReconMatchType } from './entities/reconciliation-match.entity';
import { ReconciliationRule, RECON_RULE_ACTION, RECON_RULE_MATCH_TYPE, ReconRuleAction, ReconRuleMatchType } from './entities/reconciliation-rule.entity';
import { ReconciliationSession, RECON_SESSION_STATUS, ReconSessionStatus } from './entities/reconciliation-session.entity';

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

@Injectable()
export class BankReconciliationService {
  constructor(
    @InjectRepository(BankStatement)
    private readonly statementRepo: Repository<BankStatement>,
    @InjectRepository(BankTransaction)
    private readonly transactionRepo: Repository<BankTransaction>,
    @InjectRepository(ReconciliationRule)
    private readonly ruleRepo: Repository<ReconciliationRule>,
    @InjectRepository(ReconciliationMatch)
    private readonly matchRepo: Repository<ReconciliationMatch>,
    @InjectRepository(ReconciliationSession)
    private readonly sessionRepo: Repository<ReconciliationSession>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ========================================================================
  // Statements
  // ========================================================================

  async getSummary(orgId: string) {
    const [statements, transactions, rules, sessions] = await Promise.all([
      this.statementRepo.find({ where: { organization_id: orgId } }),
      this.transactionRepo.find({ where: { organization_id: orgId } }),
      this.ruleRepo.find({ where: { organization_id: orgId } }),
      this.sessionRepo.find({ where: { organization_id: orgId } }),
    ]);

    const totalAmount = round2(
      transactions.reduce((s, t) => s + Number(t.amount || 0), 0),
    );
    const matched = transactions.filter((t) => t.status === 'matched').length;
    const partial = transactions.filter((t) => t.status === 'matched_partial').length;
    const unreconciled = transactions.filter(
      (t) => t.status === 'unreconciled',
    ).length;

    return {
      total_statements: statements.length,
      imported_statements: statements.filter(
        (s) => s.status === 'imported',
      ).length,
      reconciled_statements: statements.filter(
        (s) => s.status === 'reconciled',
      ).length,
      total_transactions: transactions.length,
      total_amount: totalAmount,
      matched_transactions: matched,
      partial_matches: partial,
      unreconciled_transactions: unreconciled,
      total_rules: rules.length,
      enabled_rules: rules.filter((r) => r.is_enabled).length,
      total_sessions: sessions.length,
      completed_sessions: sessions.filter(
        (s) => s.status === 'completed',
      ).length,
    };
  }

  async listStatements(orgId: string) {
    return this.statementRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async getStatementDetail(orgId: string, id: string) {
    const statement = await this.statementRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!statement) throw new NotFoundException('Bank statement not found');
    const transactions = await this.transactionRepo.find({
      where: { bank_statement_id: id, organization_id: orgId },
      order: { transaction_date: 'ASC', created_at: 'ASC' },
    });
    return { statement, transactions };
  }

  async importStatement(
    actor: any,
    body: {
      reference: string;
      account_number: string;
      currency?: string;
      statement_date: string;
      from_date?: string;
      to_date?: string;
      opening_balance?: number;
      closing_balance?: number;
      transactions: Array<{
        transaction_ref: string;
        transaction_date: string;
        type: 'credit' | 'debit';
        amount: number;
        description: string;
        counterparty_name?: string;
        counterparty_account?: string;
        cheque_number?: string;
        utr_number?: string;
      }>;
    },
  ): Promise<BankStatement> {
    const orgId = actor.organization_id;
    requireFields(body, ['reference', 'account_number', 'statement_date', 'transactions']);

    const reference = requireString(body.reference, 'reference', {
      min: 2,
      max: 60,
    })!;
    const accountNumber = requireString(
      body.account_number,
      'account_number',
      { min: 4, max: 40 },
    )!;

    const existing = await this.statementRepo.findOne({
      where: { organization_id: orgId, reference },
    });
    if (existing) {
      throw new ConflictException(
        `Bank statement reference ${reference} already imported`,
      );
    }

    const statementDate = optionalDate(body.statement_date, 'statement_date')
      ? requireDate(body.statement_date, 'statement_date').toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    const fromDate = optionalDate(body.from_date, 'from_date')
      ? requireDate(body.from_date, 'from_date').toISOString().slice(0, 10)
      : null;
    const toDate = optionalDate(body.to_date, 'to_date')
      ? requireDate(body.to_date, 'to_date').toISOString().slice(0, 10)
      : null;

    const openingBalance = requireNumber(
      body.opening_balance ?? 0,
      'opening_balance',
    )!;
    const closingBalance = requireNumber(
      body.closing_balance ?? 0,
      'closing_balance',
    )!;

    if (!Array.isArray(body.transactions) || body.transactions.length === 0) {
      throw new BadRequestException('At least one transaction is required');
    }

    const transactions = body.transactions.slice(0, 10000).map((t, i) => {
      const txRef = requireString(t?.transaction_ref, `transactions[${i}].transaction_ref`, {
        min: 1,
        max: 30,
      })!;
      const txDate = optionalDate(t?.transaction_date, `transactions[${i}].transaction_date`)
        ? requireDate(t.transaction_date, `transactions[${i}].transaction_date`).toISOString().slice(0, 10)
        : statementDate;
      const type: BankTransactionType =
        t?.type && BANK_TRANSACTION_TYPE.includes(t.type) ? t.type : 'credit';
      requireEnum(t?.type ?? type, `transactions[${i}].type`, BANK_TRANSACTION_TYPE);
      const amount = requireNumber(t?.amount, `transactions[${i}].amount`, {
        min: 0.01,
        required: true,
      })!;
      const description = String(t?.description || '').trim().slice(0, 500);
      return {
        organization_id: orgId,
        transaction_ref: txRef,
        transaction_date: txDate,
        type,
        amount: round2(amount),
        description,
        counterparty_name: String(t?.counterparty_name || '').trim().slice(0, 200),
        counterparty_account: String(t?.counterparty_account || '').trim().slice(0, 50),
        cheque_number: String(t?.cheque_number || '').trim().slice(0, 40),
        utr_number: String(t?.utr_number || '').trim().slice(0, 40),
        status: 'unreconciled' as const,
        raw_record: t,
        match_confidence: 0,
        match_reason: '',
      };
    });

    const totalAmount = round2(
      transactions.reduce((s, t) => s + Number(t.amount), 0),
    );

    const savedStatement = await this.statementRepo.save(
      this.statementRepo.create({
        organization_id: orgId,
        reference,
        account_number: accountNumber,
        currency: String(body.currency || 'INR').trim().toUpperCase().slice(0, 10),
        statement_date: statementDate,
        from_date: fromDate,
        to_date: toDate,
        opening_balance: round2(openingBalance),
        closing_balance: round2(closingBalance),
        status: 'imported',
        file_metadata: { imported_at: new Date().toISOString() },
        transaction_count: transactions.length,
        reconciliation_summary: {},
        uploaded_by: actor.id || 'system',
        imported_at: new Date(),
      }),
    );

    const savedTransactions = await this.transactionRepo.save(
      transactions.map((t) =>
        this.transactionRepo.create({ ...t, bank_statement_id: savedStatement.id }),
      ),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'bank_reconciliation.statement_import',
      resource_type: 'bank_statement',
      resource_id: savedStatement.id,
      metadata: {
        reference,
        account_number: accountNumber,
        transaction_count: transactions.length,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'bank_reconciliation.statement_imported', {
      statement_id: savedStatement.id,
      reference,
      transaction_count: transactions.length,
      total_amount: totalAmount,
    });

    return { ...savedStatement, transactions: savedTransactions } as unknown as BankStatement;
  }

  // ========================================================================
  // Reconciliation rules
  // ========================================================================

  async listRules(orgId: string) {
    return this.ruleRepo.find({
      where: { organization_id: orgId },
      order: { priority: 'DESC', created_at: 'ASC' },
    });
  }

  async createRule(
    actor: any,
    body: {
      rule_name: string;
      description?: string;
      match_type: ReconRuleMatchType;
      match_config?: Record<string, unknown>;
      action?: ReconRuleAction;
      amount_tolerance?: number;
      priority?: number;
    },
  ): Promise<ReconciliationRule> {
    const orgId = actor.organization_id;
    requireFields(body, ['rule_name', 'match_type']);
    const ruleName = requireString(body.rule_name, 'rule_name', {
      min: 2,
      max: 120,
    })!;
    requireEnum(body.match_type, 'match_type', RECON_RULE_MATCH_TYPE);

    const action: ReconRuleAction =
      body.action && RECON_RULE_ACTION.includes(body.action)
        ? body.action
        : 'auto_match';
    requireEnum(body.action ?? action, 'action', RECON_RULE_ACTION);

    const amountTolerance = requireNumber(
      body.amount_tolerance ?? 0,
      'amount_tolerance',
      { min: 0 },
    )!;
    const priority = requireNumber(body.priority ?? 0, 'priority', {
      min: 0,
    })!;

    const existing = await this.ruleRepo.findOne({
      where: { organization_id: orgId, rule_name: ruleName },
    });
    if (existing) {
      throw new ConflictException(`Rule ${ruleName} already exists`);
    }

    const saved = await this.ruleRepo.save(
      this.ruleRepo.create({
        organization_id: orgId,
        rule_name: ruleName,
        description: String(body.description || '').trim().slice(0, 1000),
        match_type: action === 'ignore' ? 'exact_amount' : body.match_type,
        match_config: body.match_config || {},
        action,
        amount_tolerance: round2(amountTolerance),
        priority,
        is_enabled: true,
        match_count: 0,
        created_by: actor.id || 'system',
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'bank_reconciliation.rule_create',
      resource_type: 'reconciliation_rule',
      resource_id: saved.id,
      metadata: { rule_name: saved.rule_name, match_type: saved.match_type },
    });

    return saved;
  }

  // ========================================================================
  // Auto-reconciliation using rules
  // ========================================================================

  async autoReconcile(actor: any, statementId: string) {
    const orgId = actor.organization_id;
    const statement = await this.statementRepo.findOne({
      where: { id: statementId, organization_id: orgId },
    });
    if (!statement) throw new NotFoundException('Bank statement not found');

    const rules = await this.ruleRepo.find({
      where: { organization_id: orgId, is_enabled: true },
      order: { priority: 'DESC', created_at: 'ASC' },
    });
    if (rules.length === 0) {
      throw new BadRequestException('No enabled reconciliation rules found');
    }

    const unreconciled = await this.transactionRepo.find({
      where: {
        bank_statement_id: statementId,
        organization_id: orgId,
        status: 'unreconciled',
      },
      order: { transaction_date: 'ASC' },
    });

    const session = await this.sessionRepo.save(
      this.sessionRepo.create({
        organization_id: orgId,
        bank_statement_id: statementId,
        status: 'matching',
        statement_opening_balance: statement.opening_balance,
        statement_closing_balance: statement.closing_balance,
        total_transactions: unreconciled.length,
        matched_transactions: 0,
        matched_amount: 0,
        unmatched_amount: round2(
          unreconciled.reduce((s, t) => s + Number(t.amount), 0),
        ),
        summary: {},
        started_by: actor.id || 'system',
      }),
    );

    let matchedCount = 0;
    let matchedAmount = 0;

    for (const tx of unreconciled) {
      let matched = false;
      for (const rule of rules) {
        if (this.ruleMatches(tx, rule)) {
          const confidence = rule.action === 'auto_match' ? 100 : 80;
          await this.matchRepo.save(
            this.matchRepo.create({
              organization_id: orgId,
              reconciliation_session_id: session.id,
              bank_transaction_id: tx.id,
              matched_document_id: 'unknown',
              matched_document_type: 'unknown',
              matched_document_number: 'auto-matched',
              matched_amount: tx.amount,
              match_type: 'rule_based' as ReconMatchType,
              match_confidence: confidence,
              match_reason: `Matched by rule: ${rule.rule_name}`,
              matched_by: actor.id || 'system',
              matched_at: new Date(),
            }),
          );
          tx.status = 'matched';
          tx.matched_amount = tx.amount;
          tx.matched_at = new Date();
          tx.match_reason = `Rule: ${rule.rule_name}`;
          tx.match_confidence = confidence;
          await this.transactionRepo.save(tx);
          matchedCount++;
          matchedAmount = round2(matchedAmount + Number(tx.amount));
          rule.match_count = (rule.match_count || 0) + 1;
          matched = true;
          break;
        }
      }
      if (!matched) {
        tx.status = 'unreconciled';
        await this.transactionRepo.save(tx);
      }
    }

    for (const rule of rules) {
      await this.ruleRepo.save(rule);
    }

    statement.status = 'reconciled';
    statement.reconciliation_summary = {
      matched_transactions: matchedCount,
      matched_amount: matchedAmount,
      unmatched_transactions: unreconciled.length - matchedCount,
      unmatched_amount: round2(
        unreconciled.reduce(
          (s, t) => s + (t.status === 'matched' ? 0 : Number(t.amount)),
          0,
        ),
      ),
    };
    await this.statementRepo.save(statement);

    session.status = 'completed';
    session.matched_transactions = matchedCount;
    session.matched_amount = matchedAmount;
    session.unmatched_amount = round2(
      unreconciled.reduce(
        (s, t) => s + (t.status === 'matched' ? 0 : Number(t.amount)),
        0,
      ),
    );
    session.completed_at = new Date();
    await this.sessionRepo.save(session);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'bank_reconciliation.auto_reconcile',
      resource_type: 'reconciliation_session',
      resource_id: session.id,
      metadata: {
        statement_id: statementId,
        matched_transactions: matchedCount,
        matched_amount: matchedAmount,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'bank_reconciliation.session_completed', {
      session_id: session.id,
      statement_id: statementId,
      matched_transactions: matchedCount,
      matched_amount: matchedAmount,
    });

    return { session, matched_transactions: matchedCount, matched_amount: matchedAmount };
  }

  private ruleMatches(tx: BankTransaction, rule: ReconciliationRule): boolean {
    const config = rule.match_config || {};
    const amount = Number(tx.amount);
    const desc = String(tx.description || '').toLowerCase();
    const cparty = String(tx.counterparty_name || '').toLowerCase();
    const utr = String(tx.utr_number || '').toLowerCase();
    const cheque = String(tx.cheque_number || '').toLowerCase();

    switch (rule.match_type) {
      case 'exact_amount': {
        const target = Number(config.amount ?? 0);
        return target > 0 && Math.abs(amount - target) < 0.005;
      }
      case 'amount_tolerance': {
        const target = Number(config.amount ?? 0);
        const tol = Number(rule.amount_tolerance ?? 0);
        return target > 0 && Math.abs(amount - target) <= tol;
      }
      case 'utr': {
        const target = String(config.utr_number || '').toLowerCase();
        return target.length > 0 && utr === target;
      }
      case 'cheque': {
        const target = String(config.cheque_number || '').toLowerCase();
        return target.length > 0 && cheque === target;
      }
      case 'counterparty_name': {
        const target = String(config.counterparty_name || '').toLowerCase();
        return target.length > 0 && cparty.includes(target);
      }
      case 'reference_contains': {
        const target = String(config.reference || '').toLowerCase();
        return target.length > 0 && desc.includes(target);
      }
      case 'date_range': {
        // `match_config` is free-form JSON, so every value is `unknown`
        // until it is narrowed. Only a parseable date is honoured; a
        // malformed bound is ignored rather than silently matching nothing.
        const fromRaw = config.from_date;
        const toRaw = config.to_date;
        const from =
          typeof fromRaw === 'string' || typeof fromRaw === 'number'
            ? new Date(fromRaw)
            : null;
        const to =
          typeof toRaw === 'string' || typeof toRaw === 'number'
            ? new Date(toRaw)
            : null;
        const txDate = new Date(tx.transaction_date);
        if (from && !Number.isNaN(from.getTime()) && txDate < from) {
          return false;
        }
        if (to && !Number.isNaN(to.getTime()) && txDate > to) return false;
        return true;
      }
      default:
        return false;
    }
  }

  // ========================================================================
  // Manual match
  // ========================================================================

  async manualMatch(
    actor: any,
    body: {
      bank_transaction_id: string;
      matched_document_id: string;
      matched_document_type: string;
      matched_document_number: string;
      matched_amount: number;
      match_reason?: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, [
      'bank_transaction_id',
      'matched_document_id',
      'matched_document_type',
      'matched_document_number',
      'matched_amount',
    ]);
    const matchedAmount = requireNumber(body.matched_amount, 'matched_amount', {
      min: 0.01,
    })!;

    const tx = await this.transactionRepo.findOne({
      where: {
        id: body.bank_transaction_id,
        organization_id: orgId,
      },
    });
    if (!tx) throw new NotFoundException('Bank transaction not found');
    if (tx.status === 'matched') {
      throw new ConflictException('Transaction is already matched');
    }

    const match = await this.matchRepo.save(
      this.matchRepo.create({
        organization_id: orgId,
        reconciliation_session_id: 'manual',
        bank_transaction_id: tx.id,
        matched_document_id: body.matched_document_id,
        matched_document_type: body.matched_document_type,
        matched_document_number: body.matched_document_number,
        matched_amount: round2(matchedAmount),
        match_type: 'manual' as ReconMatchType,
        match_confidence: 100,
        match_reason: String(body.match_reason || 'Manual match').trim().slice(0, 500),
        matched_by: actor.id || 'system',
        matched_at: new Date(),
      }),
    );

    tx.status = 'matched';
    tx.matched_amount = round2(matchedAmount);
    tx.matched_at = new Date();
    tx.match_reason = String(body.match_reason || 'Manual match').trim().slice(0, 500);
    tx.match_confidence = 100;
    await this.transactionRepo.save(tx);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'bank_reconciliation.manual_match',
      resource_type: 'reconciliation_match',
      resource_id: match.id,
      metadata: {
        bank_transaction_id: tx.id,
        matched_document_id: body.matched_document_id,
        matched_amount: matchedAmount,
      },
    });

    return { match, transaction: tx };
  }

  // ========================================================================
  // Reconciliation report
  // ========================================================================

  async getReconciliationReport(orgId: string, statementId?: string) {
    const where: any = { organization_id: orgId };
    if (statementId) where.bank_statement_id = statementId;

    const transactions = await this.transactionRepo.find({ where, order: { transaction_date: 'ASC' } });
    const matches = await this.matchRepo.find({ where: { organization_id: orgId } });

    const matchedTxIds = new Set(matches.map((m) => m.bank_transaction_id));
    const matched = transactions.filter((t) => matchedTxIds.has(t.id));
    const unmatched = transactions.filter((t) => !matchedTxIds.has(t.id));

    const matchedAmount = round2(
      matched.reduce((s, t) => s + Number(t.matched_amount || t.amount), 0),
    );
    const unmatchedAmount = round2(
      unmatched.reduce((s, t) => s + Number(t.amount), 0),
    );

    return {
      statement_id: statementId || null,
      total_transactions: transactions.length,
      matched_transactions: matched.length,
      unmatched_transactions: unmatched.length,
      matched_amount: matchedAmount,
      unmatched_amount: unmatchedAmount,
      reconciliation_rate: transactions.length
        ? round2((matched.length / transactions.length) * 100)
        : 0,
      matched,
      unmatched,
      matches,
    };
  }
}
