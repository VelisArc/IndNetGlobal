import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { Product } from '../../catalog/entities/product.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { OrderItem } from '../../procurement/entities/order-item.entity';
import { InventoryItem } from '../../inventory/entities';
import { Shipment } from '../../shipment/entities/shipment.entity';

import {
  DemandSignal,
  DemandSignalSource,
  DemandSignalType,
  DemandSignalConfidence,
} from '../entities';

@Injectable()
export class DemandSensingEngine {
  private readonly logger = new Logger(DemandSensingEngine.name);

  constructor(
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    @InjectRepository(DemandSignal)
    private readonly signalRepo: Repository<DemandSignal>,
  ) {}

  async detect(organizationId: string): Promise<DemandSignal[]> {
    const signals: DemandSignal[] = [];

    // 1. Historical demand analysis
    const historicalSignals = await this.analyzeHistoricalDemand(organizationId);
    signals.push(...historicalSignals);

    // 2. Inventory-based signals
    const inventorySignals = await this.analyzeInventorySignals(organizationId);
    signals.push(...inventorySignals);

    // 3. Purchase order pipeline signals
    const poSignals = await this.analyzePOPipeline(organizationId);
    signals.push(...poSignals);

    // 4. Shipment/delivery signals
    const shipmentSignals = await this.analyzeShipmentSignals(organizationId);
    signals.push(...shipmentSignals);

    // 5. Seasonal pattern detection
    const seasonalSignals = await this.detectSeasonalPatterns(organizationId);
    signals.push(...seasonalSignals);

    // Save signals
    for (const signal of signals) {
      await this.signalRepo.save(
        this.signalRepo.create({
          ...signal,
          organization_id: organizationId,
        }),
      );
    }

    return signals;
  }

  private async analyzeHistoricalDemand(organizationId: string): Promise<Partial<DemandSignal>[]> {
    const signals: Partial<DemandSignal>[] = [];

    // Get products with order history
    const products = await this.productRepo
      .createQueryBuilder('p')
      .leftJoin('p.orderItems', 'oi')
      .leftJoin('oi.order', 'po')
      .where('po.organization_id = :orgId', { orgId: organizationId })
      .andWhere('po.order_date >= :date', { date: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) })
      .groupBy('p.id')
      .having('COUNT(oi.id) > 5')
      .select(['p.id', 'p.name', 'p.category_id'])
      .getMany();

    for (const product of products) {
      // Get monthly demand for last 12 months
      const monthlyDemand = await this.getMonthlyDemand(organizationId, product.id);
      
      if (monthlyDemand.length < 6) continue;

      // Calculate trend
      const recent3Months = monthlyDemand.slice(-3).reduce((a, b) => a + b, 0) / 3;
      const previous3Months = monthlyDemand.slice(-6, -3).reduce((a, b) => a + b, 0) / 3;
      const baseline = monthlyDemand.reduce((a, b) => a + b, 0) / monthlyDemand.length;

      const change = recent3Months - baseline;
      const changePct = baseline > 0 ? (change / baseline) * 100 : 0;

      if (Math.abs(changePct) > 15) {
        let signalType: DemandSignalType;
        let confidence: DemandSignalConfidence;

        if (changePct > 25) {
          signalType = DemandSignalType.DEMAND_INCREASE;
          confidence = DemandSignalConfidence.HIGH;
        } else if (changePct > 15) {
          signalType = DemandSignalType.DEMAND_INCREASE;
          confidence = DemandSignalConfidence.MEDIUM;
        } else if (changePct < -25) {
          signalType = DemandSignalType.DEMAND_DECREASE;
          confidence = DemandSignalConfidence.HIGH;
        } else {
          signalType = DemandSignalType.DEMAND_DECREASE;
          confidence = DemandSignalConfidence.MEDIUM;
        }

        signals.push({
          product_id: product.id,
          category_id: product.category_id,
          signal_type: signalType,
          source: DemandSignalSource.HISTORICAL_SALES,
          signal_date: new Date(),
          period_start: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
          period_end: new Date(),
          current_demand: recent3Months,
          predicted_demand: recent3Months * 1.1,
          baseline_demand: baseline,
          demand_change: change,
          demand_change_percentage: changePct,
          confidence,
          confidence_score: confidence === DemandSignalConfidence.HIGH ? 85 : 70,
          signal_strength: Math.min(1, Math.abs(changePct) / 50),
          contributing_factors: [
            { factor: 'Historical trend', impact: changePct > 0 ? 'positive' : 'negative', strength: Math.abs(changePct) },
          ],
          supporting_data: { monthly_demand: monthlyDemand },
          urgency: Math.abs(changePct) > 30 ? 'high' : 'medium',
          time_horizon_days: 30,
        });
      }

      // Detect volatility
      const volatility = this.calculateVolatility(monthlyDemand);
      if (volatility > 0.4) {
        signals.push({
          product_id: product.id,
          category_id: product.category_id,
          signal_type: DemandSignalType.DEMAND_VOLATILITY,
          source: DemandSignalSource.HISTORICAL_SALES,
          signal_date: new Date(),
          period_start: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
          period_end: new Date(),
          current_demand: monthlyDemand[monthlyDemand.length - 1],
          baseline_demand: baseline,
          demand_change: 0,
          demand_change_percentage: 0,
          confidence: DemandSignalConfidence.MEDIUM,
          confidence_score: 65,
          signal_strength: volatility,
          contributing_factors: [
            { factor: 'High demand volatility', impact: 'risk', strength: volatility },
          ],
          supporting_data: { volatility_index: volatility, monthly_demand: monthlyDemand },
          urgency: 'medium',
          time_horizon_days: 60,
        });
      }
    }

    return signals;
  }

  private async getMonthlyDemand(organizationId: string, productId: string): Promise<number[]> {
    const monthlyDemand: number[] = [];
    const now = new Date();

    for (let i = 11; i >= 0; i--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);

      const demand = await this.orderItemRepo
        .createQueryBuilder('oi')
        .leftJoin('oi.order', 'po')
        .where('po.organization_id = :orgId', { orgId: organizationId })
        .andWhere('oi.product_id = :productId', { productId })
        .andWhere('po.order_date BETWEEN :start AND :end', { start: monthStart, end: monthEnd })
        .select('SUM(oi.quantity)', 'total')
        .getRawOne();

      monthlyDemand.push(Number(demand?.total || 0));
    }

    return monthlyDemand;
  }

  private calculateVolatility(demand: number[]): number {
    if (demand.length < 3) return 0;
    const mean = demand.reduce((a, b) => a + b, 0) / demand.length;
    if (mean === 0) return 0;
    const variance = demand.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / demand.length;
    return Math.sqrt(variance) / mean; // Coefficient of variation
  }

  private async analyzeInventorySignals(organizationId: string): Promise<Partial<DemandSignal>[]> {
    const signals: Partial<DemandSignal>[] = [];

    // Low stock signals
    const lowStockItems = await this.inventoryRepo.find({
      where: {
        organization_id: organizationId,
        is_active: true,
      },
    });

    for (const item of lowStockItems) {
      const availableQty = Number(item.available_quantity || item.quantity_on_hand || 0);
      const reorderPoint = Number(item.reorder_point || 0);
      const maxStock = Number(item.max_stock || 0);

      if (reorderPoint > 0 && availableQty <= reorderPoint) {
        const severity = availableQty <= reorderPoint * 0.5 ? 'critical' : 'high';
        
        signals.push({
          product_id: item.product_id,
          signal_type: DemandSignalType.STOCKOUT_RISK,
          source: DemandSignalSource.INVENTORY_MOVEMENTS,
          signal_date: new Date(),
          period_start: new Date(),
          period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          current_demand: availableQty,
          predicted_demand: 0,
          baseline_demand: reorderPoint,
          demand_change: availableQty - reorderPoint,
          demand_change_percentage: reorderPoint > 0 ? ((availableQty - reorderPoint) / reorderPoint) * 100 : 0,
          confidence: DemandSignalConfidence.HIGH,
          confidence_score: 90,
          signal_strength: 1 - (availableQty / reorderPoint),
          contributing_factors: [
            { factor: 'Inventory below reorder point', impact: 'negative', strength: 1 - availableQty / reorderPoint },
          ],
          supporting_data: { available_qty: availableQty, reorder_point: reorderPoint, max_stock: maxStock },
          urgency: severity,
          time_horizon_days: severity === 'critical' ? 7 : 14,
        });
      }

      // Overstock signals
      if (maxStock > 0 && availableQty > maxStock * 1.2) {
        signals.push({
          product_id: item.product_id,
          signal_type: DemandSignalType.OVERSTOCK_RISK,
          source: DemandSignalSource.INVENTORY_MOVEMENTS,
          signal_date: new Date(),
          period_start: new Date(),
          period_end: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
          current_demand: availableQty,
          predicted_demand: availableQty * 0.8,
          baseline_demand: maxStock,
          demand_change: availableQty - maxStock,
          demand_change_percentage: maxStock > 0 ? ((availableQty - maxStock) / maxStock) * 100 : 0,
          confidence: DemandSignalConfidence.MEDIUM,
          confidence_score: 70,
          signal_strength: (availableQty / maxStock) - 1,
          contributing_factors: [
            { factor: 'Inventory exceeds maximum level', impact: 'negative', strength: (availableQty / maxStock) - 1 },
          ],
          supporting_data: { available_qty: availableQty, max_stock: maxStock },
          urgency: 'low',
          time_horizon_days: 90,
        });
      }
    }

    return signals;
  }

  private async analyzePOPipeline(organizationId: string): Promise<Partial<DemandSignal>[]> {
    const signals: Partial<DemandSignal>[] = [];

    // Get open POs grouped by product
    const openPOs = await this.orderItemRepo
      .createQueryBuilder('oi')
      .leftJoin('oi.order', 'po')
      .where('po.organization_id = :orgId', { orgId: organizationId })
      .andWhere('po.status IN (:...statuses)', { statuses: ['approved', 'sent', 'acknowledged', 'partial'] })
      .select(['oi.product_id', 'SUM(oi.quantity - oi.received_quantity) as open_qty', 'COUNT(DISTINCT po.id) as po_count'])
      .groupBy('oi.product_id')
      .getRawMany();

    for (const po of openPOs) {
      const openQty = Number(po.open_qty);
      if (openQty <= 0) continue;

      // Check if delivery is delayed
      const delayedPOs = await this.orderItemRepo
        .createQueryBuilder('oi')
        .leftJoin('oi.order', 'po')
        .where('po.organization_id = :orgId', { orgId: organizationId })
        .andWhere('oi.product_id = :productId', { product_id: po.product_id })
        .andWhere('po.status IN (:...statuses)', { statuses: ['approved', 'sent', 'acknowledged'] })
        .andWhere('po.expected_delivery_date < :now', { now: new Date() })
        .getCount();

      if (delayedPOs > 0) {
        signals.push({
          product_id: po.product_id,
          signal_type: DemandSignalType.DEMAND_SHIFT,
          source: DemandSignalSource.PURCHASE_ORDERS,
          signal_date: new Date(),
          period_start: new Date(),
          period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          current_demand: openQty,
          predicted_demand: openQty,
          baseline_demand: 0,
          demand_change: 0,
          demand_change_percentage: 0,
          confidence: DemandSignalConfidence.HIGH,
          confidence_score: 85,
          signal_strength: 0.8,
          contributing_factors: [
            { factor: `${delayedPOs} delayed purchase orders`, impact: 'risk', strength: 0.8 },
          ],
          supporting_data: { open_qty: openQty, delayed_pos: delayedPOs },
          urgency: 'high',
          time_horizon_days: 14,
        });
      }
    }

    return signals;
  }

  private async analyzeShipmentSignals(organizationId: string): Promise<Partial<DemandSignal>[]> {
    const signals: Partial<DemandSignal>[] = [];

    // Recent shipments - analyze delivery performance
    const recentShipments = await this.shipmentRepo.find({
      where: {
        organization_id: organizationId,
        shipped_date: Between(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), new Date()),
      },
      relations: ['items'],
    });

    // Group by product and check for patterns
    const productShipments = new Map<string, any[]>();
    for (const shipment of recentShipments) {
      for (const item of shipment.items) {
        if (!productShipments.has(item.product_id)) {
          productShipments.set(item.product_id, []);
        }
        productShipments.get(item.product_id)!.push({
          product_id: item.product_id,
          quantity: item.quantity,
          status: shipment.status,
          shipped_date: shipment.shipped_date,
          delivered_date: shipment.delivered_date,
        });
      }
    }

    for (const [productId, shipments] of productShipments) {
      const delayed = shipments.filter(s => 
        s.delivered_date && s.shipped_date && 
        new Date(s.delivered_date) > new Date(s.shipped_date.getTime() + 7 * 24 * 60 * 60 * 1000)
      ).length;

      if (delayed / shipments.length > 0.3) {
        signals.push({
          product_id: productId,
          signal_type: DemandSignalType.DEMAND_SHIFT,
          source: DemandSignalSource.INVENTORY_MOVEMENTS,
          signal_date: new Date(),
          period_start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          period_end: new Date(),
          current_demand: shipments.reduce((a, s) => a + s.quantity, 0),
          baseline_demand: 0,
          demand_change: 0,
          demand_change_percentage: 0,
          confidence: DemandSignalConfidence.MEDIUM,
          confidence_score: 70,
          signal_strength: delayed / shipments.length,
          contributing_factors: [
            { factor: `${delayed}/${shipments.length} delayed deliveries`, impact: 'risk', strength: delayed / shipments.length },
          ],
          supporting_data: { total_shipments: shipments.length, delayed_count: delayed },
          urgency: 'medium',
          time_horizon_days: 30,
        });
      }
    }

    return signals;
  }

  private async detectSeasonalPatterns(organizationId: string): Promise<Partial<DemandSignal>[]> {
    const signals: Partial<DemandSignal>[] = [];

    // Get products with at least 2 years of data
    const products = await this.productRepo
      .createQueryBuilder('p')
      .leftJoin('p.orderItems', 'oi')
      .leftJoin('oi.order', 'po')
      .where('po.organization_id = :orgId', { orgId: organizationId })
      .andWhere('po.order_date >= :date', { date: new Date(Date.now() - 730 * 24 * 60 * 60 * 1000) })
      .groupBy('p.id')
      .having('COUNT(DISTINCT EXTRACT(MONTH FROM po.order_date)) >= 6')
      .select(['p.id', 'p.name', 'p.category_id'])
      .getMany();

    const currentMonth = new Date().getMonth();

    for (const product of products) {
      // Get monthly demand for last 24 months
      const monthlyDemand = await this.getMonthlyDemandExtended(organizationId, product.id, 24);
      
      if (monthlyDemand.length < 12) continue;

      // Detect seasonal pattern for current month
      const currentMonthDemands = monthlyDemand.filter((_, i) => (i % 12) === currentMonth);
      if (currentMonthDemands.length < 2) continue;

      const avgCurrentMonth = currentMonthDemands.reduce((a, b) => a + b, 0) / currentMonthDemands.length;
      const overallAvg = monthlyDemand.reduce((a, b) => a + b, 0) / monthlyDemand.length;
      
      if (overallAvg === 0) continue;

      const seasonalIndex = avgCurrentMonth / overallAvg;
      
      if (seasonalIndex > 1.3) {
        signals.push({
          product_id: product.id,
          category_id: product.category_id,
          signal_type: DemandSignalType.SEASONAL,
          source: DemandSignalSource.SEASONAL,
          signal_date: new Date(),
          period_start: new Date(new Date().getFullYear(), currentMonth, 1),
          period_end: new Date(new Date().getFullYear(), currentMonth + 1, 0),
          current_demand: monthlyDemand[monthlyDemand.length - 1],
          predicted_demand: overallAvg * seasonalIndex,
          baseline_demand: overallAvg,
          demand_change: overallAvg * (seasonalIndex - 1),
          demand_change_percentage: (seasonalIndex - 1) * 100,
          confidence: DemandSignalConfidence.HIGH,
          confidence_score: 80,
          signal_strength: Math.min(1, (seasonalIndex - 1) / 0.5),
          contributing_factors: [
            { factor: `Seasonal demand increase (index: ${seasonalIndex.toFixed(2)})`, impact: 'positive', strength: seasonalIndex - 1 },
          ],
          supporting_data: { seasonal_index: seasonalIndex, historical_months: currentMonthDemands },
          urgency: 'medium',
          time_horizon_days: 30,
        });
      } else if (seasonalIndex < 0.7) {
        signals.push({
          product_id: product.id,
          category_id: product.category_id,
          signal_type: DemandSignalType.SEASONAL,
          source: DemandSignalSource.SEASONAL,
          signal_date: new Date(),
          period_start: new Date(new Date().getFullYear(), currentMonth, 1),
          period_end: new Date(new Date().getFullYear(), currentMonth + 1, 0),
          current_demand: monthlyDemand[monthlyDemand.length - 1],
          predicted_demand: overallAvg * seasonalIndex,
          baseline_demand: overallAvg,
          demand_change: overallAvg * (seasonalIndex - 1),
          demand_change_percentage: (seasonalIndex - 1) * 100,
          confidence: DemandSignalConfidence.HIGH,
          confidence_score: 80,
          signal_strength: Math.min(1, (1 - seasonalIndex) / 0.3),
          contributing_factors: [
            { factor: `Seasonal demand decrease (index: ${seasonalIndex.toFixed(2)})`, impact: 'negative', strength: 1 - seasonalIndex },
          ],
          supporting_data: { seasonal_index: seasonalIndex, historical_months: currentMonthDemands },
          urgency: 'low',
          time_horizon_days: 30,
        });
      }
    }

    return signals;
  }

  private async getMonthlyDemandExtended(organizationId: string, productId: string, months: number): Promise<number[]> {
    const monthlyDemand: number[] = [];
    const now = new Date();

    for (let i = months - 1; i >= 0; i--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);

      const demand = await this.orderItemRepo
        .createQueryBuilder('oi')
        .leftJoin('oi.order', 'po')
        .where('po.organization_id = :orgId', { orgId: organizationId })
        .andWhere('oi.product_id = :productId', { productId })
        .andWhere('po.order_date BETWEEN :start AND :end', { start: monthStart, end: monthEnd })
        .select('SUM(oi.quantity)', 'total')
        .getRawOne();

      monthlyDemand.push(Number(demand?.total || 0));
    }

    return monthlyDemand;
  }
}