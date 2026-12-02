import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { ReconciliationMatch } from './entities/reconciliation-match.entity';
import {
  MATCH_TYPE,
  RECONCILIATION_STATUS,
} from './entities/reconciliation-match.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class AutomatedReconciliationService {
  private readonly logger = new Logger(AutomatedReconciliationService.name);

  constructor(
    @InjectRepository(ReconciliationMatch)
    private readonly matchRepo: Repository<ReconciliationMatch>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listMatches(orgId: string, filters: {
    status?: string;
    matchType?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.matchRepo
      .createQueryBuilder('m')
      .where('m.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('m.status = :status', { status: filters.status });
    }
    if (filters.matchType) {
      qb.andWhere('m.match_type = :matchType', {
        matchType: filters.matchType,
      });
    }
    const [matches, total] = await qb
      .orderBy('m.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      matches,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createMatch(actor: any, body: {
    statement_reference: string;
    bank_lines?: any[];
    erp_lines?: any[];
    statement_date?: string | null;
    bank_balance?: number;
    erp_balance?: number;
    notes?: string | null;
    metadata?: Record<string, unknown>;
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['statement_reference']);
    const statementRef = requireString(
      body.statement_reference,
      'statement_reference',
      { min: 1, max: 200 },
    );

    const existing = await this.matchRepo.findOne({
      where: {
        organization_id: orgId,
        statement_reference: statementRef,
      },
    });
    if (existing) {
      throw new BadRequestException(
        'A reconciliation with this statement reference already exists',
      );
    }

    const bankBalance = requireNumber(
      body.bank_balance,
      'bank_balance',
    ) || 0;
    const erpBalance = requireNumber(body.erp_balance, 'erp_balance') || 0;
    const difference = round2(bankBalance - erpBalance);

    const saved = await this.matchRepo.save(
      this.matchRepo.create({
        organization_id: orgId,
        statement_reference: statementRef,
        status: 'pending',
        match_type: 'auto',
        bank_balance: bankBalance,
        erp_balance: erpBalance,
        difference: difference,
        bank_lines: Array.isArray(body.bank_lines) ? body.bank_lines : [],
        erp_lines: Array.isArray(body.erp_lines) ? body.erp_lines : [],
        matched_pairs: [],
        unmatched_bank_lines: [],
        unmatched_erp_lines: [],
        rules_applied: [],
        confidence_score: 0,
        statement_date: body.statement_date || null,
        notes: body.notes || null,
        metadata: body.metadata || {},
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'reconciliation.create',
      resource_type: 'reconciliation_match',
      resource_id: saved.id,
      metadata: {
        statement_reference: saved.statement_reference,
        bank_balance: bankBalance,
        erp_balance: erpBalance,
        difference: difference,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'reconciliation.created', {
      match_id: saved.id,
      statement_reference: saved.statement_reference,
      bank_balance: bankBalance,
      erp_balance: erpBalance,
      difference: difference,
    });

    return saved;
  }

  async getMatch(orgId: string, id: string) {
    const match = await this.matchRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!match) throw new NotFoundException('Reconciliation match not found');
    return match;
  }

  async reconcile(
    orgId: string,
    id: string,
    actor: any,
    body: { auto_match?: boolean; confidence_threshold?: number },
  ) {
    const match = await this.matchRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!match) throw new NotFoundException('Reconciliation match not found');

    const confidenceThreshold = body.confidence_threshold !== undefined
      ? requireNumber(body.confidence_threshold, 'confidence_threshold', {
          min: 0,
          max: 100,
        }) || 80
      : 80;

    const bankLines = match.bank_lines || [];
    const erpLines = match.erp_lines || [];
    const matchedPairs: any[] = [];
    const unmatchedBank: any[] = [];
    const unmatchedERP: any[] = [];

    if (body.auto_match !== false) {
      for (const bankLine of bankLines) {
        const bestMatch = erpLines.find((erp) =>
          Math.abs(bankLine.amount - erp.amount) < 0.01 &&
          bankLine.reference === erp.reference,
        );
        if (bestMatch) {
          matchedPairs.push({
            bank_line_id: bankLine.line_id,
            erp_line_id: bestMatch.line_id,
            match_type: 'exact',
            confidence: 100,
            amount: bankLine.amount,
            matched_at: new Date().toISOString(),
          });
        } else {
          unmatchedBank.push(bankLine);
        }
      }
      for (const erpLine of erpLines) {
        const isMatched = matchedPairs.some(
          (p) => p.erp_line_id === erpLine.line_id,
        );
        if (!isMatched) {
          unmatchedERP.push(erpLine);
        }
      }
    } else {
      unmatchedBank.push(...bankLines);
      unmatchedERP.push(...erpLines);
    }

    const matchedCount = matchedPairs.length;
    const totalLines = bankLines.length + erpLines.length;
    const confidenceScore = totalLines > 0
      ? round2((matchedCount * 2 / totalLines) * 100)
      : 0;

    match.status = confidenceScore >= confidenceThreshold
      ? 'reconciled'
      : 'reviewed';
    match.match_type = 'auto';
    match.confidence_score = confidenceScore;
    match.matched_pairs = matchedPairs;
    match.unmatched_bank_lines = unmatchedBank;
    match.unmatched_erp_lines = unmatchedERP;
    match.version += 1;
    const saved = await this.matchRepo.save(match);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'reconciliation.reconcile',
      resource_type: 'reconciliation_match',
      resource_id: saved.id,
      metadata: {
        statement_reference: saved.statement_reference,
        matched_pairs: matchedCount,
        unmatched_bank: unmatchedBank.length,
        unmatched_erp: unmatchedERP.length,
        confidence_score: confidenceScore,
        status: saved.status,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'reconciliation.reconciled', {
      match_id: saved.id,
      statement_reference: saved.statement_reference,
      matched_pairs: matchedCount,
      confidence_score: confidenceScore,
      status: saved.status,
    });

    return saved;
  }

  async matchPair(
    orgId: string,
    matchId: string,
    actor: any,
    body: {
      bank_line_id: string;
      erp_line_id: string;
      match_type?: string;
      confidence?: number;
    },
  ) {
    const match = await this.matchRepo.findOne({
      where: { id: matchId, organization_id: orgId },
    });
    if (!match) throw new NotFoundException('Reconciliation match not found');

    requireFields(body, ['bank_line_id', 'erp_line_id']);

    const matchType = requireEnum(
      body.match_type || 'manual',
      'match_type',
      MATCH_TYPE,
    );
    const confidence = requireNumber(
      body.confidence,
      'confidence',
      { min: 0, max: 100 },
    ) || 100;

    const matchedPairs = match.matched_pairs || [];
    matchedPairs.push({
      bank_line_id: body.bank_line_id,
      erp_line_id: body.erp_line_id,
      match_type: matchType,
      confidence,
      matched_at: new Date().toISOString(),
      matched_by: actor.id,
    });

    match.matched_pairs = matchedPairs;
    match.match_type = matchType;
    match.confidence_score = round2(
      (matchedPairs.reduce((acc, p) => acc + p.confidence, 0) /
        matchedPairs.length) ||
        0,
    );
    match.version += 1;
    const saved = await this.matchRepo.save(match);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'reconciliation.match_pair',
      resource_type: 'reconciliation_match',
      resource_id: saved.id,
      metadata: {
        bank_line_id: body.bank_line_id,
        erp_line_id: body.erp_line_id,
        match_type: matchType,
        confidence: confidence,
      },
    });

    return saved;
  }

  async getSummary(orgId: string) {
    const matches = await this.matchRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<string, number> = {};
    const byMatchType: Record<string, number> = {};
    let totalDifference = 0;
    let totalConfidence = 0;
    let confidenceCount = 0;

    for (const m of matches) {
      byStatus[m.status] = (byStatus[m.status] || 0) + 1;
      byMatchType[m.match_type] = (byMatchType[m.match_type] || 0) + 1;
      totalDifference += m.difference;
      if (m.confidence_score > 0) {
        totalConfidence += m.confidence_score;
        confidenceCount++;
      }
    }

    return {
      total_matches: matches.length,
      reconciled_count: byStatus['reconciled'] || 0,
      pending_count: byStatus['pending'] || 0,
      reviewed_count: byStatus['reviewed'] || 0,
      disputed_count: byStatus['disputed'] || 0,
      total_difference: round2(totalDifference),
      average_confidence_score: confidenceCount > 0
        ? round2(totalConfidence / confidenceCount)
        : 0,
      matches_by_status: byStatus,
      matches_by_match_type: byMatchType,
    };
  }

  async getUnmatched(orgId: string) {
    const matches = await this.matchRepo.find({
      where: { organization_id: orgId },
    });

    const unmatchedBank: any[] = [];
    const unmatchedERP: any[] = [];

    for (const m of matches) {
      for (const line of m.unmatched_bank_lines || []) {
        unmatchedBank.push({
          reconciliation_id: m.id,
          statement_reference: m.statement_reference,
          ...line,
        });
      }
      for (const line of m.unmatched_erp_lines || []) {
        unmatchedERP.push({
          reconciliation_id: m.id,
          statement_reference: m.statement_reference,
          ...line,
        });
      }
    }

    return {
      unmatched_bank_lines: unmatchedBank,
      unmatched_erp_lines: unmatchedERP,
      total_unmatched_bank: unmatchedBank.length,
      total_unmatched_erp: unmatchedERP.length,
      generated_at: new Date().toISOString(),
    };
  }

  async archiveMatch(
    orgId: string,
    matchId: string,
    actor: any,
  ) {
    const match = await this.matchRepo.findOne({
      where: { id: matchId, organization_id: orgId },
    });
    if (!match) throw new NotFoundException('Reconciliation match not found');

    match.version += 1;
    const saved = await this.matchRepo.save(match);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'reconciliation.archive',
      resource_type: 'reconciliation_match',
      resource_id: saved.id,
      metadata: {
        statement_reference: saved.statement_reference,
      },
    });

    return saved;
  }
}
