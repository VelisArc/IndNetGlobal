import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { FinancialSnapshot } from './entities/financial-snapshot.entity';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class FinancialAnalyticsService {
  constructor(
    @InjectRepository(FinancialSnapshot)
    private readonly snapshotRepo: Repository<FinancialSnapshot>,
    private readonly auditService: AuditService,
  ) {}

  async createSnapshot(
    orgId: string,
    userId: string,
    dto: {
      period_type: string;
      period_start: Date;
      period_end: Date;
      total_revenue?: number;
      gross_revenue?: number;
      net_revenue?: number;
      total_expenses?: number;
      cogs?: number;
      operating_expenses?: number;
      tax_expense?: number;
      breakdown?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ) {
    const existing = await this.snapshotRepo.findOne({
      where: {
        organization_id: orgId,
        period_type: dto.period_type,
        period_start: dto.period_start,
      },
    });
    if (existing) throw new BadRequestException('Snapshot already exists for this period');

    const totalRevenue = Number(dto.total_revenue || 0);
    const cogs = Number(dto.cogs || 0);
    const operatingExpenses = Number(dto.operating_expenses || 0);
    const taxExpense = Number(dto.tax_expense || 0);
    const totalExpenses = Number(dto.total_expenses || 0);

    const grossProfit = totalRevenue - cogs;
    const operatingProfit = grossProfit - operatingExpenses;
    const netProfit = operatingProfit - taxExpense;
    const grossMargin = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;
    const netMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

    const snapshot = this.snapshotRepo.create({
      organization_id: orgId,
      period_type: dto.period_type,
      period_start: dto.period_start,
      period_end: dto.period_end,
      total_revenue: totalRevenue,
      gross_revenue: Number(dto.gross_revenue || totalRevenue),
      net_revenue: Number(dto.net_revenue || totalRevenue),
      total_expenses: totalExpenses,
      cogs,
      operating_expenses: operatingExpenses,
      tax_expense: taxExpense,
      gross_profit: grossProfit,
      operating_profit: operatingProfit,
      net_profit: netProfit,
      gross_margin_percent: Math.round(grossMargin * 100) / 100,
      net_margin_percent: Math.round(netMargin * 100) / 100,
      breakdown: dto.breakdown || {},
      metadata: dto.metadata || {},
    });

    const saved = await this.snapshotRepo.save(snapshot);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'financial.snapshot.created',
      resource_type: 'financial_snapshot',
      resource_id: saved.id,
      metadata: { period: saved.period_type, revenue: saved.total_revenue },
    });

    return saved;
  }

  async getSnapshots(orgId: string, query: { period_type?: string; start_date?: string; end_date?: string }) {
    const where: any = { organization_id: orgId };
    if (query.period_type) where.period_type = query.period_type;
    if (query.start_date || query.end_date) {
      where.period_start = Between(query.start_date || '1900-01-01', query.end_date || '2100-01-01');
    }

    return this.snapshotRepo.find({ where, order: { period_start: 'ASC' } });
  }

  async getFinancialDashboard(orgId: string) {
    const snapshots = await this.snapshotRepo.find({
      where: { organization_id: orgId },
      order: { period_start: 'DESC' },
    });

    if (snapshots.length === 0) {
      return {
        total_revenue: 0,
        total_expenses: 0,
        net_profit: 0,
        gross_margin_percent: 0,
        net_margin_percent: 0,
        cash_balance: 0,
        accounts_receivable: 0,
        accounts_payable: 0,
        trend: [],
      };
    }

    const latest = snapshots[0];
    const previous = snapshots[1];

    const revenueChange = previous
      ? ((Number(latest.total_revenue) - Number(previous.total_revenue)) / Number(previous.total_revenue)) * 100
      : 0;

    return {
      total_revenue: Number(latest.total_revenue),
      total_expenses: Number(latest.total_expenses),
      net_profit: Number(latest.net_profit),
      gross_profit: Number(latest.gross_profit),
      gross_margin_percent: Number(latest.gross_margin_percent),
      net_margin_percent: Number(latest.net_margin_percent),
      operating_cash_flow: Number(latest.operating_cash_flow),
      free_cash_flow: Number(latest.free_cash_flow),
      cash_balance: Number(latest.cash_balance),
      accounts_receivable: Number(latest.accounts_receivable),
      accounts_payable: Number(latest.accounts_payable),
      overdue_receivables: Number(latest.overdue_receivables),
      overdue_payables: Number(latest.overdue_payables),
      revenue_change_percent: Math.round(revenueChange * 100) / 100,
      period: {
        type: latest.period_type,
        start: latest.period_start,
        end: latest.period_end,
      },
      trend: snapshots.slice(0, 12).reverse().map((s) => ({
        period: s.period_start,
        revenue: Number(s.total_revenue),
        profit: Number(s.net_profit),
        expenses: Number(s.total_expenses),
      })),
    };
  }

  async getProfitabilityAnalysis(orgId: string) {
    const snapshots = await this.snapshotRepo.find({
      where: { organization_id: orgId },
      order: { period_start: 'ASC' },
    });

    const analysis = {
      total_periods: snapshots.length,
      profitable_periods: snapshots.filter((s) => Number(s.net_profit) > 0).length,
      loss_periods: snapshots.filter((s) => Number(s.net_profit) < 0).length,
      avg_net_margin: 0,
      avg_gross_margin: 0,
      best_period: null,
      worst_period: null,
    };

    if (snapshots.length > 0) {
      analysis.avg_net_margin = snapshots.reduce((a, b) => a + Number(b.net_margin_percent), 0) / snapshots.length;
      analysis.avg_gross_margin = snapshots.reduce((a, b) => a + Number(b.gross_margin_percent), 0) / snapshots.length;

      const sorted = [...snapshots].sort((a, b) => Number(b.net_profit) - Number(a.net_profit));
      analysis.best_period = sorted[0];
      analysis.worst_period = sorted[sorted.length - 1];
    }

    return analysis;
  }
}