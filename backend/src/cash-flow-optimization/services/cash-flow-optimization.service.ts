import {
  Injectable,
  Logger,
  OnModuleInit,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThan, MoreThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  CashFlowForecast,
  WorkingCapitalOptimization,
  PaymentSchedule,
  CashPosition,
  FinancingOptimization,
  CashFlowScenario,
} from '../entities/cash-flow-optimization.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Invoice } from '../../payment/entities';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/services/notification.service';
import { MLAnalyticsService } from '../../ml-analytics/services/ml-analytics.service';
import { PaymentModule } from '../../payment/payment.module';

export interface CashFlowForecastRequest {
  horizon_days: number;
  forecastType: 'daily' | 'weekly' | 'monthly' | 'quarterly';
  scenarioId?: string;
}

export interface PaymentOptimizationRequest {
  supplierIds?: string[];
  invoiceIds?: string[];
  optimizationGoal: 'maximize_dpo' | 'capture_discounts' | 'smooth_cashflow' | 'balance';
}

export interface WorkingCapitalAnalysisRequest {
  period: 'monthly' | 'quarterly' | 'annual';
}

@Injectable()
export class CashFlowOptimizationService implements OnModuleInit {
  private readonly logger = new Logger(CashFlowOptimizationService.name);

  constructor(
    @InjectRepository(CashFlowForecast)
    private readonly forecastRepo: Repository<CashFlowForecast>,
    @InjectRepository(WorkingCapitalOptimization)
    private readonly wcapRepo: Repository<WorkingCapitalOptimization>,
    @InjectRepository(PaymentSchedule)
    private readonly paymentScheduleRepo: Repository<PaymentSchedule>,
    @InjectRepository(CashPosition)
    private readonly cashPositionRepo: Repository<CashPosition>,
    @InjectRepository(FinancingOptimization)
    private readonly financingRepo: Repository<FinancingOptimization>,
    @InjectRepository(CashFlowScenario)
    private readonly scenarioRepo: Repository<CashFlowScenario>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => MLAnalyticsService))
    private readonly mlService: MLAnalyticsService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    this.logger.log('Cash Flow Optimization Service initialized');
  }

  // ==================== CASH FLOW FORECASTING ====================

  async generateCashFlowForecast(
    organizationId: string,
    userId: string,
    request: CashFlowForecastRequest,
  ): Promise<CashFlowForecast[]> {
    // Get historical cash flow data
    const historicalData = await this.getHistoricalCashFlow(organizationId, 12);

    // Get current cash position
    const currentPosition = await this.getCurrentCashPosition(organizationId);

    // Get pending payables and receivables
    const [payables, receivables] = await Promise.all([
      this.getPendingPayables(organizationId),
      this.getPendingReceivables(organizationId),
    ]);

    const forecasts: CashFlowForecast[] = [];

    for (let i = 1; i <= request.horizon_days; i += this.getStepDays(request.forecastType)) {
      const forecastDate = new Date();
      forecastDate.setDate(forecastDate.getDate() + i);

      try {
        // Use ML model for forecasting
        const prediction = await this.mlService.predict({
          modelId: 'cash-flow-forecasting',
          entityType: 'organization',
          entityId: organizationId,
          features: this.prepareForecastFeatures(historicalData, payables, receivables, i),
        }, organizationId);

        const forecast = this.forecastRepo.create({
          organization_id: organizationId,
          forecast_date: forecastDate,
          forecast_type: request.forecastType,
          horizon_days: i,
          predicted_inflow: prediction.prediction.predicted_inflow || 0,
          predicted_outflow: prediction.prediction.predicted_outflow || 0,
          net_cash_flow: (prediction.prediction.predicted_inflow || 0) - (prediction.prediction.predicted_outflow || 0),
          opening_balance: currentPosition.available_balance,
          predicted_closing_balance: currentPosition.available_balance + (prediction.prediction.predicted_inflow || 0) - (prediction.prediction.predicted_outflow || 0),
          confidence_interval_lower: prediction.prediction.confidence_interval_lower || 0,
          confidence_interval_upper: prediction.prediction.confidence_interval_upper || 0,
          confidence_score: prediction.confidence * 100,
          model_version: 'v1.0',
          inflow_breakdown: prediction.prediction.inflow_breakdown || {},
          outflow_breakdown: prediction.prediction.outflow_breakdown || {},
          scenario_analysis: prediction.prediction.scenario_analysis || {},
          key_drivers: prediction.prediction.key_drivers || [],
          created_by: userId,
        });

        forecasts.push(forecast);
      } catch (error) {
        // Fallback to statistical forecast
        this.logger.warn('ML forecast failed, using statistical fallback', error);
        const fallback: Partial<CashFlowForecast> = this.statisticalForecast(
          historicalData,
          payables,
          receivables,
          i,
          currentPosition.available_balance,
        );
        
        forecasts.push(this.forecastRepo.create({
          organization_id: organizationId,
          forecast_date: forecastDate,
          forecast_type: request.forecastType,
          horizon_days: i,
          ...fallback,
          model_version: 'statistical-fallback',
          created_by: userId,
        }));
      }
    }

    return this.forecastRepo.save(forecasts);
  }

  async getCashFlowForecasts(
    organizationId: string,
    forecastType?: string,
    days = 30,
  ): Promise<CashFlowForecast[]> {
    const query = this.forecastRepo
      .createQueryBuilder('forecast')
      .where('forecast.organization_id = :organizationId', { organizationId })
      .andWhere('forecast.forecast_date >= :today', { today: new Date() });

    if (forecastType) {
      query.andWhere('forecast.forecast_type = :forecastType', { forecastType });
    }

    return query.orderBy('forecast.forecast_date', 'ASC').limit(days).getMany();
  }

  // ==================== WORKING CAPITAL OPTIMIZATION ====================

  async analyzeWorkingCapital(
    organizationId: string,
    userId: string,
    request: WorkingCapitalAnalysisRequest,
  ): Promise<WorkingCapitalOptimization> {
    // Calculate current metrics
    const currentMetrics = await this.calculateCurrentMetrics(organizationId);

    // Get industry benchmarks
    const benchmarks = await this.getIndustryBenchmarks(organizationId);

    // Calculate gaps
    const gapAnalysis = this.calculateGaps(currentMetrics, benchmarks);

    // Generate recommendations
    const recommendations = await this.generateWCapRecommendations(organizationId, currentMetrics, benchmarks, gapAnalysis);

    // Analyze payables optimization
    const payablesOptimization = await this.analyzePayablesOptimization(organizationId);

    // Analyze receivables optimization
    const receivablesOptimization = await this.analyzeReceivablesOptimization(organizationId);

    // Analyze inventory optimization
    const inventoryOptimization = await this.analyzeInventoryOptimization(organizationId);

    const analysis = this.wcapRepo.create({
      organization_id: organizationId,
      analysis_date: new Date(),
      analysis_period: request.period,
      current_metrics: currentMetrics,
      target_metrics: this.calculateTargets(currentMetrics, benchmarks),
      benchmarks,
      gap_analysis: gapAnalysis,
      recommendations,
      payables_optimization: payablesOptimization,
      receivables_optimization: receivablesOptimization,
      inventory_optimization: inventoryOptimization,
    });

    return this.wcapRepo.save(analysis);
  }

  async getWorkingCapitalHistory(
    organizationId: string,
    months = 12,
  ): Promise<WorkingCapitalOptimization[]> {
    const since = new Date();
    since.setMonth(since.getMonth() - months);

    return this.wcapRepo
      .createQueryBuilder('wcap')
      .where('wcap.organization_id = :organizationId', { organizationId })
      .andWhere('wcap.analysis_date >= :since', { since })
      .orderBy('wcap.analysis_date', 'DESC')
      .getMany();
  }

  // ==================== PAYMENT SCHEDULING ====================

  async optimizePaymentSchedule(
    organizationId: string,
    userId: string,
    request: PaymentOptimizationRequest,
  ): Promise<PaymentSchedule[]> {
    // Get pending invoices
    const invoices = await this.getPendingInvoices(organizationId, request.supplierIds, request.invoiceIds);

    const schedules: PaymentSchedule[] = [];

    for (const invoice of invoices) {
      const schedule = this.calculateOptimalPaymentDate(invoice, request.optimizationGoal);
      
      const paymentSchedule = this.paymentScheduleRepo.create({
        organization_id: organizationId,
        supplier_id: invoice.supplier_id,
        supplier_name: invoice.supplier_name,
        invoice_id: invoice.id,
        invoice_number: invoice.invoice_number,
        invoice_date: invoice.invoice_date,
        due_date: invoice.due_date,
        amount: Number(invoice.amount_remaining || invoice.total_amount),
        currency: invoice.currency || 'INR',
        scheduled_date: schedule.date,
        schedule_type: schedule.type,
        optimization: {
          original_due_date: invoice.due_date,
          days_shifted: schedule.daysShifted,
          discount_captured: schedule.discountCaptured,
          discount_pct: schedule.discountPct,
          cash_flow_impact: schedule.cashFlowImpact,
          reason: schedule.reason,
        },
        status: 'scheduled',
        payment_details: {
          method: 'bank_transfer',
          reference: '',
          bank_account_id: '',
          fees: 0,
          net_amount: Number(invoice.amount_remaining || invoice.total_amount),
        },
        created_by: userId,
      });

      schedules.push(paymentSchedule);
    }

    return this.paymentScheduleRepo.save(schedules);
  }

  async getPaymentSchedule(
    organizationId: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<PaymentSchedule[]> {
    const query = this.paymentScheduleRepo
      .createQueryBuilder('ps')
      .where('ps.organization_id = :organizationId', { organizationId });

    if (startDate) query.andWhere('ps.scheduled_date >= :startDate', { startDate });
    if (endDate) query.andWhere('ps.scheduled_date <= :endDate', { endDate });

    return query.orderBy('ps.scheduled_date', 'ASC').getMany();
  }

  async executePaymentSchedule(
    scheduleId: string,
    organizationId: string,
    userId: string,
    paymentDetails: Partial<PaymentSchedule['payment_details']>,
  ): Promise<PaymentSchedule> {
    const schedule = await this.paymentScheduleRepo.findOne({
      where: { id: scheduleId, organization_id: organizationId },
    });
    if (!schedule) throw new Error('Payment schedule not found');

    schedule.status = 'paid';
    schedule.paid_date = new Date();
    schedule.payment_details = { ...schedule.payment_details, ...paymentDetails };

    return this.paymentScheduleRepo.save(schedule);
  }

  // ==================== CASH POSITION ====================

  async updateCashPosition(
    organizationId: string,
    data: Partial<CashPosition>,
  ): Promise<CashPosition> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let position = await this.cashPositionRepo.findOne({
      where: { organization_id: organizationId, date: today, account_id: data.account_id },
    });

    if (!position) {
      position = this.cashPositionRepo.create({
        organization_id: organizationId,
        date: today,
        ...data,
      });
    } else {
      Object.assign(position, data);
    }

    return this.cashPositionRepo.save(position);
  }

  async getCashPosition(
    organizationId: string,
    date?: Date,
  ): Promise<CashPosition[]> {
    const targetDate = date || new Date();
    targetDate.setHours(0, 0, 0, 0);

    return this.cashPositionRepo.find({
      where: { organization_id: organizationId, date: targetDate },
      order: { account_name: 'ASC' },
    });
  }

  async getConsolidatedCashPosition(organizationId: string): Promise<any> {
    const positions = await this.cashPositionRepo.find({
      where: { organization_id: organizationId },
      order: { date: 'DESC' },
    });

    // Get latest position per account
    const latestByAccount = new Map<string, CashPosition>();
    for (const pos of positions) {
      if (!latestByAccount.has(pos.account_id)) {
        latestByAccount.set(pos.account_id, pos);
      }
    }

    const accounts = Array.from(latestByAccount.values());
    const totalBalance = accounts.reduce((sum, a) => sum + Number(a.closing_balance), 0);
    const availableBalance = accounts.reduce((sum, a) => sum + Number(a.available_balance), 0);

    return {
      accounts,
      total_balance: totalBalance,
      available_balance: availableBalance,
      currency: 'INR',
      as_of: new Date(),
    };
  }

  // ==================== FINANCING OPTIMIZATION ====================

  async analyzeFinancingOptimization(
    organizationId: string,
    userId: string,
  ): Promise<FinancingOptimization> {
    // Get current debt facilities
    const facilities = await this.getCurrentFacilities(organizationId);

    // Calculate current debt metrics
    const currentDebt = this.calculateCurrentDebtMetrics(facilities);

    // Identify optimization opportunities
    const opportunities = await this.identifyFinancingOpportunities(organizationId, facilities, currentDebt);

    // Analyze hedging
    const hedgingAnalysis = await this.analyzeHedging(organizationId, facilities);

    // Liquidity buffer analysis
    const liquidityBuffer = await this.analyzeLiquidityBuffer(organizationId);

    const analysis = this.financingRepo.create({
      organization_id: organizationId,
      analysis_date: new Date(),
      current_debt: currentDebt,
      optimization_opportunities: opportunities,
      facility_analysis: facilities,
      hedging_analysis: hedgingAnalysis,
      liquidity_buffer: liquidityBuffer,
    });

    return this.financingRepo.save(analysis);
  }

  // ==================== CASH FLOW SCENARIOS ====================

  async createCashFlowScenario(
    organizationId: string,
    userId: string,
    data: {
      scenarioName: string;
      description?: string;
      scenarioType: 'base' | 'optimistic' | 'pessimistic' | 'stress_test' | 'custom';
      assumptions: CashFlowScenario['assumptions'];
    },
  ): Promise<CashFlowScenario> {
    // Generate projections based on assumptions
    const projections = this.generateScenarioProjections(organizationId, data.assumptions);
    const keyMetrics = this.calculateScenarioMetrics(projections);

    const scenario = this.scenarioRepo.create({
      organization_id: organizationId,
      scenario_name: data.scenarioName,
      description: data.description,
      scenario_type: data.scenarioType,
      assumptions: data.assumptions,
      projections,
      key_metrics: keyMetrics,
      is_active: data.scenarioType === 'base',
      created_by: userId,
    });

    return this.scenarioRepo.save(scenario);
  }

  async getCashFlowScenarios(organizationId: string): Promise<CashFlowScenario[]> {
    return this.scenarioRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async compareScenarios(
    organizationId: string,
    scenarioIds: string[],
  ): Promise<any> {
    const scenarios = await this.scenarioRepo.findByIds(scenarioIds);

    return {
      scenarios: scenarios.map(s => ({
        id: s.id,
        name: s.scenario_name,
        type: s.scenario_type,
        key_metrics: s.key_metrics,
        min_cash_balance: s.key_metrics.min_cash_balance,
        runway_months: s.key_metrics.runway_months,
      })),
      comparison: this.generateScenarioComparison(scenarios),
    };
  }

  // ==================== HELPER METHODS ====================

  private async getHistoricalCashFlow(organizationId: string, months: number): Promise<any[]> {
    // Get invoice payments (inflows) and PO payments (outflows)
    const since = new Date();
    since.setMonth(since.getMonth() - months);

    const [invoices, pos] = await Promise.all([
      this.invoiceRepo.find({
        where: { organization_id: organizationId, status: 'paid', paid_at: MoreThan(since) },
        order: { paid_at: 'ASC' },
      }),
      this.poRepo.find({
        where: { organization_id: organizationId, status: 'paid', actual_delivery_date: MoreThan(since) },
        order: { actual_delivery_date: 'ASC' },
      }),
    ]);

    // Aggregate by month
    const monthlyData = new Map<string, { inflows: number; outflows: number }>();
    
    for (const inv of invoices) {
      const month = inv.paid_at ? new Date(inv.paid_at).toISOString().slice(0, 7) : new Date().toISOString().slice(0, 7);
      const existing = monthlyData.get(month) || { inflows: 0, outflows: 0 };
      existing.inflows += Number(inv.total_amount || 0);
      monthlyData.set(month, existing);
    }

    for (const po of pos) {
      const month = po.actual_delivery_date ? new Date(po.actual_delivery_date).toISOString().slice(0, 7) : new Date().toISOString().slice(0, 7);
      const existing = monthlyData.get(month) || { inflows: 0, outflows: 0 };
      existing.outflows += Number(po.total_amount || 0);
      monthlyData.set(month, existing);
    }

    return Array.from(monthlyData.entries())
      .map(([month, data]) => ({ month, ...data }))
      .sort((a, b) => a.month.localeCompare(b.month));
  }

  private async getCurrentCashPosition(organizationId: string): Promise<any> {
    const positions = await this.getConsolidatedCashPosition(organizationId);
    return {
      available_balance: positions.available_balance,
      total_balance: positions.total_balance,
    };
  }

  private async getPendingPayables(organizationId: string): Promise<any[]> {
    return this.invoiceRepo.find({
      where: { organization_id: organizationId, status: In(['sent', 'partial', 'overdue']) },
      order: { due_date: 'ASC' },
    });
  }

  private async getPendingReceivables(organizationId: string): Promise<any[]> {
    // Would fetch from AR module
    return [];
  }

  private getStepDays(forecastType: string): number {
    switch (forecastType) {
      case 'daily': return 1;
      case 'weekly': return 7;
      case 'monthly': return 30;
      case 'quarterly': return 90;
      default: return 1;
    }
  }

  private prepareForecastFeatures(historical: any[], payables: any[], receivables: any[], horizonDays: number): Record<string, any> {
    const recentInflows = historical.slice(-3).reduce((s, m) => s + m.inflows, 0) / 3;
    const recentOutflows = historical.slice(-3).reduce((s, m) => s + m.outflows, 0) / 3;
    const trend = this.calculateTrend(historical.map(m => m.inflows - m.outflows));

    const pendingPayables = payables.reduce((s, p) => s + Number(p.amount_remaining || p.total_amount || 0), 0);
    const pendingReceivables = receivables.reduce((s, r) => s + Number(r.amount_remaining || r.total_amount || 0), 0);

    return {
      avg_monthly_inflow: recentInflows,
      avg_monthly_outflow: recentOutflows,
      net_flow_trend: trend,
      pending_payables: pendingPayables,
      pending_receivables: pendingReceivables,
      horizon_days: horizonDays,
      payables_due_this_week: payables.filter(p => {
        const due = new Date(p.due_date);
        const week = new Date();
        week.setDate(week.getDate() + 7);
        return due <= week;
      }).reduce((s, p) => s + Number(p.amount_remaining || 0), 0),
    };
  }

  private calculateTrend(values: number[]): number {
    if (values.length < 2) return 0;
    const n = values.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += values[i];
      sumXY += i * values[i];
      sumXX += i * i;
    }
    return (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  }

  private statisticalForecast(
    historical: any[],
    payables: any[],
    receivables: any[],
    horizonDays: number,
    openingBalance: number,
  ): Partial<CashFlowForecast> {
    const avgNetFlow = historical.slice(-3).reduce((s, m) => s + m.inflows - m.outflows, 0) / 3;
    const pendingPayables = payables.reduce((s, p) => s + Number(p.amount_remaining || p.total_amount || 0), 0);
    const pendingReceivables = receivables.reduce((s, r) => s + Number(r.amount_remaining || r.total_amount || 0), 0);
    
    const predictedInflow = pendingReceivables * (horizonDays / 30) + avgNetFlow * (horizonDays / 30);
    const predictedOutflow = pendingPayables * (horizonDays / 30) + Math.abs(Math.min(0, avgNetFlow)) * (horizonDays / 30);

    return {
      predicted_inflow: predictedInflow,
      predicted_outflow: predictedOutflow,
      net_cash_flow: predictedInflow - predictedOutflow,
      opening_balance: openingBalance,
      predicted_closing_balance: openingBalance + predictedInflow - predictedOutflow,
      confidence_interval_lower: (predictedInflow - predictedOutflow) * 0.8,
      confidence_interval_upper: (predictedInflow - predictedOutflow) * 1.2,
      confidence_score: 60,
      inflow_breakdown: { receivables: pendingReceivables, recurring: avgNetFlow },
      outflow_breakdown: { payables: pendingPayables, recurring: Math.abs(Math.min(0, avgNetFlow)) },
      scenario_analysis: {},
      key_drivers: [],
    };
  }

  private async calculateCurrentMetrics(organizationId: string): Promise<any> {
    // Calculate DPO, DSO, DIO, CCC
    const [payables, receivables, inventory] = await Promise.all([
      this.getPayablesMetrics(organizationId),
      this.getReceivablesMetrics(organizationId),
      this.getInventoryMetrics(organizationId),
    ]);

    const ccc = payables.dso + inventory.dio - payables.dpo;

    return {
      dpo_days: payables.dpo,
      dso_days: receivables.dso,
      dio_days: inventory.dio,
      ccc_days: ccc,
      working_capital: receivables.avg_receivables + inventory.avg_inventory - payables.avg_payables,
      net_working_capital: receivables.avg_receivables + inventory.avg_inventory - payables.avg_payables,
      current_ratio: (receivables.avg_receivables + inventory.avg_inventory) / Math.max(payables.avg_payables, 1),
      quick_ratio: receivables.avg_receivables / Math.max(payables.avg_payables, 1),
      cash_ratio: 0.2, // Would come from cash position
    };
  }

  private async getPayablesMetrics(organizationId: string): Promise<any> {
    const invoices = await this.invoiceRepo.find({
      where: { organization_id: organizationId, status: 'paid' },
      order: { invoice_date: 'DESC' },
      take: 100,
    });

    if (invoices.length === 0) return { dpo: 45, avg_payables: 0 };

    const totalDays = invoices.reduce((sum, inv) => {
      const invoiceDate = new Date(inv.invoice_date).getTime();
      const paidDate = inv.paid_at ? new Date(inv.paid_at).getTime() : Date.now();
      return sum + (paidDate - invoiceDate) / (1000 * 60 * 60 * 24);
    }, 0);

    const avgPayables = invoices.reduce((s, inv) => s + Number(inv.total_amount || 0), 0) / invoices.length;

    return { dpo: totalDays / invoices.length, avg_payables: avgPayables };
  }

  private async getReceivablesMetrics(organizationId: string): Promise<any> {
    // Would fetch from AR module
    return { dso: 60, avg_receivables: 0 };
  }

  private async getInventoryMetrics(organizationId: string): Promise<any> {
    // Would fetch from inventory module
    return { dio: 45, avg_inventory: 0 };
  }

  private async getIndustryBenchmarks(organizationId: string): Promise<any> {
    // In production, fetch from benchmark database
    return {
      industry_dpo: 55,
      industry_dso: 50,
      industry_dio: 40,
      industry_ccc: 35,
      best_in_class_dpo: 75,
      best_in_class_dso: 35,
      best_in_class_dio: 25,
      best_in_class_ccc: 15,
      percentile_dpo: 50,
      percentile_dso: 50,
      percentile_dio: 50,
      percentile_ccc: 50,
    };
  }

  private calculateGaps(current: any, benchmarks: any): any {
    return {
      dpo_gap_days: benchmarks.industry_dpo - current.dpo_days,
      dso_gap_days: current.dso_days - benchmarks.industry_dso,
      dio_gap_days: current.dio_days - benchmarks.industry_dio,
      ccc_gap_days: current.ccc_days - benchmarks.industry_ccc,
      cash_trapped: (benchmarks.industry_dpo - current.dpo_days) * 10000, // Simplified
      improvement_potential: 0,
    };
  }

  private calculateTargets(current: any, benchmarks: any): any {
    return {
      dpo_target_days: Math.min(benchmarks.best_in_class_dpo, current.dpo_days + 10),
      dso_target_days: Math.max(benchmarks.best_in_class_dso, current.dso_days - 10),
      dio_target_days: Math.max(benchmarks.best_in_class_dio, current.dio_days - 5),
      ccc_target_days: Math.max(benchmarks.best_in_class_ccc, current.ccc_days - 15),
      working_capital_target: current.working_capital * 0.9,
      cash_release_target: 0,
    };
  }

  private async generateWCapRecommendations(
    organizationId: string,
    current: any,
    benchmarks: any,
    gaps: any,
  ): Promise<any[]> {
    const recommendations = [];

    if (gaps.dpo_gap_days > 5) {
      recommendations.push({
        id: `dpo-${Date.now()}`,
        category: 'payables',
        title: 'Extend Payment Terms',
        description: `DPO is ${current.dpo_days} days vs industry ${benchmarks.industry_dpo}. Negotiate extended terms with key suppliers.`,
        current_value: current.dpo_days,
        target_value: benchmarks.industry_dpo,
        cash_impact: gaps.dpo_gap_days * 10000,
        implementation_effort: 'medium',
        timeline_weeks: 8,
        owner: 'Procurement',
        dependencies: ['Supplier agreements', 'Cash flow forecast'],
        risks: ['Supplier relationship strain', 'Early payment discount loss'],
        status: 'identified',
      });
    }

    if (gaps.dso_gap_days > 5) {
      recommendations.push({
        id: `dso-${Date.now()}`,
        category: 'receivables',
        title: 'Accelerate Collections',
        description: `DSO is ${current.dso_days} days vs industry ${benchmarks.industry_dso}. Implement stricter collection processes.`,
        current_value: current.dso_days,
        target_value: benchmarks.industry_dso,
        cash_impact: gaps.dso_gap_days * 10000,
        implementation_effort: 'medium',
        timeline_weeks: 6,
        owner: 'Finance/AR',
        dependencies: ['Customer credit policies', 'Collection automation'],
        risks: ['Customer dissatisfaction', 'Bad debt increase'],
        status: 'identified',
      });
    }

    if (gaps.dio_gap_days > 5) {
      recommendations.push({
        id: `dio-${Date.now()}`,
        category: 'inventory',
        title: 'Optimize Inventory Levels',
        description: `DIO is ${current.dio_days} days vs industry ${benchmarks.industry_dio}. Reduce excess and slow-moving stock.`,
        current_value: current.dio_days,
        target_value: benchmarks.industry_dio,
        cash_impact: gaps.dio_gap_days * 10000,
        implementation_effort: 'high',
        timeline_weeks: 12,
        owner: 'Supply Chain',
        dependencies: ['Demand forecasting', 'Supplier lead times'],
        risks: ['Stockout risk', 'Service level impact'],
        status: 'identified',
      });
    }

    return recommendations;
  }

  private async analyzePayablesOptimization(organizationId: string): Promise<any> {
    const invoices = await this.loadInvoicesWithPurchaseOrders(
      organizationId,
      await this.invoiceRepo.find({
        where: { organization_id: organizationId, status: In(['sent', 'partial', 'overdue']) },
      }),
    );

    // Segment suppliers by spend
    const supplierSpend = new Map<string, { name: string; spend: number; invoices: any[] }>();
    for (const inv of invoices) {
      const key = inv.supplier_id || 'unassigned';
      const existing = supplierSpend.get(key) || { name: inv.supplier_name || 'Unassigned supplier', spend: 0, invoices: [] };
      existing.spend += Number(inv.amount_remaining || inv.total_amount || 0);
      existing.invoices.push(inv);
      supplierSpend.set(key, existing);
    }

    const segmentation = Array.from(supplierSpend.entries())
      .map(([id, data]) => ({
        segment: data.spend > 1000000 ? 'strategic' : data.spend > 100000 ? 'key' : 'tail',
        supplier_count: 1,
        total_spend: data.spend,
        current_terms: 'Net 30', // Would come from contracts
        proposed_terms: data.spend > 1000000 ? 'Net 60' : 'Net 45',
        cash_impact: data.spend * (data.spend > 1000000 ? 0.05 : 0.03),
      }))
      .sort((a, b) => b.total_spend - a.total_spend);

    // Early payment discounts
    const earlyPaymentDiscounts = invoices
      .filter(inv => inv.early_payment_discount && inv.early_payment_discount > 0)
      .map(inv => ({
        supplier: inv.supplier_name,
        discount_pct: inv.early_payment_discount,
        discount_days: inv.early_payment_discount_days || 10,
        annual_savings: Number(inv.amount_remaining || inv.total_amount || 0) * (inv.early_payment_discount / 100),
        take_rate: 0.8,
      }));

    return {
      current_dpo: 45,
      target_dpo: 55,
      supplier_segmentation: segmentation,
      early_payment_discounts: earlyPaymentDiscounts,
      payment_scheduling: {
        optimized_schedule: [],
        cash_smoothing_benefit: 0,
      },
    };
  }

  private async analyzeReceivablesOptimization(organizationId: string): Promise<any> {
    // Would integrate with AR module
    return {
      current_dso: 60,
      target_dso: 45,
      customer_segmentation: [],
      collection_effectiveness: {
        cei: 85,
        dbt: 15,
        promise_to_pay_rate: 0.7,
        dispute_rate: 0.05,
      },
      credit_policy: {
        recommended_changes: ['Tighten credit terms for new customers', 'Implement automated reminders'],
        risk_adjusted_limits: {},
      },
    };
  }

  private async analyzeInventoryOptimization(organizationId: string): Promise<any> {
    // Would integrate with inventory module
    return {
      current_dio: 45,
      target_dio: 35,
      abc_analysis: {
        a_items: { count: 50, value: 5000000, dio: 30 },
        b_items: { count: 200, value: 3000000, dio: 45 },
        c_items: { count: 500, value: 1000000, dio: 90 },
      },
      slow_moving: [],
      excess_stock: [],
      stockout_risk: [],
      safety_stock_optimization: {
        current_safety_stock_value: 500000,
        optimized_safety_stock_value: 400000,
        service_level_target: 95,
        service_level_current: 92,
      },
    };
  }

  private async getPendingInvoices(
    organizationId: string,
    supplierIds?: string[],
    invoiceIds?: string[],
  ): Promise<any[]> {
    const query = this.invoiceRepo
      .createQueryBuilder('inv')
      .innerJoin(
        PurchaseOrder,
        'purchase_order',
        'purchase_order.id = inv.po_id AND purchase_order.organization_id = inv.organization_id',
      )
      .where('inv.organization_id = :organizationId', { organizationId })
      .andWhere('inv.status IN (:...statuses)', { statuses: ['sent', 'partial', 'overdue'] })
      .andWhere('inv.due_date IS NOT NULL')
      .andWhere('purchase_order.supplier_id IS NOT NULL');

    if (supplierIds?.length) {
      query.andWhere('purchase_order.supplier_id IN (:...supplierIds)', { supplierIds });
    }
    if (invoiceIds?.length) query.andWhere('inv.id IN (:...invoiceIds)', { invoiceIds });

    const invoices = await query.orderBy('inv.due_date', 'ASC').getMany();
    return this.loadInvoicesWithPurchaseOrders(organizationId, invoices);
  }

  private async loadInvoicesWithPurchaseOrders(
    organizationId: string,
    invoices: Invoice[],
  ): Promise<Array<Invoice & {
    supplier_id?: string;
    early_payment_discount?: number;
    early_payment_discount_days?: number;
  }>> {
    const purchaseOrderIds = [...new Set(invoices.map((invoice) => invoice.po_id).filter((id): id is string => Boolean(id)))];
    const purchaseOrders = purchaseOrderIds.length
      ? await this.poRepo.find({ where: { organization_id: organizationId, id: In(purchaseOrderIds) } })
      : [];
    const purchaseOrdersById = new Map(purchaseOrders.map((purchaseOrder) => [purchaseOrder.id, purchaseOrder]));

    return invoices.map((invoice) => {
      const purchaseOrder = invoice.po_id ? purchaseOrdersById.get(invoice.po_id) : undefined;
      const earlyPaymentTerms = this.parseEarlyPaymentTerms(purchaseOrder?.payment_terms);
      return Object.assign(invoice, {
        supplier_id: purchaseOrder?.supplier_id,
        supplier_name: purchaseOrder?.supplier_name || invoice.supplier_name,
        early_payment_discount: earlyPaymentTerms?.discountPercent,
        early_payment_discount_days: earlyPaymentTerms?.discountDays,
      });
    });
  }

  private parseEarlyPaymentTerms(paymentTerms?: string | null): { discountPercent: number; discountDays: number } | undefined {
    if (!paymentTerms) return undefined;
    const match = paymentTerms.match(/(?:^|\b)(\d+(?:\.\d+)?)\s*\/\s*(\d+)(?:\b|$)/);
    if (!match) return undefined;
    const discountPercent = Number(match[1]);
    const discountDays = Number(match[2]);
    return discountPercent > 0 && discountDays > 0
      ? { discountPercent, discountDays }
      : undefined;
  }

  private calculateOptimalPaymentDate(invoice: any, goal: string): any {
    const dueDate = new Date(invoice.due_date);
    const today = new Date();
    const daysUntilDue = Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    let scheduledDate = dueDate;
    let type: PaymentSchedule['schedule_type'] = 'on_time';
    let daysShifted = 0;
    let discountCaptured = 0;
    let discountPct = 0;
    let cashFlowImpact = 0;
    let reason = 'Standard payment on due date';

    switch (goal) {
      case 'maximize_dpo':
        if (daysUntilDue > 5) {
          scheduledDate = new Date(dueDate.getTime() + 5 * 24 * 60 * 60 * 1000); // Pay 5 days late
          daysShifted = 5;
          type = 'extended';
          cashFlowImpact = Number(invoice.amount_remaining || invoice.total_amount) * 0.02; // 2% cost of capital
          reason = 'Extended payment to maximize DPO';
        }
        break;

      case 'capture_discounts':
        if (invoice.early_payment_discount && invoice.early_payment_discount > 0) {
          const discountDate = new Date(invoice.invoice_date);
          discountDate.setDate(discountDate.getDate() + (invoice.early_payment_discount_days || 10));
          
          if (discountDate >= today) {
            scheduledDate = discountDate;
            daysShifted = -(daysUntilDue - (invoice.early_payment_discount_days || 10));
            type = 'early_discount';
            discountPct = invoice.early_payment_discount;
            discountCaptured = Number(invoice.amount_remaining || invoice.total_amount) * (discountPct / 100);
            cashFlowImpact = -discountCaptured; // Negative = savings
            reason = `Capture ${discountPct}% early payment discount`;
          }
        }
        break;

      case 'smooth_cashflow':
        // Schedule to smooth weekly cash outflows
        const dayOfWeek = dueDate.getDay();
        if (dayOfWeek === 0 || dayOfWeek === 6) { // Weekend
          scheduledDate = new Date(dueDate);
          scheduledDate.setDate(scheduledDate.getDate() + (dayOfWeek === 0 ? 1 : 2)); // Move to Monday
          daysShifted = dayOfWeek === 0 ? 1 : 2;
          type = 'batched';
          reason = 'Batched payment for cash flow smoothing';
        }
        break;
    }

    return { date: scheduledDate, type, daysShifted, discountCaptured, discountPct, cashFlowImpact, reason };
  }

  private async getCurrentFacilities(organizationId: string): Promise<any[]> {
    // Would fetch from financing module
    return [
      {
        facility_id: 'FAC-001',
        facility_type: 'term_loan',
        lender: 'Bank A',
        outstanding: 50000000,
        limit: 50000000,
        utilization_pct: 100,
        interest_rate: 9.5,
        maturity_date: '2027-12-31',
        covenants: ['DSCR > 1.25', 'Debt/EBITDA < 3.0'],
        cost_of_carry: 4750000,
      },
      {
        facility_id: 'FAC-002',
        facility_type: 'working_capital',
        lender: 'Bank B',
        outstanding: 20000000,
        limit: 30000000,
        utilization_pct: 67,
        interest_rate: 8.75,
        maturity_date: '2025-03-31',
        covenants: ['Current Ratio > 1.2'],
        cost_of_carry: 1750000,
      },
    ];
  }

  private calculateCurrentDebtMetrics(facilities: any[]): any {
    const totalDebt = facilities.reduce((s, f) => s + f.outstanding, 0);
    const shortTerm = facilities.filter(f => f.facility_type === 'working_capital').reduce((s, f) => s + f.outstanding, 0);
    const longTerm = totalDebt - shortTerm;
    const weightedAvgCost = facilities.reduce((s, f) => s + f.outstanding * f.interest_rate, 0) / totalDebt;
    const weightedAvgMaturity = facilities.reduce((s, f) => s + f.outstanding * this.getYearsToMaturity(f.maturity_date), 0) / totalDebt;

    return {
      total_debt: totalDebt,
      short_term_debt: shortTerm,
      long_term_debt: longTerm,
      weighted_avg_cost: weightedAvgCost,
      weighted_avg_maturity_years: weightedAvgMaturity,
      debt_to_equity: 0.5, // Would come from balance sheet
      interest_coverage: 4.2, // Would come from P&L
      debt_service_coverage: 1.8, // Would come from cash flow
    };
  }

  private getYearsToMaturity(dateStr: string): number {
    const maturity = new Date(dateStr);
    return (maturity.getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 365);
  }

  private async identifyFinancingOpportunities(
    organizationId: string,
    facilities: any[],
    currentDebt: any,
  ): Promise<any[]> {
    const opportunities = [];

    // Refinancing opportunity
    const highRateFacilities = facilities.filter(f => f.interest_rate > 9);
    if (highRateFacilities.length > 0) {
      opportunities.push({
        type: 'refinance',
        description: `Refinance ${highRateFacilities.length} facilities at >9% interest`,
        current_cost: highRateFacilities.reduce((s, f) => s + f.cost_of_carry, 0),
        proposed_cost: highRateFacilities.reduce((s, f) => s + f.outstanding * 7.5 / 100, 0),
        annual_savings: highRateFacilities.reduce((s, f) => s + f.outstanding * (f.interest_rate - 7.5) / 100, 0),
        implementation_cost: 500000,
        payback_months: 6,
        risk_level: 'low',
        status: 'identified',
      });
    }

    // Debt consolidation
    if (facilities.length > 3) {
      opportunities.push({
        type: 'restructure',
        description: 'Consolidate multiple facilities into single facility',
        current_cost: facilities.reduce((s, f) => s + f.cost_of_carry, 0),
        proposed_cost: currentDebt.total_debt * 8.0 / 100,
        annual_savings: facilities.reduce((s, f) => s + f.cost_of_carry, 0) - currentDebt.total_debt * 8.0 / 100,
        implementation_cost: 1000000,
        payback_months: 12,
        risk_level: 'medium',
        status: 'identified',
      });
    }

    return opportunities;
  }

  private async analyzeHedging(organizationId: string, facilities: any[]): Promise<any> {
    const fxExposure = facilities
      .filter(f => f.currency && f.currency !== 'INR')
      .reduce((s, f) => s + f.outstanding, 0);

    return {
      exposure: fxExposure,
      current_hedge_ratio: 0.3,
      recommended_hedge_ratio: 0.7,
      instruments: [
        { type: 'forward_contract', notional: fxExposure * 0.4, cost: fxExposure * 0.005, effectiveness: 0.95 },
        { type: 'option', notional: fxExposure * 0.3, cost: fxExposure * 0.015, effectiveness: 0.85 },
      ],
      var_reduction: fxExposure * 0.15,
    };
  }

  private async analyzeLiquidityBuffer(organizationId: string): Promise<any> {
    const cashPosition = await this.getConsolidatedCashPosition(organizationId);
    const monthlyBurn = 10000000; // Would calculate from historical data

    return {
      current_buffer_days: cashPosition.available_balance / (monthlyBurn / 30),
      target_buffer_days: 90,
      buffer_composition: {
        cash: cashPosition.available_balance * 0.6,
        credit_lines: 20000000,
        marketable_securities: 10000000,
      },
      stress_test_results: [
        { scenario: 'Revenue -20%', survival_days: 60, shortfall: 5000000 },
        { scenario: 'Revenue -40%', survival_days: 30, shortfall: 15000000 },
        { scenario: 'Major customer loss', survival_days: 45, shortfall: 10000000 },
      ],
    };
  }

  private generateScenarioProjections(organizationId: string, assumptions: any): any[] {
    const projections = [];
    let openingBalance = 50000000; // Would get from current position

    for (let month = 1; month <= 12; month++) {
      const period = new Date();
      period.setMonth(period.getMonth() + month);
      const periodStr = period.toISOString().slice(0, 7);

      const revenueGrowth = 1 + assumptions.revenue_growth / 100;
      const expenseGrowth = 1 + assumptions.expense_growth / 100;

      const baseInflow = 15000000 * revenueGrowth;
      const baseOutflow = 12000000 * expenseGrowth;

      const operatingInflow = baseInflow * (assumptions.seasonality[periodStr] || 1);
      const operatingOutflow = baseOutflow * (assumptions.seasonality[periodStr] || 1);
      const investingFlow = -assumptions.capex_plan / 12;
      const financingFlow = assumptions.new_financing / 12 - assumptions.debt_repayment / 12;

      const netFlow = operatingInflow - operatingOutflow + investingFlow + financingFlow;
      const closingBalance = openingBalance + netFlow;

      projections.push({
        period: periodStr,
        opening_balance: openingBalance,
        operating_inflow: operatingInflow,
        operating_outflow: operatingOutflow,
        investing_flow: investingFlow,
        financing_flow: financingFlow,
        net_flow: netFlow,
        closing_balance: closingBalance,
        minimum_balance: Math.min(openingBalance, closingBalance),
        covenant_risk: closingBalance < 10000000,
      });

      openingBalance = closingBalance;
    }

    return projections;
  }

  private calculateScenarioMetrics(projections: any[]): any {
    const balances = projections.map(p => p.closing_balance);
    const minBalance = Math.min(...balances);
    const maxBalance = Math.max(...balances);
    const avgBalance = balances.reduce((a, b) => a + b, 0) / balances.length;
    const finalBalance = balances[balances.length - 1];
    const burnRate = projections[0].operating_outflow - projections[0].operating_inflow;
    const runwayMonths = finalBalance > 0 && burnRate > 0 ? finalBalance / burnRate : 999;

    return {
      min_cash_balance: minBalance,
      max_cash_balance: maxBalance,
      avg_cash_balance: avgBalance,
      cash_burn_rate: burnRate,
      runway_months: Math.max(0, runwayMonths),
      covenant_breach_probability: projections.filter(p => p.covenant_risk).length / projections.length,
      liquidity_stress_events: projections.filter(p => p.closing_balance < 5000000).length,
    };
  }

  private generateScenarioComparison(scenarios: CashFlowScenario[]): any {
    return {
      best_case: scenarios.reduce((best, s) => s.key_metrics.min_cash_balance > best.key_metrics.min_cash_balance ? s : best),
      worst_case: scenarios.reduce((worst, s) => s.key_metrics.min_cash_balance < worst.key_metrics.min_cash_balance ? s : worst),
      avg_runway: scenarios.reduce((s, a) => s + a.key_metrics.runway_months, 0) / scenarios.length,
      covenant_risk_range: {
        min: Math.min(...scenarios.map(s => s.key_metrics.covenant_breach_probability)),
        max: Math.max(...scenarios.map(s => s.key_metrics.covenant_breach_probability)),
      },
    };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async scheduledCashFlowForecast(): Promise<void> {
    this.logger.log('Running daily cash flow forecast...');
    // Would run for all active organizations
  }

  @Cron('0 7 1 * *')
  async scheduledWorkingCapitalAnalysis(): Promise<void> {
    this.logger.log('Running monthly working capital analysis...');
  }

  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async scheduledPaymentScheduleReview(): Promise<void> {
    this.logger.log('Reviewing payment schedules...');
  }
}

export * from './cash-flow-optimization.service';
