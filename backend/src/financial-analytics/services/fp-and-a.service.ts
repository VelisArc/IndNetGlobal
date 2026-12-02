import { Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../../audit/audit.service';

export interface FinancialPlan {
  id: string;
  orgId: string;
  name: string;
  fiscalYear: number;
  currency: string;
  totalBudget: number;
  allocatedBudget: number;
  spentBudget: number;
  categories: BudgetCategory[];
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface BudgetCategory {
  id: string;
  name: string;
  code: string;
  budgetedAmount: number;
  spentAmount: number;
  committedAmount: number;
  availableAmount: number;
  subcategories: Subcategory[];
}

export interface Subcategory {
  id: string;
  name: string;
  budgetedAmount: number;
  spentAmount: number;
  committedAmount: number;
}

export interface FinancialForecast {
  id: string;
  orgId: string;
  name: string;
  forecastType: 'revenue' | 'expense' | 'cashflow' | 'profit';
  period: 'monthly' | 'quarterly' | 'yearly';
  startDate: Date;
  endDate: Date;
  dataPoints: ForecastDataPoint[];
  model: 'linear' | 'seasonal' | 'ml';
  accuracy?: number;
  createdAt: Date;
}

export interface ForecastDataPoint {
  period: string;
  predictedValue: number;
  confidenceLower: number;
  confidenceUpper: number;
  actualValue?: number;
}

export interface VarianceAnalysis {
  id: string;
  orgId: string;
  fiscalYear: number;
  period: string;
  category: string;
  budgeted: number;
  actual: number;
  variance: number;
  variancePercent: number;
  varianceType: 'favorable' | 'unfavorable';
  explanation?: string;
}

@Injectable()
export class FpAndAService {
  private readonly logger = new Logger(FpAndAService.name);
  private readonly plans = new Map<string, FinancialPlan>();
  private readonly forecasts = new Map<string, FinancialForecast>();

  constructor(private readonly auditService: AuditService) {}

  async createFinancialPlan(orgId: string, data: Partial<FinancialPlan>): Promise<FinancialPlan> {
    this.logger.log(`Creating financial plan for org ${orgId}`);

    const plan: FinancialPlan = {
      id: crypto.randomUUID(),
      name: data.name || 'Annual Financial Plan',
      orgId,
      fiscalYear: data.fiscalYear || new Date().getFullYear(),
      currency: data.currency || 'USD',
      totalBudget: data.totalBudget || 0,
      allocatedBudget: data.allocatedBudget || 0,
      spentBudget: data.spentBudget || 0,
      categories: data.categories || [],
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: data.createdBy || 'system',
    };
    this.plans.set(plan.id, plan);
    return plan;
  }

  async getFinancialPlan(planId: string, orgId: string): Promise<FinancialPlan | null> {
    this.logger.log(`Getting financial plan ${planId}`);
    const plan = this.plans.get(planId);
    return plan && plan.orgId === orgId ? plan : null;
  }

  async listFinancialPlans(orgId: string): Promise<FinancialPlan[]> {
    this.logger.log(`Listing financial plans for org ${orgId}`);
    return Array.from(this.plans.values()).filter((p) => p.orgId === orgId);
  }

  async updateBudgetCategory(
    planId: string,
    orgId: string,
    categoryId: string,
    updates: Partial<BudgetCategory>,
  ): Promise<BudgetCategory> {
    this.logger.log(`Updating budget category ${categoryId}`);
    const cat: BudgetCategory = {
      id: categoryId,
      name: updates.name || 'Uncategorized',
      code: updates.code || 'UNCAT',
      budgetedAmount: updates.budgetedAmount || 0,
      spentAmount: updates.spentAmount || 0,
      committedAmount: updates.committedAmount || 0,
      availableAmount: (updates.budgetedAmount || 0) - (updates.spentAmount || 0),
      subcategories: updates.subcategories || [],
    };
    const plan = this.plans.get(planId);
    if (plan && plan.orgId === orgId) {
      const idx = plan.categories.findIndex((c) => c.id === categoryId);
      if (idx >= 0) plan.categories[idx] = cat;
      else plan.categories.push(cat);
      plan.updatedAt = new Date();
    }
    return cat;
  }

  async createForecast(orgId: string, data: Partial<FinancialForecast>): Promise<FinancialForecast> {
    this.logger.log(`Creating forecast for org ${orgId}`);

    const startDate = data.startDate ? new Date(data.startDate) : new Date();
    const endDate = data.endDate ? new Date(data.endDate) : new Date();
    const dataPoints: ForecastDataPoint[] = [];
    const months = data.period === 'monthly' ? 12 : data.period === 'quarterly' ? 4 : 1;

    for (let i = 0; i < months; i++) {
      dataPoints.push({
        period: `${startDate.getFullYear()}-${String(i + 1).padStart(2, '0')}`,
        predictedValue: 100000 + i * 5000,
        confidenceLower: 90000 + i * 4500,
        confidenceUpper: 110000 + i * 5500,
      });
    }

    const forecast: FinancialForecast = {
      id: crypto.randomUUID(),
      name: data.name || 'Financial Forecast',
      orgId,
      forecastType: data.forecastType || 'revenue',
      period: data.period || 'monthly',
      startDate,
      endDate,
      dataPoints,
      model: data.model || 'linear',
      createdAt: new Date(),
    };
    this.forecasts.set(forecast.id, forecast);
    return forecast;
  }

  async getForecast(forecastId: string, orgId: string): Promise<FinancialForecast | null> {
    const forecast = this.forecasts.get(forecastId);
    return forecast && forecast.orgId === orgId ? forecast : null;
  }

  async listForecasts(orgId: string): Promise<FinancialForecast[]> {
    return Array.from(this.forecasts.values()).filter((f) => f.orgId === orgId);
  }

  async calculateVariance(
    orgId: string,
    fiscalYear: number,
    period: string,
  ): Promise<VarianceAnalysis[]> {
    this.logger.log(
      `Calculating variance for org ${orgId}, FY${fiscalYear}, period ${period}`,
    );

    return [
      {
        id: crypto.randomUUID(),
        orgId,
        fiscalYear,
        period,
        category: 'Raw Materials',
        budgeted: 500000,
        actual: 525000,
        variance: -25000,
        variancePercent: -5,
        varianceType: 'unfavorable',
        explanation: 'Price increase from primary supplier',
      },
    ];
  }

  async getBudgetVsActual(orgId: string, planId: string): Promise<{
    totalBudgeted: number;
    totalActual: number;
    totalVariance: number;
    categories: Array<{
      category: string;
      budgeted: number;
      actual: number;
      variance: number;
      percentOfBudget: number;
    }>;
  }> {
    return {
      totalBudgeted: 1000000,
      totalActual: 950000,
      totalVariance: 50000,
      categories: [
        {
          category: 'Raw Materials',
          budgeted: 400000,
          actual: 380000,
          variance: 20000,
          percentOfBudget: 95,
        },
      ],
    };
  }
}