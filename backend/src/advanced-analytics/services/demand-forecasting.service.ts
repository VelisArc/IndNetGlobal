import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { Forecast, ForecastType, ForecastMethod, ForecastStatus, ForecastFrequency } from '../entities/forecast.entity';
import { Product } from '../../catalog/entities/product.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { InventoryItem, InventoryMovement, Warehouse } from '../../inventory/entities';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

interface DemandDataPoint {
  date: Date;
  product_id: string;
  product_name: string;
  quantity: number;
  order_type: 'purchase' | 'sale' | 'consumption';
  supplier_id?: string;
  location_id?: string;
}

export interface DemandForecastResult {
  product_id: string;
  product_name: string;
  predictions: Array<{
    date: Date;
    predicted_demand: number;
    lower_bound: number;
    upper_bound: number;
    confidence: number;
  }>;
  model_accuracy: {
    mae: number;
    mape: number;
    rmse: number;
  };
  seasonality_detected: boolean;
  trend: 'increasing' | 'decreasing' | 'stable';
  recommendations: string[];
}

export interface SupplierLeadTimeData {
  supplier_id: string;
  supplier_name: string;
  avg_lead_time_days: number;
  lead_time_std_dev: number;
  on_time_delivery_rate: number;
  total_orders: number;
}

@Injectable()
export class DemandForecastingService {
  private readonly logger = new Logger(DemandForecastingService.name);

  constructor(
    @InjectRepository(Forecast)
    private readonly forecastRepo: Repository<Forecast>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    @InjectRepository(InventoryMovement)
    private readonly movementRepo: Repository<InventoryMovement>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
  ) {}

  async generateDemandForecast(
    organizationId: string,
    userId: string,
    options: {
      product_ids?: string[];
      category_ids?: string[];
      horizon_days?: number;
      frequency?: ForecastFrequency;
      method?: ForecastMethod;
      include_seasonality?: boolean;
      include_external_factors?: boolean;
    } = {}
  ): Promise<DemandForecastResult[]> {
    const {
      product_ids,
      category_ids,
      horizon_days = 90,
      frequency = ForecastFrequency.MONTHLY,
      method = ForecastMethod.PROPHET,
      include_seasonality = true,
      include_external_factors = false,
    } = options;

    // Get products to forecast
    const productQuery = this.productRepo.createQueryBuilder('product')
      .where('product.organization_id = :org', { org: organizationId })
      .andWhere('product.status = :status', { status: 'active' });

    if (product_ids && product_ids.length > 0) {
      productQuery.andWhere('product.id IN (:...ids)', { ids: product_ids });
    }

    if (category_ids && category_ids.length > 0) {
      productQuery.andWhere('product.category_id IN (:...cats)', { cats: category_ids });
    }

    const products = await productQuery.getMany();

    if (products.length === 0) {
      throw new BadRequestException('No products found for forecasting');
    }

    const results: DemandForecastResult[] = [];

    for (const product of products) {
      const result = await this.forecastProductDemand(
        organizationId,
        product,
        horizon_days,
        frequency,
        method,
        include_seasonality,
        include_external_factors
      );
      results.push(result);
    }

    // Save forecasts to database
    await this.saveForecasts(organizationId, userId, results, horizon_days, frequency, method);

    return results;
  }

  private async forecastProductDemand(
    organizationId: string,
    product: Product,
    horizonDays: number,
    frequency: ForecastFrequency,
    method: ForecastMethod,
    includeSeasonality: boolean,
    includeExternalFactors: boolean
  ): Promise<DemandForecastResult> {
    // Get historical demand data
    const historicalData = await this.getHistoricalDemandData(organizationId, product, 365);

    if (historicalData.length < 10) {
      // Not enough data, use simple moving average
      return this.simpleMovingAverageForecast(product, historicalData, horizonDays, frequency);
    }

    // Detect seasonality
    const seasonality = includeSeasonality ? this.detectSeasonality(historicalData) : null;

    // Calculate trend
    const trend = this.calculateTrend(historicalData);

    // Generate forecast based on method
    let predictions: DemandForecastResult['predictions'];
    let accuracy: DemandForecastResult['model_accuracy'];

    switch (method) {
      case ForecastMethod.PROPHET:
        ({ predictions, accuracy } = await this.prophetForecast(historicalData, horizonDays, frequency, seasonality));
        break;
      case ForecastMethod.ARIMA:
        ({ predictions, accuracy } = await this.arimaForecast(historicalData, horizonDays, frequency));
        break;
      case ForecastMethod.LSTM:
        ({ predictions, accuracy } = await this.lstmForecast(historicalData, horizonDays, frequency));
        break;
      case ForecastMethod.XGBOOST:
        ({ predictions, accuracy } = await this.xgboostForecast(historicalData, horizonDays, frequency, includeExternalFactors));
        break;
      case ForecastMethod.LIGHTGBM:
        ({ predictions, accuracy } = await this.lightgbmForecast(historicalData, horizonDays, frequency, includeExternalFactors));
        break;
      default:
        ({ predictions, accuracy } = await this.prophetForecast(historicalData, horizonDays, frequency, seasonality));
    }

    // Generate recommendations
    const recommendations = await this.generateRecommendations(
      organizationId,
      product,
      predictions,
      accuracy,
      trend,
    );

    return {
      product_id: product.id,
      product_name: product.name,
      predictions,
      model_accuracy: accuracy,
      seasonality_detected: !!seasonality,
      trend,
      recommendations,
    };
  }

  private async getHistoricalDemandData(
    organizationId: string,
    product: Product,
    daysBack: number
  ): Promise<DemandDataPoint[]> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysBack);

    // Get purchase orders (incoming demand)
    const pos = await this.poRepo.createQueryBuilder('po')
      .leftJoinAndSelect('po.order_items', 'item')
      .where('po.organization_id = :org', { org: organizationId })
      .andWhere('item.product_id = :productId', { productId: product.id })
      .andWhere('po.created_at >= :cutoff', { cutoff: cutoffDate })
      .andWhere('po.status IN (:...statuses)', {
        statuses: ['approved', 'sent', 'acknowledged', 'delivered']
      })
      .orderBy('po.created_at', 'ASC')
      .getMany();

    // Get inventory movements (consumption)
    const movements = await this.movementRepo.createQueryBuilder('movement')
      .leftJoin(InventoryItem, 'item', 'item.id = movement.item_id')
      .leftJoin(Warehouse, 'warehouse', 'warehouse.id = movement.warehouse_id')
      .where('warehouse.organization_id = :org', { org: organizationId })
      .andWhere('item.product_id = :productId', { productId: product.id })
      .andWhere('movement.created_at >= :cutoff', { cutoff: cutoffDate })
      .andWhere('movement.movement_type IN (:...types)', {
        // A transfer is not customer demand; only outbound consumption counts.
        types: ['out'],
      })
      .orderBy('movement.created_at', 'ASC')
      .getMany();

    // Combine and aggregate by date
    const dailyDemand = new Map<string, DemandDataPoint>();

    for (const po of pos) {
      for (const item of po.order_items || []) {
        const orderDate = new Date(po.created_at);
        const dateKey = orderDate.toISOString().split('T')[0];
        const existing = dailyDemand.get(dateKey) || {
          date: orderDate,
          product_id: product.id,
          product_name: product.name,
          quantity: 0,
          order_type: 'purchase' as const,
        };
        existing.quantity += Number(item.quantity);
        dailyDemand.set(dateKey, existing);
      }
    }

    for (const movement of movements) {
      const movementDate = new Date(movement.created_at);
      const dateKey = movementDate.toISOString().split('T')[0];
      const existing = dailyDemand.get(dateKey) || {
        date: movementDate,
        product_id: product.id,
        product_name: product.name,
        quantity: 0,
        order_type: 'consumption' as const,
      };
      existing.quantity += Math.abs(Number(movement.quantity));
      dailyDemand.set(dateKey, existing);
    }

    return Array.from(dailyDemand.values()).sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  private detectSeasonality(data: DemandDataPoint[]): { period: number; strength: number } | null {
    if (data.length < 30) return null;

    // Simple seasonality detection using autocorrelation
    const values = data.map(d => d.quantity);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;

    // Check for weekly (7), monthly (~30), quarterly (~90) patterns
    const periods = [7, 30, 90];
    let bestPeriod = 0;
    let bestStrength = 0;

    for (const period of periods) {
      if (data.length < period * 2) continue;

      let correlation = 0;
      let count = 0;
      for (let i = period; i < values.length; i++) {
        correlation += (values[i] - mean) * (values[i - period] - mean);
        count++;
      }
      correlation /= count;
      correlation /= (values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length);

      if (correlation > bestStrength) {
        bestStrength = correlation;
        bestPeriod = period;
      }
    }

    return bestStrength > 0.3 ? { period: bestPeriod, strength: bestStrength } : null;
  }

  private calculateTrend(data: DemandDataPoint[]): 'increasing' | 'decreasing' | 'stable' {
    if (data.length < 10) return 'stable';

    const recent = data.slice(-10);
    const older = data.slice(-20, -10);

    const recentAvg = recent.reduce((sum, d) => sum + d.quantity, 0) / recent.length;
    const olderAvg = older.reduce((sum, d) => sum + d.quantity, 0) / older.length;

    const change = (recentAvg - olderAvg) / (olderAvg || 1);

    if (change > 0.1) return 'increasing';
    if (change < -0.1) return 'decreasing';
    return 'stable';
  }

  private async prophetForecast(
    data: DemandDataPoint[],
    horizonDays: number,
    frequency: ForecastFrequency,
    seasonality: { period: number; strength: number } | null
  ): Promise<{ predictions: DemandForecastResult['predictions']; accuracy: DemandForecastResult['model_accuracy'] }> {
    // In production, this would call a Python service with Prophet
    // For now, implement a simplified version with trend + seasonality

    const values = data.map(d => d.quantity);
    const dates = data.map(d => d.date);

    // Calculate trend using linear regression
    const n = values.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = values.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * values[i], 0);
    const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    // Calculate seasonal indices if seasonality detected
    const seasonalIndices = seasonality ? this.calculateSeasonalIndices(values, seasonality.period) : null;

    // Generate predictions
    const lastDate = dates[dates.length - 1];
    const stepDays = frequency === ForecastFrequency.DAILY ? 1 : frequency === ForecastFrequency.WEEKLY ? 7 : 30;
    const numPeriods = Math.ceil(horizonDays / stepDays);

    const predictions: DemandForecastResult['predictions'] = [];
    const residuals = values.map((v, i) => v - (intercept + slope * i));
    const stdDev = Math.sqrt(residuals.reduce((sum, r) => sum + r * r, 0) / residuals.length);

    for (let i = 1; i <= numPeriods; i++) {
      const trendValue = intercept + slope * (n + i - 1);
      const seasonalValue = seasonalIndices ? seasonalIndices[(n + i - 1) % seasonalIndices.length] : 1;
      const predicted = Math.max(0, trendValue * seasonalValue);

      const date = new Date(lastDate);
      date.setDate(date.getDate() + i * stepDays);

      predictions.push({
        date,
        predicted_demand: Math.round(predicted),
        lower_bound: Math.max(0, Math.round(predicted - 1.96 * stdDev)),
        upper_bound: Math.round(predicted + 1.96 * stdDev),
        confidence: 0.95,
      });
    }

    // Calculate accuracy on training data
    const trainPredictions = values.map((v, i) => intercept + slope * i + (seasonalIndices ? (seasonalIndices[i % seasonalIndices.length] - 1) * v : 0));
    const mae = residuals.reduce((sum, r) => sum + Math.abs(r), 0) / n;
    const mape = values.reduce((sum, v, i) => sum + (v > 0 ? Math.abs((v - trainPredictions[i]) / v) : 0), 0) / n * 100;
    const rmse = Math.sqrt(residuals.reduce((sum, r) => sum + r * r, 0) / n);

    return {
      predictions,
      accuracy: { mae, mape, rmse },
    };
  }

  private calculateSeasonalIndices(values: number[], period: number): number[] {
    const numCycles = Math.floor(values.length / period);
    if (numCycles < 2) return Array(period).fill(1);

    const indices = Array(period).fill(0);
    const counts = Array(period).fill(0);

    for (let i = 0; i < values.length; i++) {
      const idx = i % period;
      indices[idx] += values[i];
      counts[idx]++;
    }

    const overallMean = values.reduce((a, b) => a + b, 0) / values.length;

    return indices.map((sum, i) => {
      const avg = counts[i] > 0 ? sum / counts[i] : overallMean;
      return avg / overallMean;
    });
  }

  private async arimaForecast(
    data: DemandDataPoint[],
    horizonDays: number,
    frequency: ForecastFrequency
  ): Promise<{ predictions: DemandForecastResult['predictions']; accuracy: DemandForecastResult['model_accuracy'] }> {
    // Simplified ARIMA - in production, call Python statsmodels
    return this.prophetForecast(data, horizonDays, frequency, null);
  }

  private async lstmForecast(
    data: DemandDataPoint[],
    horizonDays: number,
    frequency: ForecastFrequency
  ): Promise<{ predictions: DemandForecastResult['predictions']; accuracy: DemandForecastResult['model_accuracy'] }> {
    // In production, call TensorFlow/PyTorch service
    return this.prophetForecast(data, horizonDays, frequency, null);
  }

  private async xgboostForecast(
    data: DemandDataPoint[],
    horizonDays: number,
    frequency: ForecastFrequency,
    includeExternalFactors: boolean
  ): Promise<{ predictions: DemandForecastResult['predictions']; accuracy: DemandForecastResult['model_accuracy'] }> {
    // In production, call XGBoost service with features
    return this.prophetForecast(data, horizonDays, frequency, null);
  }

  private async lightgbmForecast(
    data: DemandDataPoint[],
    horizonDays: number,
    frequency: ForecastFrequency,
    includeExternalFactors: boolean
  ): Promise<{ predictions: DemandForecastResult['predictions']; accuracy: DemandForecastResult['model_accuracy'] }> {
    // In production, call LightGBM service with features
    return this.prophetForecast(data, horizonDays, frequency, null);
  }

  private simpleMovingAverageForecast(
    product: Product,
    data: DemandDataPoint[],
    horizonDays: number,
    frequency: ForecastFrequency
  ): DemandForecastResult {
    const values = data.map(d => d.quantity);
    const avg = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    const stdDev = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / (values.length || 1));

    const stepDays = frequency === ForecastFrequency.DAILY ? 1 : frequency === ForecastFrequency.WEEKLY ? 7 : 30;
    const numPeriods = Math.ceil(horizonDays / stepDays);
    const lastDate = data.length > 0 ? data[data.length - 1].date : new Date();

    const predictions = Array.from({ length: numPeriods }, (_, i) => {
      const date = new Date(lastDate);
      date.setDate(date.getDate() + (i + 1) * stepDays);
      return {
        date,
        predicted_demand: Math.round(avg),
        lower_bound: Math.max(0, Math.round(avg - 1.96 * stdDev)),
        upper_bound: Math.round(avg + 1.96 * stdDev),
        confidence: 0.68,
      };
    });

    return {
      product_id: product.id,
      product_name: product.name,
      predictions,
      model_accuracy: { mae: stdDev, mape: avg > 0 ? (stdDev / avg) * 100 : 100, rmse: stdDev },
      seasonality_detected: false,
      trend: 'stable',
      recommendations: [
        'Insufficient historical data for advanced forecasting',
        'Collect at least 30 days of demand data for better accuracy',
        'Consider manual demand planning for this product',
      ],
    };
  }

  private async generateRecommendations(
    organizationId: string,
    product: Product,
    predictions: DemandForecastResult['predictions'],
    accuracy: DemandForecastResult['model_accuracy'],
    trend: 'increasing' | 'decreasing' | 'stable'
  ): Promise<string[]> {
    const recommendations: string[] = [];
    const avgPredicted = predictions.reduce((sum, p) => sum + p.predicted_demand, 0) / predictions.length;
    const maxPredicted = Math.max(...predictions.map(p => p.predicted_demand));

    if (accuracy.mape > 20) {
      recommendations.push('Model accuracy is low (MAPE > 20%). Consider collecting more data or using simpler methods.');
    }

    if (trend === 'increasing') {
      recommendations.push(`Demand is trending upward. Consider increasing safety stock by ${Math.round(avgPredicted * 0.2)} units.`);
    } else if (trend === 'decreasing') {
      recommendations.push('Demand is declining. Review inventory levels to avoid overstocking.');
    }

    if (maxPredicted > avgPredicted * 2) {
      recommendations.push('High demand variability detected. Implement dynamic safety stock calculation.');
    }

    // Check for stockouts risk
    const inventory = await this.checkCurrentStock(organizationId, product.id);
    if (inventory && inventory.current_stock < avgPredicted * 1.5) {
      recommendations.push(`Current stock (${inventory.current_stock}) may be insufficient for predicted demand (${Math.round(avgPredicted)}). Consider reorder.`);
    }

    return recommendations.length > 0 ? recommendations : ['Demand forecast looks stable. Continue current inventory policy.'];
  }

  private async checkCurrentStock(
    organizationId: string,
    productId: string,
  ): Promise<{ current_stock: number } | null> {
    const result = await this.inventoryRepo
      .createQueryBuilder('inventory')
      .innerJoin('inventory.warehouse', 'warehouse')
      .select('COALESCE(SUM(inventory.quantity_available), 0)', 'current_stock')
      .where('warehouse.organization_id = :organizationId', { organizationId })
      .andWhere('inventory.product_id = :productId', { productId })
      .andWhere('inventory.is_active = :active', { active: true })
      .getRawOne<{ current_stock: string | number }>();

    if (!result) return null;
    return { current_stock: Number(result.current_stock) };
  }

  private async saveForecasts(
    organizationId: string,
    userId: string,
    results: DemandForecastResult[],
    horizonDays: number,
    frequency: ForecastFrequency,
    method: ForecastMethod
  ): Promise<void> {
    const forecasts = results.map(result => {
      const forecast = this.forecastRepo.create({
        id: randomUUID(),
        organizationId,
        createdBy: userId,
        name: `Demand Forecast - ${result.product_name} - ${new Date().toISOString().split('T')[0]}`,
        type: ForecastType.DEMAND,
        method,
        status: ForecastStatus.READY,
        horizon: horizonDays,
        frequency,
        trainingData: { data: [] },
        validation_metrics: {
          ...result.model_accuracy,
          smape: result.model_accuracy.mape,
          r2: 0,
          mae_percentage: result.model_accuracy.mape,
          bias: 0,
          coverage: 0,
        },
        predictions: result.predictions.map(p => ({
          timestamp: p.date.toISOString(),
          predicted: p.predicted_demand,
          lower_bound: p.lower_bound,
          upper_bound: p.upper_bound,
          confidence: p.confidence,
        })),
        feature_importance: [],
        trainedAt: new Date(),
        metadata: {
          product_id: result.product_id,
          product_name: result.product_name,
        },
      });
      return forecast;
    });

    await this.forecastRepo.save(forecasts);
  }

  async getSupplierLeadTimeAnalysis(organizationId: string): Promise<SupplierLeadTimeData[]> {
    const pos = await this.poRepo.createQueryBuilder('po')
      .where('po.organization_id = :org', { org: organizationId })
      .andWhere('po.status = :status', { status: 'delivered' })
      .andWhere('po.actual_delivery_date IS NOT NULL')
      .andWhere('po.expected_delivery_date IS NOT NULL')
      .orderBy('po.actual_delivery_date', 'DESC')
      .limit(500)
      .getMany();

    const supplierData = new Map<string, SupplierLeadTimeData>();

    for (const po of pos) {
      const leadTime = Math.ceil(
        (new Date(po.actual_delivery_date!).getTime() - new Date(po.created_at).getTime()) / (1000 * 60 * 60 * 24)
      );

      const existing = supplierData.get(po.supplier_id) || {
        supplier_id: po.supplier_id,
        supplier_name: po.supplier_name || 'Unknown',
        avg_lead_time_days: 0,
        lead_time_std_dev: 0,
        on_time_delivery_rate: 0,
        total_orders: 0,
      };

      existing.total_orders++;
      existing.avg_lead_time_days =
        (existing.avg_lead_time_days * (existing.total_orders - 1) + leadTime) / existing.total_orders;

      // Calculate std dev incrementally
      const variance = existing.lead_time_std_dev * existing.lead_time_std_dev;
      const newVariance = (variance * (existing.total_orders - 1) + Math.pow(leadTime - existing.avg_lead_time_days, 2)) / existing.total_orders;
      existing.lead_time_std_dev = Math.sqrt(newVariance);

      const isOnTime = leadTime <= (po.expected_delivery_date ?
        Math.ceil((new Date(po.expected_delivery_date).getTime() - new Date(po.created_at).getTime()) / (1000 * 60 * 60 * 24)) :
        leadTime);
      existing.on_time_delivery_rate =
        (existing.on_time_delivery_rate * (existing.total_orders - 1) + (isOnTime ? 1 : 0)) / existing.total_orders;

      supplierData.set(po.supplier_id, existing);
    }

    return Array.from(supplierData.values()).sort((a, b) => b.total_orders - a.total_orders);
  }

  async generateReorderRecommendations(organizationId: string): Promise<Array<{
    product_id: string;
    product_name: string;
    current_stock: number;
    reorder_point: number;
    recommended_order_qty: number;
    supplier_id: string;
    supplier_name: string;
    lead_time_days: number;
    urgency: 'critical' | 'high' | 'medium' | 'low';
  }>> {
    // Get inventory items with low stock
    const inventoryItems = await this.inventoryRepo.createQueryBuilder('inv')
      .innerJoin('inv.warehouse', 'warehouse')
      .leftJoinAndSelect('inv.product', 'product')
      .where('warehouse.organization_id = :org', { org: organizationId })
      .andWhere('inv.is_active = :active', { active: true })
      .andWhere('inv.quantity_available <= inv.reorder_point')
      .getMany();

    const supplierLeadTimes = await this.getSupplierLeadTimeAnalysis(organizationId);
    const supplierMap = new Map(supplierLeadTimes.map(s => [s.supplier_id, s]));

    const recommendations = [];

    for (const item of inventoryItems) {
      // Get primary supplier for this product
      const supplierLink = await this.ds.getRepository('supplier_product_links').findOne({
        where: { product_id: item.product_id, is_primary: true },
        relations: ['supplier'],
      });

      const supplier = supplierLink?.supplier;
      const leadTimeData = supplier ? supplierMap.get(supplier.id) : null;
      const leadTime = leadTimeData?.avg_lead_time_days || 14;
      const onTimeRate = leadTimeData?.on_time_delivery_rate || 0.8;

      // Calculate reorder point: avg daily demand * lead time * safety factor
      const dailyDemand = await this.getAverageDailyDemand(organizationId, item.product_id, 90);
      const safetyFactor = onTimeRate < 0.9 ? 1.5 : 1.2;
      const reorderPoint = Math.ceil(dailyDemand * leadTime * safetyFactor);
      const recommendedOrderQty = Math.max(reorderPoint * 2, item.reorder_point || 0);

      const currentStock = Number(item.quantity_available);
      const urgency = currentStock <= 0 ? 'critical' :
        currentStock <= reorderPoint * 0.5 ? 'high' :
        currentStock <= reorderPoint ? 'medium' : 'low';

      recommendations.push({
        product_id: item.product_id,
        product_name: item.product?.name || 'Unknown',
        current_stock: currentStock,
        reorder_point: reorderPoint,
        recommended_order_qty: recommendedOrderQty,
        supplier_id: supplier?.id || '',
        supplier_name: supplier?.name || 'Unknown',
        lead_time_days: Math.round(leadTime),
        urgency,
      });
    }

    return recommendations.sort((a, b) => {
      const urgencyOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      return urgencyOrder[a.urgency] - urgencyOrder[b.urgency];
    });
  }

  private async getAverageDailyDemand(organizationId: string, productId: string, days: number): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    const movements = await this.movementRepo.createQueryBuilder('movement')
      .leftJoin(InventoryItem, 'item', 'item.id = movement.item_id')
      .leftJoin(Warehouse, 'warehouse', 'warehouse.id = movement.warehouse_id')
      .where('warehouse.organization_id = :org', { org: organizationId })
      .andWhere('item.product_id = :productId', { productId })
      .andWhere('movement.created_at >= :cutoff', { cutoff: cutoffDate })
      .andWhere('movement.movement_type IN (:...types)', {
        types: ['out'],
      })
      .select('SUM(ABS(movement.quantity))', 'total')
      .getRawOne();

    const total = Number(movements?.total || 0);
    return total / days;
  }
}
