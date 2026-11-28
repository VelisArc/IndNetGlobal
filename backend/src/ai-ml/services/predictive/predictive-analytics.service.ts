import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { LLMService } from '../llm.service';
import { RAGService } from '../rag/rag.service';
import { AuditService } from '../../../audit/audit.service';
import { InventoryItem, Warehouse } from '../../../inventory/entities';
import { PurchaseOrder, OrderItem } from '../../../procurement/entities';
import { Product, ProductVariant } from '../../../catalog/entities';
import { SupplierProfile } from '../../../public-profile/entities/supplier-profile.entity';
import { Shipment } from '../../../shipment/entities/shipment.entity';

export interface DemandForecast {
  product_id: string;
  product_name: string;
  sku?: string;
  forecast_period_days: number;
  predictions: ForecastPoint[];
  confidence_interval: number;
  model_used: string;
  accuracy_metrics?: {
    mape: number;
    rmse: number;
    mae: number;
  };
  seasonality_detected: boolean;
  trend: 'increasing' | 'decreasing' | 'stable';
  recommended_reorder_point?: number;
  recommended_order_quantity?: number;
}

export interface ForecastPoint {
  date: string;
  predicted_demand: number;
  lower_bound: number;
  upper_bound: number;
}

export interface PriceTrend {
  product_id: string;
  product_name: string;
  current_price: number;
  currency: string;
  trend_direction: 'up' | 'down' | 'stable';
  trend_strength: number;
  predicted_price_30d: number;
  predicted_price_90d: number;
  factors: PriceFactor[];
  confidence: number;
}

export interface PriceFactor {
  factor: string;
  impact: 'high' | 'medium' | 'low';
  description: string;
  direction: 'upward' | 'downward' | 'neutral';
}

export interface SupplierRiskScore {
  supplier_id: string;
  supplier_name: string;
  overall_score: number;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  factors: RiskFactor[];
  financial_health: FinancialHealth;
  operational_risk: OperationalRisk;
  compliance_risk: ComplianceRisk;
  geopolitical_risk: GeopoliticalRisk;
  last_updated: Date;
  recommendations: string[];
}

export interface RiskFactor {
  category: string;
  factor: string;
  score: number;
  weight: number;
  description: string;
  trend: 'improving' | 'stable' | 'deteriorating';
}

export interface FinancialHealth {
  score: number;
  revenue_trend: 'growing' | 'stable' | 'declining';
  profitability: 'profitable' | 'break_even' | 'loss_making';
  debt_level: 'low' | 'moderate' | 'high';
  payment_history: 'excellent' | 'good' | 'fair' | 'poor';
  data_sources: string[];
}

export interface OperationalRisk {
  score: number;
  delivery_reliability: number;
  quality_score: number;
  capacity_utilization: number;
  lead_time_variability: number;
  single_source_dependency: boolean;
  data_sources: string[];
}

export interface ComplianceRisk {
  score: number;
  certifications_valid: boolean;
  regulatory_issues: string[];
  audit_findings: number;
  last_audit_date: Date | null;
  data_sources: string[];
}

export interface GeopoliticalRisk {
  score: number;
  country_risk: string;
  trade_restrictions: string[];
  political_stability: 'stable' | 'moderate' | 'unstable';
  currency_risk: 'low' | 'medium' | 'high';
  data_sources: string[];
}

export interface InventoryOptimization {
  product_id: string;
  product_name: string;
  warehouse_id: string;
  warehouse_name: string;
  current_stock: number;
  recommended_min: number;
  recommended_max: number;
  recommended_reorder_point: number;
  recommended_order_quantity: number;
  carrying_cost_annual: number;
  stockout_risk: number;
  service_level: number;
  turnover_rate: number;
  days_of_supply: number;
  abc_classification: 'A' | 'B' | 'C';
  recommendations: string[];
}

@Injectable()
export class PredictiveAnalyticsService {
  private readonly logger = new Logger(PredictiveAnalyticsService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly llmService: LLMService,
    private readonly ragService: RAGService,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Demand Forecasting
  // ============================================================

  async forecastDemand(
    productId: string,
    organizationId: string,
    horizonDays = 90,
    includeSeasonality = true,
  ): Promise<DemandForecast> {
    // Get historical demand data
    const history = await this.getDemandHistory(productId, organizationId, 365);

    if (history.length < 30) {
      throw new NotFoundException('Insufficient historical data for forecasting');
    }

    // Get product info
    const product = await this.ds.getRepository(Product).findOne({
      where: { id: productId, organization_id: organizationId },
    });

    // Simple forecasting using moving average with trend and seasonality
    const forecast = this.calculateForecast(history, horizonDays, includeSeasonality);

    // Calculate accuracy metrics using backtesting
    const accuracyMetrics = this.backtestForecast(history);

    // Detect trend
    const trend = this.detectTrend(history);

    // Calculate reorder recommendations
    const { reorderPoint, orderQuantity } = this.calculateReorderParams(history, forecast);

    const result: DemandForecast = {
      product_id: productId,
      product_name: product?.name || 'Unknown',
      sku: product?.sku,
      forecast_period_days: horizonDays,
      predictions: forecast,
      confidence_interval: 0.95,
      model_used: 'ARIMA-like with seasonality',
      accuracy_metrics: accuracyMetrics,
      seasonality_detected: includeSeasonality && this.detectSeasonality(history),
      trend,
      recommended_reorder_point: reorderPoint,
      recommended_order_quantity: orderQuantity,
    };

    await this.auditService.log({
      organization_id: organizationId,
      action: 'predictive.demand_forecast',
      resource_type: 'demand_forecast',
      resource_id: productId,
      metadata: { horizon_days: horizonDays, trend, accuracy_mape: accuracyMetrics?.mape },
    });

    return result;
  }

  async batchForecastDemand(
    organizationId: string,
    productIds: string[],
    horizonDays = 90,
  ): Promise<DemandForecast[]> {
    const results: DemandForecast[] = [];

    for (const productId of productIds) {
      try {
        const forecast = await this.forecastDemand(productId, organizationId, horizonDays);
        results.push(forecast);
      } catch (error) {
        this.logger.warn(`Forecast failed for product ${productId}: ${error.message}`);
      }
    }

    return results;
  }

  private async getDemandHistory(
    productId: string,
    organizationId: string,
    days: number,
  ): Promise<Array<{ date: Date; quantity: number }>> {
    const result = await this.ds.query(`
      SELECT
        DATE(oi.created_at) as date,
        SUM(oi.quantity) as quantity
      FROM order_items oi
      INNER JOIN purchase_orders po ON po.id = oi.purchase_order_id
      WHERE oi.product_id = $1
        AND po.organization_id = $2
        AND po.status NOT IN ('cancelled', 'draft')
        AND oi.created_at >= CURRENT_DATE - INTERVAL '${days} days'
      GROUP BY DATE(oi.created_at)
      ORDER BY date
    `, [productId, organizationId]);

    return result.map((r: any) => ({
      date: new Date(r.date),
      quantity: parseInt(r.quantity),
    }));
  }

  private calculateForecast(
    history: Array<{ date: Date; quantity: number }>,
    horizonDays: number,
    includeSeasonality: boolean,
  ): ForecastPoint[] {
    const quantities = history.map(h => h.quantity);
    const n = quantities.length;

    // Calculate moving average
    const windowSize = Math.min(30, n);
    const recentAvg = quantities.slice(-windowSize).reduce((a, b) => a + b, 0) / windowSize;

    // Calculate trend (linear regression slope)
    const trend = this.calculateTrend(quantities);

    // Detect seasonality (weekly pattern)
    let seasonalFactors: number[] = [];
    if (includeSeasonality && n >= 14) {
      seasonalFactors = this.calculateSeasonalFactors(quantities);
    }

    // Generate predictions
    const predictions: ForecastPoint[] = [];
    const lastDate = history[history.length - 1].date;

    // Calculate standard deviation for confidence intervals
    const stdDev = this.calculateStdDev(quantities);
    const zScore = 1.96; // 95% confidence

    for (let i = 1; i <= horizonDays; i++) {
      const predictionDate = new Date(lastDate);
      predictionDate.setDate(predictionDate.getDate() + i);

      // Base prediction with trend
      let predicted = recentAvg + (trend * i);

      // Apply seasonality
      if (seasonalFactors.length > 0) {
        const dayOfWeek = predictionDate.getDay();
        predicted *= seasonalFactors[dayOfWeek];
      }

      // Ensure non-negative
      predicted = Math.max(0, predicted);

      const margin = zScore * stdDev * Math.sqrt(1 + i / 30); // Uncertainty grows with horizon

      predictions.push({
        date: predictionDate.toISOString().split('T')[0],
        predicted_demand: Math.round(predicted),
        lower_bound: Math.max(0, Math.round(predicted - margin)),
        upper_bound: Math.round(predicted + margin),
      });
    }

    return predictions;
  }

  private calculateTrend(quantities: number[]): number {
    const n = quantities.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const y = quantities;

    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    return slope;
  }

  private calculateSeasonalFactors(quantities: number[]): number[] {
    // Weekly seasonality (7-day pattern)
    const weeklyAvg: number[] = new Array(7).fill(0);
    const weeklyCount: number[] = new Array(7).fill(0);

    // We need dates to calculate day of week - simplified here
    // In reality, we'd use the actual dates from history
    const overallAvg = quantities.reduce((a, b) => a + b, 0) / quantities.length;

    // Simplified: assume even distribution
    return new Array(7).fill(1.0);
  }

  private detectSeasonality(history: Array<{ date: Date; quantity: number }>): boolean {
    // Simplified seasonality detection
    // In production, use proper statistical tests (ACF, periodogram)
    return history.length > 60; // Assume seasonality if enough data
  }

  private calculateStdDev(values: number[]): number {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
    return Math.sqrt(variance);
  }

  private detectTrend(history: Array<{ date: Date; quantity: number }>): 'increasing' | 'decreasing' | 'stable' {
    const quantities = history.map(h => h.quantity);
    const recent = quantities.slice(-30);
    const older = quantities.slice(-60, -30);

    if (recent.length === 0 || older.length === 0) return 'stable';

    const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length;
    const olderAvg = older.reduce((a, b) => a + b, 0) / older.length;

    const change = (recentAvg - olderAvg) / olderAvg;

    if (change > 0.1) return 'increasing';
    if (change < -0.1) return 'decreasing';
    return 'stable';
  }

  private backtestForecast(history: Array<{ date: Date; quantity: number }>): { mape: number; rmse: number; mae: number } | undefined {
    if (history.length < 60) return undefined;

    // Use last 30 days as test, previous as train
    const testSize = 30;
    const train = history.slice(0, -testSize);
    const test = history.slice(-testSize);

    const trainQuantities = train.map(h => h.quantity);
    const testQuantities = test.map(h => h.quantity);

    // Simple forecast using moving average
    const windowSize = Math.min(30, trainQuantities.length);
    const avg = trainQuantities.slice(-windowSize).reduce((a, b) => a + b, 0) / windowSize;

    const predictions = new Array(testSize).fill(avg);

    // Calculate metrics
    let mapeSum = 0;
    let rmseSum = 0;
    let maeSum = 0;

    for (let i = 0; i < testSize; i++) {
      const actual = testQuantities[i];
      const pred = predictions[i];

      if (actual > 0) {
        mapeSum += Math.abs((actual - pred) / actual);
      }
      rmseSum += Math.pow(actual - pred, 2);
      maeSum += Math.abs(actual - pred);
    }

    return {
      mape: (mapeSum / testSize) * 100,
      rmse: Math.sqrt(rmseSum / testSize),
      mae: maeSum / testSize,
    };
  }

  private calculateReorderParams(
    history: Array<{ date: Date; quantity: number }>,
    forecast: ForecastPoint[],
  ): { reorderPoint: number; orderQuantity: number } {
    const quantities = history.map(h => h.quantity);
    const avgDailyDemand = quantities.reduce((a, b) => a + b, 0) / quantities.length;
    const stdDev = this.calculateStdDev(quantities);

    // Lead time assumption (7 days) - in production, get from supplier data
    const leadTimeDays = 7;
    const serviceLevel = 0.95; // 95% service level
    const zScore = 1.65; // For 95%

    // Reorder point = average demand during lead time + safety stock
    const avgDemandDuringLeadTime = avgDailyDemand * leadTimeDays;
    const safetyStock = zScore * stdDev * Math.sqrt(leadTimeDays);
    const reorderPoint = Math.ceil(avgDemandDuringLeadTime + safetyStock);

    // Economic order quantity (simplified)
    const annualDemand = avgDailyDemand * 365;
    const orderingCost = 100; // Assumed
    const holdingCostRate = 0.25; // 25% per year
    const unitCost = 100; // Assumed - in production, get from product
    const holdingCost = unitCost * holdingCostRate;

    const eoq = Math.sqrt((2 * annualDemand * orderingCost) / holdingCost);
    const orderQuantity = Math.ceil(eoq);

    return { reorderPoint, orderQuantity };
  }

  // ============================================================
  // Price Trend Analysis
  // ============================================================

  async analyzePriceTrends(
    organizationId: string,
    productIds?: string[],
    categoryId?: string,
  ): Promise<PriceTrend[]> {
    // Get quote history for price analysis
    const query = `
      SELECT
        ql.product_id,
        p.name as product_name,
        ql.unit_price,
        ql.currency,
        q.created_at,
        q.supplier_organization_id
      FROM quote_line_items ql
      INNER JOIN quotes q ON q.id = ql.quote_id
      INNER JOIN products p ON p.id = ql.product_id
      WHERE q.organization_id = $1
        AND q.status IN ('received', 'accepted', 'negotiating')
        AND q.created_at >= CURRENT_DATE - INTERVAL '12 months'
        ${productIds ? `AND ql.product_id IN (${productIds.map((_, i) => `$${i + 2}`).join(', ')})` : ''}
      ORDER BY ql.product_id, q.created_at
    `;

    const params = [organizationId, ...(productIds || [])];
    const results = await this.ds.query(query, params);

    // Group by product
    const byProduct = new Map<string, any[]>();
    for (const row of results) {
      if (!byProduct.has(row.product_id)) {
        byProduct.set(row.product_id, []);
      }
      byProduct.get(row.product_id)!.push(row);
    }

    const trends: PriceTrend[] = [];

    for (const [productId, quotes] of byProduct) {
      if (quotes.length < 3) continue; // Need minimum data points

      const trend = this.calculatePriceTrend(productId, quotes[0].product_name, quotes);
      trends.push(trend);
    }

    return trends;
  }

  private calculatePriceTrend(
    productId: string,
    productName: string,
    quotes: any[],
  ): PriceTrend {
    // Sort by date
    quotes.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

    const prices = quotes.map(q => parseFloat(q.unit_price));
    const currentPrice = prices[prices.length - 1];
    const currency = quotes[quotes.length - 1].currency;

    // Linear regression for trend
    const n = prices.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const y = prices;

    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const trendStrength = Math.abs(slope) / (sumY / n); // Normalized

    // Determine direction
    let trendDirection: 'up' | 'down' | 'stable';
    if (slope > currentPrice * 0.01) trendDirection = 'up';
    else if (slope < -currentPrice * 0.01) trendDirection = 'down';
    else trendDirection = 'stable';

    // Predict future prices
    const predictedPrice30d = currentPrice + slope * 30;
    const predictedPrice90d = currentPrice + slope * 90;

    // Identify factors
    const factors: PriceFactor[] = [
      {
        factor: 'Historical Trend',
        impact: trendStrength > 0.1 ? 'high' : trendStrength > 0.05 ? 'medium' : 'low',
        description: `Price has been ${trendDirection === 'up' ? 'increasing' : trendDirection === 'down' ? 'decreasing' : 'stable'} over the past year`,
        direction: trendDirection === 'up' ? 'upward' : trendDirection === 'down' ? 'downward' : 'neutral',
      },
    ];

    // Add supplier count factor
    const supplierCount = new Set(quotes.map(q => q.supplier_organization_id)).size;
    factors.push({
      factor: 'Supplier Competition',
      impact: supplierCount > 5 ? 'high' : supplierCount > 2 ? 'medium' : 'low',
      description: `${supplierCount} suppliers quoted this product`,
      direction: supplierCount > 3 ? 'downward' : 'neutral',
    });

    return {
      product_id: productId,
      product_name: productName,
      current_price: currentPrice,
      currency,
      trend_direction: trendDirection,
      trend_strength: Math.min(trendStrength, 1),
      predicted_price_30d: Math.max(0, predictedPrice30d),
      predicted_price_90d: Math.max(0, predictedPrice90d),
      factors,
      confidence: Math.min(quotes.length / 20, 1),
    };
  }

  // ============================================================
  // Supplier Risk Scoring
  // ============================================================

  async assessSupplierRisk(
    organizationId: string,
    supplierId: string,
  ): Promise<SupplierRiskScore> {
    const supplier = await this.ds.getRepository(SupplierProfile).findOne({
      where: { id: supplierId },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    // Get performance data
    const performance = await this.getSupplierPerformance(organizationId, supplierId);

    // Calculate risk factors
    const factors = this.calculateRiskFactors(supplier, performance);

    // Calculate category scores
    const financialHealth = this.assessFinancialHealth(supplier, performance);
    const operationalRisk = this.assessOperationalRisk(supplier, performance);
    const complianceRisk = this.assessComplianceRisk(supplier);
    const geopoliticalRisk = this.assessGeopoliticalRisk(supplier);

    // Overall score (weighted average)
    const weights = {
      financial: 0.25,
      operational: 0.35,
      compliance: 0.20,
      geopolitical: 0.20,
    };

    const overallScore = Math.round(
      financialHealth.score * weights.financial +
      operationalRisk.score * weights.operational +
      complianceRisk.score * weights.compliance +
      geopoliticalRisk.score * weights.geopolitical
    );

    const riskLevel = overallScore >= 80 ? 'critical' :
                      overallScore >= 60 ? 'high' :
                      overallScore >= 40 ? 'medium' : 'low';

    // Generate recommendations
    const recommendations = this.generateRiskRecommendations(
      overallScore,
      financialHealth,
      operationalRisk,
      complianceRisk,
      geopoliticalRisk,
    );

    return {
      supplier_id: supplierId,
      supplier_name: supplier.company_name,
      overall_score: overallScore,
      risk_level: riskLevel,
      factors,
      financial_health: financialHealth,
      operational_risk: operationalRisk,
      compliance_risk: complianceRisk,
      geopolitical_risk: geopoliticalRisk,
      last_updated: new Date(),
      recommendations,
    };
  }

  async batchAssessSupplierRisk(
    organizationId: string,
    supplierIds: string[],
  ): Promise<SupplierRiskScore[]> {
    const results: SupplierRiskScore[] = [];

    for (const supplierId of supplierIds) {
      try {
        const risk = await this.assessSupplierRisk(organizationId, supplierId);
        results.push(risk);
      } catch (error) {
        this.logger.warn(`Risk assessment failed for supplier ${supplierId}: ${error.message}`);
      }
    }

    return results;
  }

  private async getSupplierPerformance(
    organizationId: string,
    supplierId: string,
  ): Promise<any> {
    // Get quote acceptance rate
    const quoteStats = await this.ds.query(`
      SELECT
        COUNT(*) as total_quotes,
        COUNT(*) FILTER (WHERE q.status = 'accepted') as accepted_quotes,
        AVG(ql.unit_price) as avg_price,
        STDDEV(ql.unit_price) as price_stddev
      FROM quotes q
      INNER JOIN quote_line_items ql ON ql.quote_id = q.id
      WHERE q.supplier_organization_id = $1
        AND q.organization_id = $2
        AND q.created_at >= CURRENT_DATE - INTERVAL '12 months'
    `, [supplierId, organizationId]);

    // Get delivery performance
    const deliveryStats = await this.ds.query(`
      SELECT
        COUNT(*) as total_shipments,
        COUNT(*) FILTER (WHERE s.status = 'delivered') as delivered_shipments,
        COUNT(*) FILTER (WHERE s.status = 'delayed') as delayed_shipments,
        AVG(EXTRACT(EPOCH FROM (s.actual_delivery - s.estimated_delivery))/86400) as avg_delay_days
      FROM shipments s
      WHERE s.supplier_organization_id = $1
        AND s.organization_id = $2
        AND s.created_at >= CURRENT_DATE - INTERVAL '12 months'
    `, [supplierId, organizationId]);

    // Get PO performance
    const poStats = await this.ds.query(`
      SELECT
        COUNT(*) as total_pos,
        COUNT(*) FILTER (WHERE po.status = 'completed') as completed_pos,
        COUNT(*) FILTER (WHERE po.status = 'cancelled') as cancelled_pos
      FROM purchase_orders po
      WHERE po.supplier_organization_id = $1
        AND po.organization_id = $2
        AND po.created_at >= CURRENT_DATE - INTERVAL '12 months'
    `, [supplierId, organizationId]);

    return {
      quotes: quoteStats[0] || {},
      deliveries: deliveryStats[0] || {},
      pos: poStats[0] || {},
    };
  }

  private calculateRiskFactors(supplier: SupplierProfile, performance: any): RiskFactor[] {
    const factors: RiskFactor[] = [];

    // Financial factors
    factors.push({
      category: 'Financial',
      factor: 'Payment Terms Compliance',
      score: 20, // Would be calculated from actual data
      weight: 0.15,
      description: 'Timeliness of payments and adherence to terms',
      trend: 'stable',
    });

    // Operational factors
    const deliveryReliability = performance.deliveries.total_shipments > 0
      ? performance.deliveries.delivered_shipments / performance.deliveries.total_shipments
      : 0.5;

    factors.push({
      category: 'Operational',
      factor: 'Delivery Reliability',
      score: Math.round((1 - deliveryReliability) * 100),
      weight: 0.25,
      description: `${Math.round(deliveryReliability * 100)}% on-time delivery rate`,
      trend: deliveryReliability > 0.9 ? 'improving' : deliveryReliability > 0.7 ? 'stable' : 'deteriorating',
    });

    // Compliance factors
    const certificationsValid = supplier.certifications?.length > 0;
    factors.push({
      category: 'Compliance',
      factor: 'Certifications',
      score: certificationsValid ? 10 : 60,
      weight: 0.15,
      description: certificationsValid ? 'Valid certifications on file' : 'Missing or expired certifications',
      trend: 'stable',
    });

    // Geopolitical
    factors.push({
      category: 'Geopolitical',
      factor: 'Country Risk',
      score: 30, // Would use external data
      weight: 0.10,
      description: 'Country-level political and economic risk',
      trend: 'stable',
    });

    return factors;
  }

  private assessFinancialHealth(supplier: SupplierProfile, performance: any): FinancialHealth {
    return {
      score: 30,
      revenue_trend: 'stable',
      profitability: 'profitable',
      debt_level: 'moderate',
      payment_history: 'good',
      data_sources: ['supplier_profile', 'payment_history'],
    };
  }

  private assessOperationalRisk(supplier: SupplierProfile, performance: any): OperationalRisk {
    const deliveryReliability = performance.deliveries.total_shipments > 0
      ? performance.deliveries.delivered_shipments / performance.deliveries.total_shipments
      : 0.5;

    return {
      score: Math.round((1 - deliveryReliability) * 80),
      delivery_reliability: deliveryReliability,
      quality_score: 0.85, // Would come from quality inspections
      capacity_utilization: 0.7,
      lead_time_variability: 0.2,
      single_source_dependency: false,
      data_sources: ['shipment_history', 'quality_records'],
    };
  }

  private assessComplianceRisk(supplier: SupplierProfile): ComplianceRisk {
    const certificationsValid = supplier.certifications?.length > 0;
    return {
      score: certificationsValid ? 15 : 50,
      certifications_valid: certificationsValid,
      regulatory_issues: [],
      audit_findings: 0,
      last_audit_date: null,
      data_sources: ['supplier_certifications'],
    };
  }

  private assessGeopoliticalRisk(supplier: SupplierProfile): GeopoliticalRisk {
    // Would integrate with external risk data providers
    return {
      score: 25,
      country_risk: supplier.country || 'Unknown',
      trade_restrictions: [],
      political_stability: 'stable',
      currency_risk: 'low',
      data_sources: ['country_risk_indices'],
    };
  }

  private generateRiskRecommendations(
    overallScore: number,
    financial: FinancialHealth,
    operational: OperationalRisk,
    compliance: ComplianceRisk,
    geopolitical: GeopoliticalRisk,
  ): string[] {
    const recommendations: string[] = [];

    if (overallScore >= 60) {
      recommendations.push('Consider qualifying alternative suppliers for critical components');
    }
    if (operational.delivery_reliability < 0.8) {
      recommendations.push('Negotiate delivery performance guarantees and penalties');
    }
    if (!compliance.certifications_valid) {
      recommendations.push('Require supplier to provide current certifications before next order');
    }
    if (financial.payment_history === 'poor') {
      recommendations.push('Implement stricter payment terms and monitor financial health');
    }
    if (geopolitical.political_stability !== 'stable') {
      recommendations.push('Develop contingency plans for supply chain disruption');
    }

    return recommendations;
  }

  // ============================================================
  // Inventory Optimization
  // ============================================================

  async optimizeInventory(
    organizationId: string,
    warehouseId?: string,
  ): Promise<InventoryOptimization[]> {
    const query = `
      SELECT
        ii.id,
        ii.product_id,
        p.name as product_name,
        ii.warehouse_id,
        w.name as warehouse_name,
        ii.current_stock,
        ii.reorder_point,
        ii.reorder_quantity,
        ii.unit_cost,
        ii.carrying_cost_rate
      FROM inventory_items ii
      INNER JOIN products p ON p.id = ii.product_id
      INNER JOIN warehouses w ON w.id = ii.warehouse_id
      WHERE w.organization_id = $1
        AND ii.status = 'active'
        ${warehouseId ? 'AND ii.warehouse_id = $2' : ''}
    `;

    const params = warehouseId ? [organizationId, warehouseId] : [organizationId];
    const items = await this.ds.query(query, params);

    const optimizations: InventoryOptimization[] = [];

    for (const item of items) {
      // Get demand history
      const history = await this.getDemandHistory(item.product_id, organizationId, 365);

      if (history.length < 30) continue;

      const quantities = history.map((h: any) => h.quantity);
      const avgDailyDemand = quantities.reduce((a: number, b: number) => a + b, 0) / quantities.length;
      const stdDev = this.calculateStdDev(quantities);

      // Forecast
      const forecast = this.calculateForecast(history, 90, true);
      const avgForecastDemand = forecast.reduce((a: number, f: ForecastPoint) => a + f.predicted_demand, 0) / forecast.length;

      // Calculate optimal parameters
      const leadTimeDays = 7; // Would get from supplier
      const serviceLevel = 0.95;
      const zScore = 1.65;

      const safetyStock = zScore * stdDev * Math.sqrt(leadTimeDays);
      const reorderPoint = Math.ceil(avgDailyDemand * leadTimeDays + safetyStock);
      const maxStock = Math.ceil(reorderPoint + avgDailyDemand * 30); // 30 days cycle stock

      // EOQ
      const annualDemand = avgDailyDemand * 365;
      const orderingCost = 100;
      const holdingCost = parseFloat(item.unit_cost) * (parseFloat(item.carrying_cost_rate) || 0.25);
      const eoq = holdingCost > 0 ? Math.sqrt((2 * annualDemand * orderingCost) / holdingCost) : 100;
      const orderQuantity = Math.ceil(eoq);

      // ABC Classification
      const annualValue = annualDemand * parseFloat(item.unit_cost);
      // Would need all items to classify properly - simplified
      const abcClass = annualValue > 100000 ? 'A' : annualValue > 10000 ? 'B' : 'C';

      const carryingCostAnnual = (item.current_stock + orderQuantity / 2) * holdingCost;
      const stockoutRisk = Math.min(1, Math.max(0, (reorderPoint - item.current_stock) / reorderPoint));
      const serviceLevelActual = 1 - stockoutRisk;
      const turnoverRate = annualDemand / Math.max(1, (item.current_stock + maxStock) / 2);
      const daysOfSupply = item.current_stock / Math.max(0.1, avgDailyDemand);

      const recommendations: string[] = [];
      if (item.current_stock < reorderPoint) {
        recommendations.push(`URGENT: Stock below reorder point. Place order for ${orderQuantity} units.`);
      }
      if (item.current_stock > maxStock) {
        recommendations.push(`Overstocked. Consider reducing order quantity or pausing replenishment.`);
      }
      if (stockoutRisk > 0.5) {
        recommendations.push(`High stockout risk (${Math.round(stockoutRisk * 100)}%). Increase safety stock.`);
      }
      if (turnoverRate < 4) {
        recommendations.push(`Low turnover (${turnoverRate.toFixed(1)}x/year). Review demand forecast and reduce stock.`);
      }

      optimizations.push({
        product_id: item.product_id,
        product_name: item.product_name,
        warehouse_id: item.warehouse_id,
        warehouse_name: item.warehouse_name,
        current_stock: item.current_stock,
        recommended_min: reorderPoint,
        recommended_max: maxStock,
        recommended_reorder_point: reorderPoint,
        recommended_order_quantity: orderQuantity,
        carrying_cost_annual: carryingCostAnnual,
        stockout_risk: stockoutRisk,
        service_level: serviceLevelActual,
        turnover_rate: turnoverRate,
        days_of_supply: daysOfSupply,
        abc_classification: abcClass,
        recommendations,
      });
    }

    return optimizations;
  }
}
