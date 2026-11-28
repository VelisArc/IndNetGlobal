import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  SlottingEntity,
  SlottingStrategy,
  SlottingStatus,
  SlottingConstraints,
  SlottingRecommendation,
  SlottingMetrics,
} from '../entities/slotting.entity';
import {
  WarehouseEntity,
} from '../../wms/entities/warehouse.entity';
import {
  WarehouseZoneEntity,
} from '../../wms/entities/warehouse-zone.entity';
import {
  LocationEntity,
} from '../../wms/entities/location.entity';
import {
  InventoryEntity,
} from '../../wms/entities/inventory.entity';

interface SlottingAnalysisInput {
  warehouseId: string;
  zoneId?: string;
  strategy: SlottingStrategy;
  analysisPeriodDays: number;
  constraints?: SlottingConstraints;
  skuFilters?: {
    categoryIds?: string[];
    abcClasses?: string[];
    velocityRange?: { min: number; max: number };
  };
}

@Injectable()
export class SlottingService {
  private readonly logger = new Logger(SlottingService.name);

  constructor(
    @InjectRepository(SlottingEntity)
    private readonly slottingRepo: Repository<SlottingEntity>,
    @InjectRepository(WarehouseEntity)
    private readonly warehouseRepo: Repository<WarehouseEntity>,
    @InjectRepository(WarehouseZoneEntity)
    private readonly zoneRepo: Repository<WarehouseZoneEntity>,
    @InjectRepository(LocationEntity)
    private readonly locationRepo: Repository<LocationEntity>,
    @InjectRepository(InventoryEntity)
    private readonly inventoryRepo: Repository<InventoryEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ============================================================
  // Slotting Analysis & Optimization
  // ============================================================

  async createSlottingPlan(
    input: SlottingAnalysisInput,
    createdBy: string,
  ): Promise<SlottingEntity> {
    const warehouse = await this.warehouseRepo.findOne({ where: { id: input.warehouseId } });
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    if (input.zoneId) {
      const zone = await this.zoneRepo.findOne({ where: { id: input.zoneId, warehouse_id: input.warehouseId } });
      if (!zone) throw new NotFoundException('Zone not found in this warehouse');
    }

    // Gather data for analysis
    const skus = await this.getSKUData(input);
    const locations = await this.getAvailableLocations(input.warehouseId, input.zoneId);
    const historicalPicks = await this.getHistoricalPicks(input.warehouseId, input.analysisPeriodDays);

    // Run slotting algorithm based on strategy
    const recommendations = await this.runSlottingAlgorithm(
      input.strategy,
      skus,
      locations,
      historicalPicks,
      input.constraints,
    );

    // Calculate metrics
    const metrics = await this.calculateSlottingMetrics(
      skus,
      locations,
      recommendations,
      historicalPicks,
    );

    const plan = this.slottingRepo.create({
      warehouseId: input.warehouseId,
      zoneId: input.zoneId,
      name: `${input.strategy} Slotting Plan - ${new Date().toISOString().split('T')[0]}`,
      description: `Generated using ${input.strategy} strategy over ${input.analysisPeriodDays} days`,
      strategy: input.strategy,
      status: SlottingStatus.DRAFT,
      constraints: input.constraints,
      recommendations,
      metrics,
      analysisPeriodDays: input.analysisPeriodDays,
      createdBy,
    });

    const saved = await this.slottingRepo.save(plan);
    this.eventEmitter.emit('warehouse.slotting.created', { plan: saved });
    return saved;
  }

  async getSlottingPlan(warehouseId: string, planId: string): Promise<SlottingEntity> {
    const plan = await this.slottingRepo.findOne({
      where: { id: planId, warehouseId },
      relations: ['warehouse', 'zone'],
    });
    if (!plan) throw new NotFoundException('Slotting plan not found');
    return plan;
  }

  async listSlottingPlans(
    warehouseId: string,
    filters: {
      zoneId?: string;
      status?: SlottingStatus;
      strategy?: SlottingStrategy;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: SlottingEntity[]; total: number }> {
    const { zoneId, status, strategy, page = 1, limit = 20 } = filters;

    const qb = this.slottingRepo
      .createQueryBuilder('plan')
      .where('plan.warehouse_id = :warehouseId', { warehouseId });

    if (zoneId) qb.andWhere('plan.zone_id = :zoneId', { zoneId });
    if (status) qb.andWhere('plan.status = :status', { status });
    if (strategy) qb.andWhere('plan.strategy = :strategy', { strategy });

    qb.orderBy('plan.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async approveSlottingPlan(warehouseId: string, planId: string, approvedBy: string): Promise<SlottingEntity> {
    const plan = await this.getSlottingPlan(warehouseId, planId);

    if (plan.status !== SlottingStatus.DRAFT && plan.status !== SlottingStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Plan is not in approvable state');
    }

    plan.status = SlottingStatus.APPROVED;
    plan.approvedBy = approvedBy;
    plan.approvedAt = new Date();
    plan.updatedBy = approvedBy;

    const saved = await this.slottingRepo.save(plan);
    this.eventEmitter.emit('warehouse.slotting.approved', { plan: saved });
    return saved;
  }

  async executeSlottingPlan(warehouseId: string, planId: string, executedBy: string): Promise<{
    executed: number;
    failed: Array<{ recommendation: SlottingRecommendation; error: string }>;
  }> {
    const plan = await this.getSlottingPlan(warehouseId, planId);

    if (plan.status !== SlottingStatus.APPROVED) {
      throw new BadRequestException('Plan must be approved before execution');
    }

    plan.status = SlottingStatus.IN_PROGRESS;
    plan.updatedBy = executedBy;
    await this.slottingRepo.save(plan);

    const executed: string[] = [];
    const failed: Array<{ recommendation: SlottingRecommendation; error: string }> = [];

    for (const rec of plan.recommendations) {
      try {
        // Execute relocation
        await this.executeRelocation(rec, executedBy);
        executed.push(rec.skuId);
      } catch (error) {
        failed.push({ recommendation: rec, error: error.message });
      }
    }

    // Recalculate metrics after execution
    const skus = await this.getSKUData({
      warehouseId,
      zoneId: plan.zoneId,
      analysisPeriodDays: plan.analysisPeriodDays,
      strategy: plan.strategy,
      constraints: plan.constraints,
    });
    const locations = await this.getAvailableLocations(warehouseId, plan.zoneId);
    const newMetrics = await this.calculateSlottingMetrics(skus, locations, plan.recommendations, []);

    plan.metrics = newMetrics;
    plan.status = failed.length === 0 ? SlottingStatus.COMPLETED : SlottingStatus.IN_PROGRESS;
    plan.executedAt = new Date();
    plan.updatedBy = executedBy;
    await this.slottingRepo.save(plan);

    this.eventEmitter.emit('warehouse.slotting.executed', { planId, executed: executed.length, failed: failed.length });
    return { executed: executed.length, failed };
  }

  async rollbackSlottingPlan(warehouseId: string, planId: string, rolledBackBy: string): Promise<SlottingEntity> {
    const plan = await this.getSlottingPlan(warehouseId, planId);

    if (plan.status !== SlottingStatus.COMPLETED && plan.status !== SlottingStatus.IN_PROGRESS) {
      throw new BadRequestException('Can only rollback executed plans');
    }

    // Reverse the relocations
    for (const rec of plan.recommendations.reverse()) {
      try {
        await this.executeRelocation({
          ...rec,
          currentLocationId: rec.recommendedLocationId,
          recommendedLocationId: rec.currentLocationId,
        }, rolledBackBy);
      } catch (error) {
        this.logger.warn(`Failed to rollback relocation for SKU ${rec.skuId}:`, error);
      }
    }

    plan.status = SlottingStatus.ROLLED_BACK;
    plan.updatedBy = rolledBackBy;
    const saved = await this.slottingRepo.save(plan);

    this.eventEmitter.emit('warehouse.slotting.rolled_back', { plan: saved });
    return saved;
  }

  // ============================================================
  // Algorithm Implementation
  // ============================================================

  private async getSKUData(input: SlottingAnalysisInput): Promise<any[]> {
    // WMS stock is keyed by product_id and location_id. Zone and category
    // belong to the joined location and catalog product records.
    const inventory = await this.inventoryRepo.find({
      where: { warehouse_id: input.warehouseId },
      relations: ['product', 'location'],
    });

    // Aggregate by SKU
    const skuMap = new Map();
    for (const inv of inventory) {
      const attributes = inv.attributes || {};
      const product = inv.product;
      const location = inv.location;
      if (input.zoneId && location?.zone_id !== input.zoneId) continue;
      if (input.skuFilters?.categoryIds?.length && !input.skuFilters.categoryIds.includes(product?.category_id)) continue;
      const skuId = inv.product_id;
      if (!skuMap.has(skuId)) {
        const dimensions = product?.dimensions || attributes.dimensions || {};
        const dimensionScale = ['mm', 'millimeter', 'millimeters'].includes(String(dimensions.unit).toLowerCase())
          ? 0.001
          : ['cm', 'centimeter', 'centimeters'].includes(String(dimensions.unit).toLowerCase())
            ? 0.01
            : 1;
        skuMap.set(skuId, {
          skuId,
          skuName: product?.name || product?.sku || skuId,
          categoryId: product?.category_id,
          abcClass: attributes.abcClass || attributes.abc_class || 'C',
          velocity: 0,
          weight: Number(product?.weight || attributes.weight || 0),
          dimensions: {
            l: Number(dimensions.length || dimensions.l || 0) * dimensionScale,
            w: Number(dimensions.width || dimensions.w || 0) * dimensionScale,
            h: Number(dimensions.height || dimensions.h || 0) * dimensionScale,
          },
          family: attributes.family || '',
          hazardClass: attributes.hazardClass || attributes.hazard_class || '',
          temperatureZone: attributes.temperatureZone || attributes.temperature_zone || '',
          currentLocationId: inv.location_id,
          currentZoneId: location?.zone_id,
          totalQuantity: 0,
          pickFrequency: 0,
        });
      }
      const sku = skuMap.get(skuId);
      sku.totalQuantity += Number(inv.quantity_on_hand || 0);
    }

    if (input.skuFilters?.abcClasses?.length) {
      for (const [skuId, sku] of skuMap) {
        if (!input.skuFilters.abcClasses.includes(sku.abcClass)) skuMap.delete(skuId);
      }
    }

    // Enrich with historical pick data
    const picks = await this.getHistoricalPicks(input.warehouseId, input.analysisPeriodDays);
    for (const pick of picks) {
      const sku = skuMap.get(pick.sku_id || pick.product_id);
      if (sku) {
        sku.velocity += pick.quantity;
        sku.pickFrequency += 1;
      }
    }

    return Array.from(skuMap.values());
  }

  private async getAvailableLocations(warehouseId: string, zoneId?: string): Promise<any[]> {
    const qb = this.locationRepo
      .createQueryBuilder('loc')
      .where('loc.warehouse_id = :warehouseId', { warehouseId })
      .andWhere('loc.is_active = true')
      .andWhere('loc.is_pickable = true');

    if (zoneId) {
      qb.andWhere('loc.zone_id = :zoneId', { zoneId });
    }

    return qb.getMany();
  }

  private async getHistoricalPicks(warehouseId: string, days: number): Promise<any[]> {
    const fromDate = new Date(Date.now() - days * 86400000);

    // In production, query from WMS pick history
    // For now, return mock data
    return [];
  }

  private async runSlottingAlgorithm(
    strategy: SlottingStrategy,
    skus: any[],
    locations: any[],
    historicalPicks: any[],
    constraints?: SlottingConstraints,
  ): Promise<SlottingRecommendation[]> {
    const recommendations: SlottingRecommendation[] = [];

    switch (strategy) {
      case SlottingStrategy.VELOCITY_BASED:
        return this.velocityBasedSlotting(skus, locations, constraints);
      case SlottingStrategy.ABC_ANALYSIS:
        return this.abcBasedSlotting(skus, locations, constraints);
      case SlottingStrategy.FAMILY_GROUPING:
        return this.familyBasedSlotting(skus, locations, constraints);
      case SlottingStrategy.WEIGHT_BASED:
        return this.weightBasedSlotting(skus, locations, constraints);
      case SlottingStrategy.DIMENSION_BASED:
        return this.dimensionBasedSlotting(skus, locations, constraints);
      case SlottingStrategy.HYBRID:
        return this.hybridSlotting(skus, locations, constraints);
      default:
        return this.randomSlotting(skus, locations);
    }
  }

  private velocityBasedSlotting(skus: any[], locations: any[], constraints?: SlottingConstraints): SlottingRecommendation[] {
    // Sort SKUs by velocity (descending)
    const sortedSkus = [...skus].sort((a, b) => b.velocity - a.velocity);

    // Sort locations by distance from shipping (ascending)
    const sortedLocations = [...locations].sort((a, b) =>
      (a.distance_from_shipping || 0) - (b.distance_from_shipping || 0)
    );

    const recommendations: SlottingRecommendation[] = [];

    for (let i = 0; i < Math.min(sortedSkus.length, sortedLocations.length); i++) {
      const sku = sortedSkus[i];
      const location = sortedLocations[i];

      if (sku.currentLocationId !== location.id) {
        recommendations.push({
          skuId: sku.skuId,
          currentLocationId: sku.currentLocationId,
          recommendedLocationId: location.id,
          reason: `High velocity SKU (${sku.velocity.toFixed(0)} picks/${this.analysisPeriodDays}d) moved to prime location`,
          expectedBenefit: {
            travelDistanceReduction: this.estimateTravelReduction(sku.currentLocationId, location.id),
            pickEfficiencyGain: 15,
          },
          priority: sortedSkus.length - i,
        });
      }
    }

    return recommendations;
  }

  private abcBasedSlotting(skus: any[], locations: any[], constraints?: SlottingConstraints): SlottingRecommendation[] {
    const recommendations: SlottingRecommendation[] = [];

    // Group by ABC class
    const aClass = skus.filter(s => s.abcClass === 'A');
    const bClass = skus.filter(s => s.abcClass === 'B');
    const cClass = skus.filter(s => s.abcClass === 'C');

    // Sort locations by accessibility
    const sortedLocations = [...locations].sort((a, b) =>
      (a.accessibility_score || 0) - (b.accessibility_score || 0)
    );

    // Assign A-class to best locations
    let locIndex = 0;
    for (const sku of aClass) {
      if (locIndex < sortedLocations.length && sku.currentLocationId !== sortedLocations[locIndex].id) {
        recommendations.push({
          skuId: sku.skuId,
          currentLocationId: sku.currentLocationId,
          recommendedLocationId: sortedLocations[locIndex].id,
          reason: 'A-class SKU assigned to most accessible location',
          expectedBenefit: { pickEfficiencyGain: 25 },
          priority: 100,
        });
      }
      locIndex++;
    }

    // B-class to medium locations
    for (const sku of bClass) {
      if (locIndex < sortedLocations.length && sku.currentLocationId !== sortedLocations[locIndex].id) {
        recommendations.push({
          skuId: sku.skuId,
          currentLocationId: sku.currentLocationId,
          recommendedLocationId: sortedLocations[locIndex].id,
          reason: 'B-class SKU assigned to good location',
          expectedBenefit: { pickEfficiencyGain: 10 },
          priority: 50,
        });
      }
      locIndex++;
    }

    return recommendations;
  }

  private familyBasedSlotting(skus: any[], locations: any[], constraints?: SlottingConstraints): SlottingRecommendation[] {
    // Group SKUs by family
    const families = new Map<string, any[]>();
    for (const sku of skus) {
      const family = sku.family || 'UNCATEGORIZED';
      if (!families.has(family)) families.set(family, []);
      families.get(family)!.push(sku);
    }

    const recommendations: SlottingRecommendation[] = [];
    const sortedLocations = [...locations].sort((a, b) => a.zone_sequence - b.zone_sequence);

    let locIndex = 0;
    for (const [family, familySkus] of families) {
      // Sort family SKUs by velocity
      familySkus.sort((a, b) => b.velocity - a.velocity);

      // Assign contiguous locations
      for (const sku of familySkus) {
        if (locIndex < sortedLocations.length && sku.currentLocationId !== sortedLocations[locIndex].id) {
          recommendations.push({
            skuId: sku.skuId,
            currentLocationId: sku.currentLocationId,
            recommendedLocationId: sortedLocations[locIndex].id,
            reason: `Grouped with family ${family}`,
            expectedBenefit: { pickEfficiencyGain: 12 },
            priority: 30,
          });
        }
        locIndex++;
      }

      // Add buffer space between families
      locIndex += 1;
    }

    return recommendations;
  }

  private weightBasedSlotting(skus: any[], locations: any[], constraints?: SlottingConstraints): SlottingRecommendation[] {
    const recommendations: SlottingRecommendation[] = [];

    // Sort SKUs by weight (heaviest first)
    const sortedSkus = [...skus].sort((a, b) => b.weight - a.weight);

    // Sort locations by weight capacity (highest first)
    const sortedLocations = [...locations].sort((a, b) =>
      (b.max_weight_capacity || 0) - (a.max_weight_capacity || 0)
    );

    for (let i = 0; i < Math.min(sortedSkus.length, sortedLocations.length); i++) {
      const sku = sortedSkus[i];
      const location = sortedLocations[i];

      if (sku.currentLocationId !== location.id && sku.weight > 0) {
        recommendations.push({
          skuId: sku.skuId,
          currentLocationId: sku.currentLocationId,
          recommendedLocationId: location.id,
          reason: `Heavy SKU (${sku.weight}kg) assigned to high-capacity location`,
          expectedBenefit: { safetyImprovement: true },
          priority: 80,
        });
      }
    }

    return recommendations;
  }

  private dimensionBasedSlotting(skus: any[], locations: any[], constraints?: SlottingConstraints): SlottingRecommendation[] {
    const recommendations: SlottingRecommendation[] = [];

    // Sort SKUs by volume (largest first)
    const sortedSkus = [...skus].sort((a, b) => {
      const volA = a.dimensions?.l * a.dimensions?.w * a.dimensions?.h || 0;
      const volB = b.dimensions?.l * b.dimensions?.w * b.dimensions?.h || 0;
      return volB - volA;
    });

    // Sort locations by volume capacity (largest first)
    const sortedLocations = [...locations].sort((a, b) => {
      const volA = a.max_volume_capacity || (a.dimensions?.l * a.dimensions?.w * a.dimensions?.h) || 0;
      const volB = b.max_volume_capacity || (b.dimensions?.l * b.dimensions?.w * b.dimensions?.h) || 0;
      return volB - volA;
    });

    for (let i = 0; i < Math.min(sortedSkus.length, sortedLocations.length); i++) {
      const sku = sortedSkus[i];
      const location = sortedLocations[i];

      if (sku.currentLocationId !== location.id) {
        recommendations.push({
          skuId: sku.skuId,
          currentLocationId: sku.currentLocationId,
          recommendedLocationId: location.id,
          reason: 'Large SKU assigned to large location',
          expectedBenefit: { spaceUtilizationImprovement: 15 },
          priority: 60,
        });
      }
    }

    return recommendations;
  }

  private hybridSlotting(skus: any[], locations: any[], constraints?: SlottingConstraints): SlottingRecommendation[] {
    // Combine multiple strategies with weights
    const velocityRecs = this.velocityBasedSlotting(skus, locations, constraints);
    const abcRecs = this.abcBasedSlotting(skus, locations, constraints);
    const familyRecs = this.familyBasedSlotting(skus, locations, constraints);

    // Merge and prioritize
    const allRecs = [...velocityRecs, ...abcRecs, ...familyRecs];
    const merged = new Map<string, SlottingRecommendation>();

    for (const rec of allRecs) {
      const existing = merged.get(rec.skuId);
      if (!existing || rec.priority > existing.priority) {
        merged.set(rec.skuId, rec);
      }
    }

    return Array.from(merged.values()).sort((a, b) => b.priority - a.priority);
  }

  private randomSlotting(skus: any[], locations: any[]): SlottingRecommendation[] {
    return [];
  }

  private async calculateSlottingMetrics(
    skus: any[],
    locations: any[],
    recommendations: SlottingRecommendation[],
    historicalPicks: any[],
  ): Promise<SlottingMetrics> {
    const currentTravelDistance = this.calculateTotalTravelDistance(skus, locations, historicalPicks);
    const proposedTravelDistance = this.calculateProposedTravelDistance(recommendations, locations, historicalPicks);

    const currentUtilization = this.calculateSpaceUtilization(skus, locations);
    const proposedUtilization = this.calculateProposedUtilization(recommendations, locations);

    return {
      totalSKUs: skus.length,
      slottedSKUs: recommendations.length,
      relocatedSKUs: recommendations.filter(r => r.currentLocationId !== r.recommendedLocationId).length,
      travelDistanceBefore: currentTravelDistance,
      travelDistanceAfter: proposedTravelDistance,
      spaceUtilizationBefore: currentUtilization,
      spaceUtilizationAfter: proposedUtilization,
      pickEfficiencyBefore: 100,
      pickEfficiencyAfter: 100 + (currentTravelDistance - proposedTravelDistance) / currentTravelDistance * 100,
    };
  }

  private calculateTotalTravelDistance(skus: any[], locations: any[], picks: any[]): number {
    // Simplified calculation
    return skus.reduce((sum, sku) => sum + (sku.velocity * (sku.currentLocationDistance || 10)), 0);
  }

  private calculateProposedTravelDistance(recommendations: SlottingRecommendation[], locations: any[], picks: any[]): number {
    // Simplified calculation
    return recommendations.reduce((sum, rec) => {
      const loc = locations.find(l => l.id === rec.recommendedLocationId);
      return sum + (loc?.distance_from_shipping || 5);
    }, 0);
  }

  private calculateSpaceUtilization(skus: any[], locations: any[]): number {
    const usedLocations = new Set(skus.map(s => s.currentLocationId).filter(Boolean)).size;
    return (usedLocations / locations.length) * 100;
  }

  private calculateProposedUtilization(recommendations: SlottingRecommendation[], locations: any[]): number {
    const usedLocations = new Set(recommendations.map(r => r.recommendedLocationId)).size;
    return (usedLocations / locations.length) * 100;
  }

  private estimateTravelReduction(from: string, to: string): number {
    // Mock estimation
    return Math.random() * 30 + 10;
  }

  private async executeRelocation(rec: SlottingRecommendation, userId: string): Promise<void> {
    // In production, create WMS task for relocation
    this.logger.log(`Relocating SKU ${rec.skuId} from ${rec.currentLocationId} to ${rec.recommendedLocationId}`);

    // Update inventory location
    await this.inventoryRepo
      .createQueryBuilder()
      .update('inventory')
      .set({ location_id: rec.recommendedLocationId })
      .where('sku_id = :skuId AND location_id = :currentLoc', {
        skuId: rec.skuId,
        currentLoc: rec.currentLocationId,
      })
      .execute();
  }

  private analysisPeriodDays = 90;
}
