import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  InventoryEntity,
} from '../../wms/entities/inventory.entity';
import {
  WarehouseEntity,
} from '../../wms/entities/warehouse.entity';
import {
  WarehouseZoneEntity,
} from '../../wms/entities/warehouse-zone.entity';
import {
  LocationEntity,
} from '../../wms/entities/location.entity';

export enum InventoryOptimizationType {
  REPLENISHMENT = 'replenishment',
  REBALANCING = 'rebalancing',
  SAFETY_STOCK = 'safety_stock',
  EXPIRY_MANAGEMENT = 'expiry_management',
  DEAD_STOCK = 'dead_stock',
  SPACE_UTILIZATION = 'space_utilization',
  ABC_RECLASSIFICATION = 'abc_reclassification',
}

export interface OptimizationRecommendation {
  id: string;
  type: InventoryOptimizationType;
  priority: 'critical' | 'high' | 'medium' | 'low';
  skuId: string;
  skuName: string;
  currentLocationId?: string;
  recommendedAction: string;
  details: {
    currentValue: any;
    recommendedValue: any;
    expectedBenefit: {
      costSavings?: number;
      serviceLevelImprovement?: number;
      spaceFreed?: number;
      wasteReduction?: number;
    };
    reasoning: string;
  };
  estimatedEffort: 'low' | 'medium' | 'high';
  requiresApproval: boolean;
}

export interface InventoryOptimizationResult {
  warehouseId: string;
  generatedAt: Date;
  analysisPeriodDays: number;
  recommendations: OptimizationRecommendation[];
  summary: {
    totalRecommendations: number;
    byType: Record<InventoryOptimizationType, number>;
    byPriority: Record<string, number>;
    estimatedTotalSavings: number;
    estimatedSpaceFreed: number;
  };
}

export interface ReplenishmentRule {
  skuId: string;
  minQuantity: number;
  maxQuantity: number;
  reorderPoint: number;
  reorderQuantity: number;
  leadTimeDays: number;
  safetyStockDays: number;
  preferredSourceZone?: string;
  preferredSourceLocation?: string;
}

export interface RebalancingPlan {
  skuId: string;
  fromZoneId: string;
  fromLocationId: string;
  toZoneId: string;
  toLocationId: string;
  quantity: number;
  reason: string;
}

@Injectable()
export class InventoryOptimizationService {
  private readonly logger = new Logger(InventoryOptimizationService.name);

  constructor(
    @InjectRepository(InventoryEntity)
    private readonly inventoryRepo: Repository<InventoryEntity>,
    @InjectRepository(WarehouseEntity)
    private readonly warehouseRepo: Repository<WarehouseEntity>,
    @InjectRepository(WarehouseZoneEntity)
    private readonly zoneRepo: Repository<WarehouseZoneEntity>,
    @InjectRepository(LocationEntity)
    private readonly locationRepo: Repository<LocationEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async runOptimization(
    warehouseId: string,
    types: InventoryOptimizationType[] = Object.values(InventoryOptimizationType),
    analysisPeriodDays = 90,
  ): Promise<InventoryOptimizationResult> {
    const warehouse = await this.warehouseRepo.findOne({ where: { id: warehouseId } });
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    this.logger.log(`Running inventory optimization for warehouse ${warehouseId} with types: ${types.join(', ')}`);

    const allRecommendations: OptimizationRecommendation[] = [];

    // Run each optimization type
    for (const type of types) {
      try {
        const recommendations = await this.runOptimizationType(warehouseId, type, analysisPeriodDays);
        allRecommendations.push(...recommendations);
      } catch (error) {
        this.logger.error(`Optimization type ${type} failed:`, error);
      }
    }

    // Sort by priority
    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    allRecommendations.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

    // Calculate summary
    const summary = this.calculateSummary(allRecommendations);

    const result: InventoryOptimizationResult = {
      warehouseId,
      generatedAt: new Date(),
      analysisPeriodDays,
      recommendations: allRecommendations,
      summary,
    };

    this.eventEmitter.emit('warehouse.inventory.optimized', {
      warehouseId,
      recommendationCount: allRecommendations.length
    });

    return result;
  }

  async getReplenishmentRules(warehouseId: string): Promise<ReplenishmentRule[]> {
    // Get SKUs with velocity data
    const skus = await this.getSKUVelocityData(warehouseId);

    const rules: ReplenishmentRule[] = [];

    for (const sku of skus) {
      const avgDailyVelocity = sku.velocity / 30; // 30 days
      const leadTimeDays = sku.lead_time_days || 7;
      const safetyStockDays = this.calculateSafetyStockDays(sku);

      const reorderPoint = Math.ceil(avgDailyVelocity * (leadTimeDays + safetyStockDays));
      const reorderQuantity = Math.ceil(avgDailyVelocity * 30); // 30 days supply
      const maxQuantity = reorderQuantity * 2;
      const minQuantity = reorderPoint;

      rules.push({
        skuId: sku.sku_id,
        minQuantity,
        maxQuantity,
        reorderPoint,
        reorderQuantity,
        leadTimeDays,
        safetyStockDays,
        preferredSourceZone: sku.preferred_source_zone,
        preferredSourceLocation: sku.preferred_source_location,
      });
    }

    return rules;
  }

  async generateReplenishmentTasks(warehouseId: string): Promise<Array<{
    skuId: string;
    currentQuantity: number;
    reorderPoint: number;
    recommendedQuantity: number;
    sourceLocationId?: string;
    destinationLocationId?: string;
    priority: 'critical' | 'high' | 'medium' | 'low';
  }>> {
    const rules = await this.getReplenishmentRules(warehouseId);
    const tasks = [];

    for (const rule of rules) {
      const inventory = await this.inventoryRepo.findOne({
        where: { warehouse_id: warehouseId, product_id: rule.skuId },
        order: { quantity_on_hand: 'ASC' },
      });

      if (!inventory) continue;

      const totalQuantity = await this.getTotalSKUQuantity(warehouseId, rule.skuId);

      if (totalQuantity <= rule.reorderPoint) {
        const shortage = rule.maxQuantity - totalQuantity;
        tasks.push({
          skuId: rule.skuId,
          currentQuantity: totalQuantity,
          reorderPoint: rule.reorderPoint,
          recommendedQuantity: Math.min(shortage, rule.reorderQuantity),
          sourceLocationId: rule.preferredSourceLocation,
          destinationLocationId: inventory.location_id,
          priority: totalQuantity === 0 ? 'critical' : totalQuantity < rule.minQuantity ? 'high' : 'medium',
        });
      }
    }

    return tasks.sort((a, b) => {
      const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });
  }

  async generateRebalancingPlan(warehouseId: string): Promise<RebalancingPlan[]> {
    const zones = await this.zoneRepo.find({ where: { warehouse_id: warehouseId } });
    const plans: RebalancingPlan[] = [];

    for (const zone of zones) {
      // Check zone utilization
      const utilization = await this.getZoneUtilization(warehouseId, zone.id);

      if (utilization > 90) {
        // Zone overfull - move slow movers out
        const slowMovers = await this.getSlowMoversInZone(warehouseId, zone.id);
        const targetZones = await Promise.all(
          zones
            .filter((candidate) => candidate.id !== zone.id)
            .map(async (candidate) => ({
              zone: candidate,
              utilization: await this.getZoneUtilization(warehouseId, candidate.id),
            })),
        );
        targetZones.sort((a, b) => a.utilization - b.utilization);

        for (const sku of slowMovers) {
          for (const { zone: targetZone, utilization: targetUtilization } of targetZones) {
            if (targetUtilization < 80) {
              const targetLocation = await this.findAvailableLocation(targetZone.id, sku.dimensions);
              if (targetLocation) {
                const unitVolume = Math.max(Number(sku.unitVolume) || 0, 0.000001);
                const freeVolume = Math.max(
                  Number(targetLocation.max_volume_cubic_m || 0) - Number(targetLocation.current_volume_cubic_m || 0),
                  0,
                );
                plans.push({
                  skuId: sku.skuId,
                  fromZoneId: zone.id,
                  fromLocationId: sku.locationId,
                  toZoneId: targetZone.id,
                  toLocationId: targetLocation.id,
                  quantity: Math.min(Number(sku.quantity) || 0, Math.floor(freeVolume / unitVolume)),
                  reason: `Rebalance from overfull zone ${zone.name} (${utilization.toFixed(1)}%) to ${targetZone.name} (${targetUtilization.toFixed(1)}%)`,
                });
                break;
              }
            }
          }
        }
      }
    }

    return plans;
  }

  async identifyDeadStock(warehouseId: string, noMovementDays = 180): Promise<OptimizationRecommendation[]> {
    const cutoffDate = new Date(Date.now() - noMovementDays * 86400000);

    const deadStock = await this.inventoryRepo
      .createQueryBuilder('inv')
      .leftJoinAndSelect('inv.product', 'product')
      .where('inv.warehouse_id = :warehouseId', { warehouseId })
      // The WMS inventory row has no movement timestamp. updated_at is the
      // available, honest proxy for when the stock record last changed.
      .andWhere('inv.updated_at < :cutoffDate', { cutoffDate })
      .andWhere('inv.quantity_on_hand > 0')
      .getMany();

    return deadStock.map(inv => ({
      id: `deadstock_${inv.product_id}_${inv.id}`,
      type: InventoryOptimizationType.DEAD_STOCK,
      priority: 'medium' as const,
      skuId: inv.product_id,
      skuName: inv.product?.name || inv.product?.sku || inv.product_id,
      currentLocationId: inv.location_id,
      recommendedAction: 'Consider liquidation, donation, or return to vendor',
      details: {
        currentValue: { quantity: inv.quantity_on_hand, lastInventoryUpdate: inv.updated_at },
        recommendedValue: { action: 'liquidate' },
        expectedBenefit: {
          spaceFreed: Number(inv.quantity_on_hand) * this.getProductUnitVolume(inv.product),
          costSavings: inv.quantity_on_hand * (inv.unit_cost || 0) * 0.1, // 10% carrying cost
        },
        reasoning: `Inventory record has not changed for ${noMovementDays}+ days; movement history is not stored on this WMS row`,
      },
      estimatedEffort: 'medium',
      requiresApproval: true,
    }));
  }

  async identifyExpiringStock(warehouseId: string, warningDays = 30): Promise<OptimizationRecommendation[]> {
    const warningDate = new Date(Date.now() + warningDays * 86400000);

    const expiringStock = await this.inventoryRepo
      .createQueryBuilder('inv')
      .leftJoinAndSelect('inv.product', 'product')
      .where('inv.warehouse_id = :warehouseId', { warehouseId })
      .andWhere('inv.expiry_date IS NOT NULL')
      .andWhere('inv.expiry_date <= :warningDate', { warningDate })
      .andWhere('inv.quantity_on_hand > 0')
      .getMany();

    return expiringStock.map(inv => {
      const daysToExpiry = Math.ceil((inv.expiry_date!.getTime() - Date.now()) / 86400000);
      const priority = daysToExpiry <= 7 ? 'critical' : daysToExpiry <= 14 ? 'high' : 'medium';

      return {
        id: `expiry_${inv.product_id}_${inv.id}`,
        type: InventoryOptimizationType.EXPIRY_MANAGEMENT,
        priority,
        skuId: inv.product_id,
        skuName: inv.product?.name || inv.product?.sku || inv.product_id,
        currentLocationId: inv.location_id,
        recommendedAction: daysToExpiry <= 7
          ? 'Immediate removal - expire within 7 days'
          : 'Prioritize for picking/shipping',
        details: {
          currentValue: { quantity: inv.quantity_on_hand, expiryDate: inv.expiry_date, daysToExpiry },
          recommendedValue: { action: daysToExpiry <= 7 ? 'remove' : 'prioritize' },
          expectedBenefit: {
            wasteReduction: inv.quantity_on_hand * (inv.unit_cost || 0),
          },
          reasoning: `Expires in ${daysToExpiry} days`,
        },
        estimatedEffort: 'low',
        requiresApproval: daysToExpiry <= 7,
      };
    });
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async runDailyOptimization(): Promise<void> {
    const warehouses = await this.warehouseRepo.find({ where: { is_active: true } });

    for (const warehouse of warehouses) {
      try {
        // Run critical optimizations daily
        await this.runOptimization(warehouse.id, [
          InventoryOptimizationType.EXPIRY_MANAGEMENT,
          InventoryOptimizationType.REPLENISHMENT,
        ], 30);
      } catch (error) {
        this.logger.error(`Daily optimization failed for warehouse ${warehouse.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async runWeeklyOptimization(): Promise<void> {
    const warehouses = await this.warehouseRepo.find({ where: { is_active: true } });

    for (const warehouse of warehouses) {
      try {
        // Run full optimization weekly
        await this.runOptimization(warehouse.id, Object.values(InventoryOptimizationType), 90);
      } catch (error) {
        this.logger.error(`Weekly optimization failed for warehouse ${warehouse.id}:`, error);
      }
    }
  }

  // ============================================================
  // Private Methods
  // ============================================================

  private async runOptimizationType(
    warehouseId: string,
    type: InventoryOptimizationType,
    analysisPeriodDays: number,
  ): Promise<OptimizationRecommendation[]> {
    switch (type) {
      case InventoryOptimizationType.REPLENISHMENT:
        return this.optimizeReplenishment(warehouseId);
      case InventoryOptimizationType.REBALANCING:
        return this.optimizeRebalancing(warehouseId);
      case InventoryOptimizationType.SAFETY_STOCK:
        return this.optimizeSafetyStock(warehouseId, analysisPeriodDays);
      case InventoryOptimizationType.EXPIRY_MANAGEMENT:
        return this.identifyExpiringStock(warehouseId);
      case InventoryOptimizationType.DEAD_STOCK:
        return this.identifyDeadStock(warehouseId);
      case InventoryOptimizationType.SPACE_UTILIZATION:
        return this.optimizeSpaceUtilization(warehouseId);
      case InventoryOptimizationType.ABC_RECLASSIFICATION:
        return this.optimizeABCClassification(warehouseId, analysisPeriodDays);
      default:
        return [];
    }
  }

  private async optimizeReplenishment(warehouseId: string): Promise<OptimizationRecommendation[]> {
    const tasks = await this.generateReplenishmentTasks(warehouseId);

    return tasks.map(task => ({
      id: `replenish_${task.skuId}_${Date.now()}`,
      type: InventoryOptimizationType.REPLENISHMENT,
      priority: task.priority,
      skuId: task.skuId,
      skuName: '', // Would fetch from catalog
      recommendedAction: `Replenish ${task.recommendedQuantity} units`,
      details: {
        currentValue: { quantity: task.currentQuantity },
        recommendedValue: { quantity: task.currentQuantity + task.recommendedQuantity },
        expectedBenefit: { serviceLevelImprovement: 10 },
        reasoning: `Below reorder point (${task.reorderPoint})`,
      },
      estimatedEffort: 'low',
      requiresApproval: false,
    }));
  }

  private async optimizeRebalancing(warehouseId: string): Promise<OptimizationRecommendation[]> {
    const plans = await this.generateRebalancingPlan(warehouseId);

    return plans.map(plan => ({
      id: `rebalance_${plan.skuId}_${Date.now()}`,
      type: InventoryOptimizationType.REBALANCING,
      priority: 'medium' as const,
      skuId: plan.skuId,
      skuName: '',
      currentLocationId: plan.fromLocationId,
      recommendedAction: `Move ${plan.quantity} units from ${plan.fromZoneId} to ${plan.toZoneId}`,
      details: {
        currentValue: { zone: plan.fromZoneId },
        recommendedValue: { zone: plan.toZoneId },
        expectedBenefit: { spaceFreed: plan.quantity },
        reasoning: plan.reason,
      },
      estimatedEffort: 'medium',
      requiresApproval: true,
    }));
  }

  private async optimizeSafetyStock(warehouseId: string, analysisPeriodDays: number): Promise<OptimizationRecommendation[]> {
    const skus = await this.getSKUVelocityData(warehouseId);
    const recommendations: OptimizationRecommendation[] = [];

    for (const sku of skus) {
      const currentSafetyStock = sku.safety_stock_days || 7;
      const optimalSafetyStock = this.calculateSafetyStockDays(sku);

      if (Math.abs(currentSafetyStock - optimalSafetyStock) > 2) {
        recommendations.push({
          id: `safetystock_${sku.sku_id}_${Date.now()}`,
          type: InventoryOptimizationType.SAFETY_STOCK,
          priority: optimalSafetyStock > currentSafetyStock ? 'high' : 'medium',
          skuId: sku.sku_id,
          skuName: '',
          recommendedAction: `Adjust safety stock from ${currentSafetyStock} to ${optimalSafetyStock} days`,
          details: {
            currentValue: { safetyStockDays: currentSafetyStock },
            recommendedValue: { safetyStockDays: optimalSafetyStock },
            expectedBenefit: {
              serviceLevelImprovement: optimalSafetyStock > currentSafetyStock ? 5 : 0,
              costSavings: optimalSafetyStock < currentSafetyStock ? 100 : 0,
            },
            reasoning: `Demand variability analysis suggests ${optimalSafetyStock} days safety stock`,
          },
          estimatedEffort: 'low',
          requiresApproval: true,
        });
      }
    }

    return recommendations;
  }

  private async optimizeSpaceUtilization(warehouseId: string): Promise<OptimizationRecommendation[]> {
    const zones = await this.zoneRepo.find({ where: { warehouse_id: warehouseId } });
    const recommendations: OptimizationRecommendation[] = [];

    for (const zone of zones) {
      const utilization = await this.getZoneUtilization(warehouseId, zone.id);

      if (utilization > 95) {
        recommendations.push({
          id: `space_${zone.id}_${Date.now()}`,
          type: InventoryOptimizationType.SPACE_UTILIZATION,
          priority: 'critical',
          skuId: '',
          skuName: `Zone ${zone.name}`,
          recommendedAction: `Zone at ${utilization.toFixed(1)}% capacity - immediate action required`,
          details: {
            currentValue: { utilization: `${utilization.toFixed(1)}%` },
            recommendedValue: { utilization: '< 85%' },
            expectedBenefit: { spaceFreed: 0 },
            reasoning: 'Zone critically full, may block operations',
          },
          estimatedEffort: 'high',
          requiresApproval: true,
        });
      } else if (utilization < 30) {
        recommendations.push({
          id: `space_${zone.id}_${Date.now()}`,
          type: InventoryOptimizationType.SPACE_UTILIZATION,
          priority: 'low',
          skuId: '',
          skuName: `Zone ${zone.name}`,
          recommendedAction: `Zone at ${utilization.toFixed(1)}% capacity - consider consolidation`,
          details: {
            currentValue: { utilization: `${utilization.toFixed(1)}%` },
            recommendedValue: { utilization: '> 50%' },
            expectedBenefit: { costSavings: 1000 },
            reasoning: 'Zone underutilized, potential for consolidation',
          },
          estimatedEffort: 'medium',
          requiresApproval: false,
        });
      }
    }

    return recommendations;
  }

  private async optimizeABCClassification(warehouseId: string, analysisPeriodDays: number): Promise<OptimizationRecommendation[]> {
    const skus = await this.getSKUVelocityData(warehouseId);

    // Calculate ABC classes based on velocity
    const sortedSkus = [...skus].sort((a, b) => b.velocity - a.velocity);
    const totalVelocity = sortedSkus.reduce((sum, s) => sum + s.velocity, 0);

    let cumulativeVelocity = 0;
    const recommendations: OptimizationRecommendation[] = [];

    for (let i = 0; i < sortedSkus.length; i++) {
      const sku = sortedSkus[i];
      cumulativeVelocity += sku.velocity;
      const cumulativePct = (cumulativeVelocity / totalVelocity) * 100;

      let newClass: string;
      if (cumulativePct <= 80) newClass = 'A';
      else if (cumulativePct <= 95) newClass = 'B';
      else newClass = 'C';

      if (sku.abc_class !== newClass) {
        recommendations.push({
          id: `abc_${sku.sku_id}_${Date.now()}`,
          type: InventoryOptimizationType.ABC_RECLASSIFICATION,
          priority: newClass === 'A' ? 'high' : 'medium',
          skuId: sku.sku_id,
          skuName: '',
          recommendedAction: `Reclassify from ${sku.abc_class} to ${newClass}`,
          details: {
            currentValue: { abcClass: sku.abc_class },
            recommendedValue: { abcClass: newClass },
            expectedBenefit: {
              serviceLevelImprovement: newClass === 'A' ? 10 : 0,
              costSavings: newClass === 'C' ? 50 : 0,
            },
            reasoning: `Velocity analysis: ${sku.velocity} picks/${analysisPeriodDays}d (${cumulativePct.toFixed(1)}% cumulative)`,
          },
          estimatedEffort: 'low',
          requiresApproval: true,
        });
      }
    }

    return recommendations;
  }

  private async getSKUVelocityData(warehouseId: string): Promise<any[]> {
    // The WMS inventory table stores stock and product metadata, but not pick
    // history. Use explicitly stored demand attributes when present; never
    // invent random velocity values.
    const inventory = await this.inventoryRepo.find({
      where: { warehouse_id: warehouseId },
      relations: ['product', 'location'],
    });

    // Group by SKU
    const skuMap = new Map();
    for (const inv of inventory) {
      if (!skuMap.has(inv.product_id)) {
        const attributes = inv.attributes || {};
        const product = inv.product;
        const dimensions = product?.dimensions || attributes.dimensions;
        skuMap.set(inv.product_id, {
          sku_id: inv.product_id,
          sku_name: product?.name || product?.sku || inv.product_id,
          abc_class: attributes.abcClass || attributes.abc_class || 'C',
          velocity: Number(attributes.monthlyDemand ?? attributes.monthly_demand ?? attributes.averageMonthlyDemand ?? 0),
          lead_time_days: Number(product?.lead_time_days || attributes.leadTimeDays || attributes.lead_time_days || 7),
          safety_stock_days: Number(attributes.safetyStockDays || attributes.safety_stock_days || 0),
          preferred_source_zone: attributes.preferredSourceZone || attributes.preferred_source_zone,
          preferred_source_location: attributes.preferredSourceLocation || attributes.preferred_source_location,
          dimensions,
          unit_volume: this.getProductUnitVolume(product, attributes),
          unit_cost: Number(inv.unit_cost || 0),
          last_movement_at: inv.updated_at,
          total_quantity: 0,
          locations: [],
        });
      }
      const sku = skuMap.get(inv.product_id);
      sku.total_quantity += Number(inv.quantity_on_hand || 0);
      sku.locations.push({ locationId: inv.location_id, quantity: Number(inv.quantity_on_hand || 0), zoneId: inv.location?.zone_id });
    }

    return Array.from(skuMap.values());
  }

  private getProductUnitVolume(product?: { dimensions?: { length: number; width: number; height: number; unit: string } }, attributes: Record<string, any> = {}): number {
    const storedVolume = Number(attributes.unitVolume ?? attributes.unit_volume);
    if (Number.isFinite(storedVolume) && storedVolume > 0) return storedVolume;
    const dimensions = product?.dimensions || attributes.dimensions;
    if (!dimensions) return 0;
    const scale = ['mm', 'millimeter', 'millimeters'].includes(String(dimensions.unit).toLowerCase())
      ? 0.001
      : ['cm', 'centimeter', 'centimeters'].includes(String(dimensions.unit).toLowerCase())
        ? 0.01
        : 1;
    return Math.max(0, dimensions.length * dimensions.width * dimensions.height * scale ** 3);
  }

  private calculateSafetyStockDays(sku: any): number {
    // Simplified safety stock calculation based on demand variability
    const cv = 0.3; // Coefficient of variation (mock)
    const serviceLevel = 0.95; // 95% service level
    const zScore = 1.65; // Z-score for 95%
    const leadTime = sku.lead_time_days || 7;

    const safetyStockDays = Math.ceil(zScore * cv * Math.sqrt(leadTime));
    return Math.max(3, Math.min(30, safetyStockDays)); // Clamp between 3-30 days
  }

  private async getTotalSKUQuantity(warehouseId: string, skuId: string): Promise<number> {
    const result = await this.inventoryRepo
      .createQueryBuilder('inv')
      .select('SUM(inv.quantity_on_hand)', 'total')
      .where('inv.warehouse_id = :warehouseId', { warehouseId })
      .andWhere('inv.product_id = :skuId', { skuId })
      .getRawOne();
    return Number(result?.total || 0);
  }

  private async getZoneUtilization(warehouseId: string, zoneId: string): Promise<number> {
    const locations = await this.locationRepo.find({ where: { warehouse_id: warehouseId, zone_id: zoneId } });
    if (locations.length === 0) return 0;

    const capacity = locations.reduce((total, location) => total + Number(location.max_volume_cubic_m || 0), 0);
    if (capacity > 0) {
      const used = locations.reduce((total, location) => total + Number(location.current_volume_cubic_m || 0), 0);
      return Math.min(100, (used / capacity) * 100);
    }
    return 0;
  }

  private async getSlowMoversInZone(warehouseId: string, zoneId: string): Promise<any[]> {
    const inventory = await this.inventoryRepo.find({
      where: { warehouse_id: warehouseId },
      relations: ['product', 'location'],
    });
    return inventory
      .filter((item) => item.location?.zone_id === zoneId && Number(item.quantity_on_hand) > 0)
      .map((item) => {
        const attributes = item.attributes || {};
        const dimensions = item.product?.dimensions || attributes.dimensions;
        return {
          skuId: item.product_id,
          skuName: item.product?.name || item.product?.sku || item.product_id,
          quantity: Number(item.quantity_on_hand),
          locationId: item.location_id,
          velocity: Number(attributes.monthlyDemand ?? attributes.monthly_demand ?? attributes.averageMonthlyDemand ?? 0),
          dimensions,
          unitVolume: this.getProductUnitVolume(item.product, attributes),
        };
      })
      .sort((a, b) => a.velocity - b.velocity);
  }

  private async findAvailableLocation(zoneId: string, dimensions?: any): Promise<any> {
    const unitVolume = this.getProductUnitVolume(undefined, { dimensions });
    const locations = await this.locationRepo.find({
      where: { zone_id: zoneId, is_putaway_allowed: true },
      order: { priority: 'DESC' },
    });
    return locations.find((location) => {
      const freeVolume = Number(location.max_volume_cubic_m || 0) - Number(location.current_volume_cubic_m || 0);
      return freeVolume > 0 && (unitVolume <= 0 || freeVolume >= unitVolume);
    });
  }

  private calculateSummary(recommendations: OptimizationRecommendation[]): InventoryOptimizationResult['summary'] {
    const byType: Record<InventoryOptimizationType, number> = {} as any;
    const byPriority: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    let estimatedTotalSavings = 0;
    let estimatedSpaceFreed = 0;

    for (const rec of recommendations) {
      byType[rec.type] = (byType[rec.type] || 0) + 1;
      byPriority[rec.priority]++;
      estimatedTotalSavings += rec.details.expectedBenefit.costSavings || 0;
      estimatedSpaceFreed += rec.details.expectedBenefit.spaceFreed || 0;
    }

    return {
      totalRecommendations: recommendations.length,
      byType,
      byPriority,
      estimatedTotalSavings,
      estimatedSpaceFreed,
    };
  }
}
