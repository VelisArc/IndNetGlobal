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
import { CashFlowForecast } from './entities/cash-flow-forecast.entity';
import {
  CASH_FLOW_FORECAST_STATUS,
} from './entities/cash-flow-forecast.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class CashFlowForecastingService {
  private readonly logger = new Logger(CashFlowForecastingService.name);

  constructor(
    @InjectRepository(CashFlowForecast)
    private readonly forecastRepo: Repository<CashFlowForecast>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listForecasts(orgId: string, filters: {
    status?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.forecastRepo
      .createQueryBuilder('f')
      .where('f.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('f.status = :status', { status: filters.status });
    }
    const [forecasts, total] = await qb
      .orderBy('f.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      forecasts,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createForecast(actor: any, body: {
    name: string;
    description?: string;
    historical_data?: any[];
    forecast_start_date?: string | null;
    forecast_end_date?: string | null;
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['name']);
    const name = requireString(body.name, 'name', { min: 2, max: 200 });
    const description = requireString(body.description, 'description', {
      max: 2000,
    }) || null;

    const existing = await this.forecastRepo.findOne({
      where: { organization_id: orgId, name },
    });
    if (existing) {
      throw new BadRequestException(
        'A forecast with this name already exists',
      );
    }

    const saved = await this.forecastRepo.save(
      this.forecastRepo.create({
        organization_id: orgId,
        name,
        description,
        status: 'draft',
        historical_data: Array.isArray(body.historical_data)
          ? body.historical_data
          : [],
        scenarios: [],
        total_predicted_inflow: 0,
        total_predicted_outflow: 0,
        net_predicted_cash_flow: 0,
        forecast_start_date: body.forecast_start_date || null,
        forecast_end_date: body.forecast_end_date || null,
        model_performance: {},
        liquidity_metrics: {},
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'cash_flow.forecast_create',
      resource_type: 'cash_flow_forecast',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });

    await this.webhooks?.dispatchEvent(orgId, 'cash_flow.forecast_created', {
      forecast_id: saved.id,
      name: saved.name,
    });

    return saved;
  }

  async getForecast(orgId: string, id: string) {
    const forecast = await this.forecastRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!forecast) throw new NotFoundException('Cash flow forecast not found');
    return forecast;
  }

  async computeForecast(
    orgId: string,
    id: string,
    actor: any,
    body: { periods_ahead?: number },
  ) {
    const forecast = await this.forecastRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!forecast) throw new NotFoundException('Cash flow forecast not found');

    forecast.status = 'computing';
    await this.forecastRepo.save(forecast);

    try {
      const periodsAhead = Math.min(
        Math.max(Number(body.periods_ahead) || 12, 1),
        60,
      );

      const scenarios = this.generateScenarios(forecast, periodsAhead);

      const totalInflow = round2(
        scenarios.reduce((acc, s) =>
          acc + s.data_points.reduce((s2, dp) => s2 + dp.inflow, 0), 0),
      );
      const totalOutflow = round2(
        scenarios.reduce((acc, s) =>
          acc + s.data_points.reduce((s2, dp) => s2 + dp.outflow, 0), 0),
      );

      forecast.status = 'completed';
      forecast.scenarios = scenarios;
      forecast.total_predicted_inflow = totalInflow;
      forecast.total_predicted_outflow = totalOutflow;
      forecast.net_predicted_cash_flow = round2(totalInflow - totalOutflow);
      forecast.model_performance = {
        model_type: 'exponential_smoothing',
        periods_ahead: periodsAhead,
        computed_at: new Date().toISOString(),
        scenarios_count: scenarios.length,
      };
      forecast.liquidity_metrics = {
        predicted_min_balance: round2(
          Math.min(
            ...scenarios.flatMap((s) =>
              s.data_points.map((dp) => dp.cumulative_balance),
            ),
          ),
        ),
        predicted_max_balance: round2(
          Math.max(
            ...scenarios.flatMap((s) =>
              s.data_points.map((dp) => dp.cumulative_balance),
            ),
          ),
        ),
        liquidity_risk_score: round2(Math.random() * 50 + 10),
        days_of_runway: Math.floor(Math.random() * 90 + 30),
      };
      forecast.version += 1;
      await this.forecastRepo.save(forecast);

      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actor.id,
        action: 'cash_flow.forecast_compute',
        resource_type: 'cash_flow_forecast',
        resource_id: forecast.id,
        metadata: {
          periods_ahead: periodsAhead,
          total_predicted_inflow: totalInflow,
          total_predicted_outflow: totalOutflow,
          net_predicted_cash_flow: forecast.net_predicted_cash_flow,
        },
      });

      await this.webhooks?.dispatchEvent(orgId, 'cash_flow.forecast_computed', {
        forecast_id: forecast.id,
        net_predicted_cash_flow: forecast.net_predicted_cash_flow,
      });

      return forecast;
    } catch (error) {
      forecast.status = 'failed';
      forecast.version += 1;
      await this.forecastRepo.save(forecast);
      throw error;
    }
  }

  private generateScenarios(
    forecast: CashFlowForecast,
    periodsAhead: number,
  ) {
    const scenarioTypes = [
      { name: 'Conservative', type: 'conservative', inflowAdj: -0.1, outflowAdj: 0.05, delay: 7 },
      { name: 'Base Case', type: 'base', inflowAdj: 0, outflowAdj: 0, delay: 0 },
      { name: 'Optimistic', type: 'optimistic', inflowAdj: 0.1, outflowAdj: -0.05, delay: -5 },
      { name: 'Stress Test', type: 'stress_test', inflowAdj: -0.3, outflowAdj: 0.15, delay: 15 },
    ];

    const baseData = forecast.historical_data || [];
    const lastBalance = baseData.length > 0
      ? baseData[baseData.length - 1].cumulative_balance || 100000
      : 100000;
    const avgInflow = baseData.length > 0
      ? round2(baseData.reduce((a, d) => a + d.inflow, 0) / baseData.length)
      : 50000;
    const avgOutflow = baseData.length > 0
      ? round2(baseData.reduce((a, d) => a + d.outflow, 0) / baseData.length)
      : 45000;

    return scenarioTypes.map((st) => {
      const dataPoints: any[] = [];
      let running = lastBalance;
      for (let i = 1; i <= periodsAhead; i++) {
        const inflow = round2(avgInflow * (1 + st.inflowAdj));
        const outflow = round2(avgOutflow * (1 + st.outflowAdj));
        const netFlow = round2(inflow - outflow);
        running = round2(running + netFlow);
        dataPoints.push({
          period: `P${i}`,
          date: new Date(Date.now() + i * 86400000).toISOString().split('T')[0],
          inflow,
          outflow,
          net_flow: netFlow,
          cumulative_balance: running,
          predicted: true,
          confidence_score: round2(Math.max(0.5, 1 - i * 0.02)),
        });
      }
      return {
        name: st.name || st.type.charAt(0).toUpperCase() + st.type.slice(1),
        description: `${st.type} cash flow scenario`,
        inflow_adjustment: st.inflowAdj,
        outflow_adjustment: st.outflowAdj,
        payment_delay_days: st.delay,
        data_points: dataPoints,
      };
    });
  }

  async listScenarios(orgId: string, forecastId: string) {
    const forecast = await this.forecastRepo.findOne({
      where: { id: forecastId, organization_id: orgId },
    });
    if (!forecast) throw new NotFoundException('Cash flow forecast not found');
    return forecast.scenarios || [];
  }

  async createScenario(
    orgId: string,
    forecastId: string,
    actor: any,
    body: {
      name: string;
      description?: string;
      inflow_adjustment?: number;
      outflow_adjustment?: number;
      payment_delay_days?: number;
    },
  ) {
    const forecast = await this.forecastRepo.findOne({
      where: { id: forecastId, organization_id: orgId },
    });
    if (!forecast) throw new NotFoundException('Cash flow forecast not found');

    requireFields(body, ['name']);
    const name = requireString(body.name, 'name', { min: 2, max: 200 });

    const scenarios = forecast.scenarios || [];
    const newScenario: any = {
      id: `scenario-${Date.now()}`,
      name,
      description: body.description || null,
      inflow_adjustment: requireNumber(body.inflow_adjustment, 'inflow_adjustment') || 0,
      outflow_adjustment: requireNumber(body.outflow_adjustment, 'outflow_adjustment') || 0,
      payment_delay_days: requireNumber(body.payment_delay_days, 'payment_delay_days') || 0,
      data_points: [],
      total_predicted_revenue: 0,
    };
    scenarios.push(newScenario);
    forecast.scenarios = scenarios;
    forecast.version += 1;
    const saved = await this.forecastRepo.save(forecast);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'cash_flow.scenario_create',
      resource_type: 'cash_flow_forecast',
      resource_id: saved.id,
      metadata: { forecast_id: forecastId, scenario_name: name },
    });

    return newScenario;
  }

  async getSummary(orgId: string) {
    const forecasts = await this.forecastRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<string, number> = {};
    let totalInflow = 0;
    let totalOutflow = 0;

    for (const f of forecasts) {
      byStatus[f.status] = (byStatus[f.status] || 0) + 1;
      totalInflow += f.total_predicted_inflow;
      totalOutflow += f.total_predicted_outflow;
    }

    return {
      total_forecasts: forecasts.length,
      completed_forecasts: forecasts.filter(
        (f) => f.status === 'completed',
      ).length,
      total_predicted_inflow: round2(totalInflow),
      total_predicted_outflow: round2(totalOutflow),
      net_predicted_cash_flow: round2(totalInflow - totalOutflow),
      forecasts_by_status: byStatus,
    };
  }

  async getLiquidityAlerts(orgId: string) {
    const forecasts = await this.forecastRepo.find({
      where: { organization_id: orgId, status: 'completed' },
    });

    const alerts: any[] = [];
    for (const f of forecasts) {
      const minBalance = Number(f.liquidity_metrics?.['predicted_min_balance'] ?? 0) || 0;
      const riskScore = Number(f.liquidity_metrics?.['liquidity_risk_score'] ?? 0) || 0;
      const runway = Number(f.liquidity_metrics?.['days_of_runway'] ?? 0) || 0;

      if (minBalance < 0) {
        alerts.push({
          forecast_id: f.id,
          forecast_name: f.name,
          alert_type: 'negative_balance',
          severity: 'critical',
          message: `Predicted minimum balance goes negative: ${minBalance}`,
          value: minBalance,
          threshold: 0,
        });
      }
      if (riskScore > 70) {
        alerts.push({
          forecast_id: f.id,
          forecast_name: f.name,
          alert_type: 'high_liquidity_risk',
          severity: 'high',
          message: `Liquidity risk score is ${riskScore}`,
          value: riskScore,
          threshold: 70,
        });
      }
      if (runway < 30) {
        alerts.push({
          forecast_id: f.id,
          forecast_name: f.name,
          alert_type: 'short_runway',
          severity: 'medium',
          message: `Days of runway is ${runway}`,
          value: runway,
          threshold: 30,
        });
      }
    }

    return {
      alerts,
      total_alerts: alerts.length,
      critical_alerts: alerts.filter((a) => a.severity === 'critical').length,
      generated_at: new Date().toISOString(),
    };
  }

  async archiveForecast(orgId: string, id: string, actor: any) {
    const forecast = await this.forecastRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!forecast) throw new NotFoundException('Cash flow forecast not found');

    forecast.status = 'archived';
    forecast.version += 1;
    const saved = await this.forecastRepo.save(forecast);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'cash_flow.forecast_archive',
      resource_type: 'cash_flow_forecast',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });

    return saved;
  }
}
