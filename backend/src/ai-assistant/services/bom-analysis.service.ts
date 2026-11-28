import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { Blueprint } from '../../procurement/entities/blueprint.entity';
import { BlueprintItem } from '../../procurement/entities/blueprint-item.entity';
import { SupplierProductMatch } from '../../procurement/entities/supplier-product-match.entity';
import { Product } from '../../catalog/entities/product.entity';
import { Category } from '../../catalog/entities/category.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Quote } from '../../procurement/entities/quote.entity';
import { InventoryItem, Warehouse } from '../../inventory/entities';
import { LlmIntegrationService } from './llm-integration.service';
import { SupplierMatchingService } from './supplier-matching.service';

export interface BomAnalysisResult {
  blueprint_id: string;
  blueprint_name: string;
  summary: BomSummary;
  cost_analysis: CostAnalysis;
  sourcing_analysis: SourcingAnalysis;
  risk_analysis: RiskAnalysis;
  optimization_opportunities: OptimizationOpportunity[];
  recommendations: string[];
}

export interface BomSummary {
  total_items: number;
  matched_items: number;
  unmatched_items: number;
  categories: Record<string, number>;
  total_estimated_cost: number;
  total_matched_cost: number;
  cost_coverage_pct: number;
}

export interface CostAnalysis {
  by_category: CategoryCost[];
  by_supplier: SupplierCost[];
  cost_drivers: CostDriver[];
  variance_analysis: VarianceAnalysis;
  budget_comparison: BudgetComparison;
}

export interface CategoryCost {
  category: string;
  item_count: number;
  estimated_cost: number;
  matched_cost: number;
  coverage_pct: number;
}

export interface SupplierCost {
  supplier_id: string;
  supplier_name: string;
  item_count: number;
  total_cost: number;
  avg_reliability: number;
  concentration_risk: 'low' | 'medium' | 'high';
}

export interface CostDriver {
  item_id: string;
  component_name: string;
  cost: number;
  pct_of_total: number;
  reason: string;
}

export interface VarianceAnalysis {
  estimated_vs_quoted: number;
  estimated_vs_actual: number;
  variance_pct: number;
  explanation: string;
}

export interface BudgetComparison {
  budget: number;
  estimated_total: number;
  variance: number;
  variance_pct: number;
  status: 'under' | 'on_track' | 'over';
}

export interface SourcingAnalysis {
  single_source_items: SingleSourceItem[];
  multi_source_items: MultiSourceItem[];
  unsourced_items: UnsourcedItem[];
  geographic_concentration: GeographicConcentration[];
  lead_time_analysis: LeadTimeAnalysis;
}

export interface SingleSourceItem {
  item_id: string;
  component_name: string;
  supplier_id: string;
  supplier_name: string;
  risk_level: 'low' | 'medium' | 'high';
  mitigation: string;
}

export interface MultiSourceItem {
  item_id: string;
  component_name: string;
  suppliers: Array<{ id: string; name: string; cost: number; reliability: number }>;
  recommended: string;
}

export interface UnsourcedItem {
  item_id: string;
  component_name: string;
  category: string;
  estimated_cost: number;
  criticality: 'critical' | 'important' | 'standard';
  suggested_action: string;
}

export interface GeographicConcentration {
  country: string;
  item_count: number;
  cost_pct: number;
  risk_level: 'low' | 'medium' | 'high';
}

export interface LeadTimeAnalysis {
  avg_lead_time: number;
  max_lead_time: number;
  critical_path_items: Array<{ item_id: string; component: string; lead_time: number }>;
  parallelization_opportunity: boolean;
}

export interface RiskAnalysis {
  overall_risk: 'low' | 'medium' | 'high';
  supply_risk: SupplyRisk[];
  cost_risk: CostRisk[];
  schedule_risk: ScheduleRisk[];
  quality_risk: QualityRisk[];
  compliance_risk: ComplianceRisk[];
}

export interface SupplyRisk {
  item_id: string;
  component: string;
  risk_type: 'single_source' | 'supplier_financial' | 'capacity' | 'geographic' | 'lead_time';
  severity: 'low' | 'medium' | 'high';
  description: string;
  mitigation: string;
}

export interface CostRisk {
  item_id: string;
  component: string;
  risk_type: 'price_volatility' | 'currency' | 'volume' | 'hidden_cost';
  severity: 'low' | 'medium' | 'high';
  description: string;
  potential_impact: number;
}

export interface ScheduleRisk {
  item_id: string;
  component: string;
  risk_type: 'long_lead_time' | 'supplier_delay' | 'customs' | 'dependency';
  severity: 'low' | 'medium' | 'high';
  description: string;
  impact_days: number;
}

export interface QualityRisk {
  item_id: string;
  component: string;
  risk_type: 'no_specs' | 'supplier_quality' | 'critical_component' | 'no_inspection';
  severity: 'low' | 'medium' | 'high';
  description: string;
  mitigation: string;
}

export interface ComplianceRisk {
  item_id: string;
  component: string;
  risk_type: 'certification' | 'regulation' | 'rohs' | 'reach' | 'conflict_minerals';
  severity: 'low' | 'medium' | 'high';
  description: string;
  required_action: string;
}

export interface OptimizationOpportunity {
  type: 'consolidation' | 'substitution' | 'volume_discount' | 'alternative_supplier' | 'design_change' | 'standardization';
  title: string;
  description: string;
  affected_items: string[];
  estimated_savings: number;
  effort: 'low' | 'medium' | 'high';
  priority: 'high' | 'medium' | 'low';
  implementation_steps: string[];
}

@Injectable()
export class BomAnalysisService {
  private readonly logger = new Logger(BomAnalysisService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(Blueprint)
    private readonly blueprintRepo: Repository<Blueprint>,
    @InjectRepository(BlueprintItem)
    private readonly bomItemRepo: Repository<BlueprintItem>,
    @InjectRepository(SupplierProductMatch)
    private readonly matchRepo: Repository<SupplierProductMatch>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    private readonly llmService: LlmIntegrationService,
    private readonly supplierMatching: SupplierMatchingService,
  ) {}

  async analyzeBlueprint(
    blueprintId: string,
    includeSupplierMatching = true,
  ): Promise<BomAnalysisResult> {
    const blueprint = await this.blueprintRepo.findOne({
      where: { id: blueprintId },
      relations: [
        'bom_items',
        'bom_items.product',
        'bom_items.product.category',
        'bom_items.product.specifications',
        'bom_items.supplier_matches',
        'bom_items.supplier_matches.supplier_profile',
      ],
    });

    if (!blueprint) {
      throw new Error(`Blueprint ${blueprintId} not found`);
    }

    const bomItems = blueprint.bom_items || [];

    // Build summary
    const summary = this.buildSummary(bomItems, blueprint);

    // Cost analysis
    const costAnalysis = await this.analyzeCosts(bomItems, blueprint);

    // Sourcing analysis
    const sourcingAnalysis = await this.analyzeSourcing(bomItems);

    // Risk analysis
    const riskAnalysis = this.analyzeRisks(bomItems, sourcingAnalysis);

    // Optimization opportunities
    const optimizations = this.identifyOptimizations(bomItems, costAnalysis, sourcingAnalysis, riskAnalysis);

    // Recommendations
    const recommendations = this.generateRecommendations(
      summary,
      costAnalysis,
      sourcingAnalysis,
      riskAnalysis,
      optimizations,
    );

    // Optionally run supplier matching for unmatched items
    if (includeSupplierMatching) {
      await this.runSupplierMatching(blueprintId, bomItems);
    }

    return {
      blueprint_id: blueprintId,
      blueprint_name: blueprint.name,
      summary,
      cost_analysis: costAnalysis,
      sourcing_analysis: sourcingAnalysis,
      risk_analysis: riskAnalysis,
      optimization_opportunities: optimizations,
      recommendations,
    };
  }

  private buildSummary(bomItems: BlueprintItem[], blueprint: Blueprint): BomSummary {
    const totalItems = bomItems.length;
    const matchedItems = bomItems.filter((i) => i.supplier_matches && i.supplier_matches.length > 0).length;
    const unmatchedItems = totalItems - matchedItems;

    // Categorize items
    const categories: Record<string, number> = {};
    for (const item of bomItems) {
      const cat = this.getItemCategory(item);
      categories[cat] = (categories[cat] || 0) + 1;
    }

    // Cost calculations
    const totalEstimatedCost = bomItems.reduce(
      (sum, i) => sum + Number(i.target_cost || 0) * Number(i.quantity || 0),
      0,
    );

    const matchedItemsList = bomItems.filter((i) => i.supplier_matches && i.supplier_matches.length > 0);
    const totalMatchedCost = matchedItemsList.reduce((sum, item) => {
      const match = item.supplier_matches[0];
      return sum + Number(match.unit_cost || 0) * Number(item.quantity || 0);
    }, 0);

    return {
      total_items: totalItems,
      matched_items: matchedItems,
      unmatched_items: unmatchedItems,
      categories,
      total_estimated_cost: Math.round(totalEstimatedCost * 100) / 100,
      total_matched_cost: Math.round(totalMatchedCost * 100) / 100,
      cost_coverage_pct: totalEstimatedCost > 0 ? Math.round((totalMatchedCost / totalEstimatedCost) * 100) : 0,
    };
  }

  private async analyzeCosts(
    bomItems: BlueprintItem[],
    blueprint: Blueprint,
  ): Promise<CostAnalysis> {
    // By category
    const categoryMap: Record<string, { items: BlueprintItem[]; estimated: number; matched: number }> = {};

    for (const item of bomItems) {
      const cat = this.getItemCategory(item);
      if (!categoryMap[cat]) {
        categoryMap[cat] = { items: [], estimated: 0, matched: 0 };
      }
      categoryMap[cat].items.push(item);
      categoryMap[cat].estimated += Number(item.target_cost || 0) * Number(item.quantity || 0);

      if (item.supplier_matches && item.supplier_matches.length > 0) {
        const match = item.supplier_matches[0];
        categoryMap[cat].matched += Number(match.unit_cost || 0) * Number(item.quantity || 0);
      }
    }

    const byCategory: CategoryCost[] = Object.entries(categoryMap).map(([category, data]) => ({
      category,
      item_count: data.items.length,
      estimated_cost: Math.round(data.estimated * 100) / 100,
      matched_cost: Math.round(data.matched * 100) / 100,
      coverage_pct: data.estimated > 0 ? Math.round((data.matched / data.estimated) * 100) : 0,
    }));

    // By supplier
    const supplierMap: Record<string, { items: BlueprintItem[]; cost: number; reliability: number[] }> = {};

    for (const item of bomItems) {
      if (item.supplier_matches && item.supplier_matches.length > 0) {
        const match = item.supplier_matches[0];
        const supplierId = match.supplier_profile_id;
        if (!supplierMap[supplierId]) {
          supplierMap[supplierId] = { items: [], cost: 0, reliability: [] };
        }
        supplierMap[supplierId].items.push(item);
        supplierMap[supplierId].cost += Number(match.unit_cost || 0) * Number(item.quantity || 0);
        supplierMap[supplierId].reliability.push(Number(match.supplier_profile?.reliability_score || 0));
      }
    }

    const bySupplier: SupplierCost[] = await Promise.all(
      Object.entries(supplierMap).map(async ([supplierId, data]) => {
        const supplier = await this.supplierRepo.findOne({ where: { id: supplierId } });
        const avgReliability =
          data.reliability.length > 0
            ? data.reliability.reduce((a, b) => a + b, 0) / data.reliability.length
            : 0;
        const concentrationRisk = data.cost / blueprint.estimated_cost > 0.5 ? 'high' : data.cost / blueprint.estimated_cost > 0.3 ? 'medium' : 'low';

        return {
          supplier_id: supplierId,
          supplier_name: supplier?.company_name || 'Unknown',
          item_count: data.items.length,
          total_cost: Math.round(data.cost * 100) / 100,
          avg_reliability: Math.round(avgReliability * 10) / 10,
          concentration_risk: concentrationRisk,
        };
      }),
    );

    // Cost drivers - top 10 items by cost
    const sortedItems = [...bomItems].sort(
      (a, b) =>
        (Number(b.target_cost || 0) * Number(b.quantity || 0)) -
        (Number(a.target_cost || 0) * Number(a.quantity || 0)),
    );

    const totalEstimated = byCategory.reduce((sum, c) => sum + c.estimated_cost, 0);
    const costDrivers: CostDriver[] = sortedItems.slice(0, 10).map((item) => {
      const cost = Number(item.target_cost || 0) * Number(item.quantity || 0);
      return {
        item_id: item.id,
        component_name: item.component_name,
        cost: Math.round(cost * 100) / 100,
        pct_of_total: totalEstimated > 0 ? Math.round((cost / totalEstimated) * 10000) / 100 : 0,
        reason: this.identifyCostDriverReason(item),
      };
    });

    // Variance analysis
    const varianceAnalysis = await this.calculateVariance(bomItems, blueprint);

    // Budget comparison
    const budgetComparison: BudgetComparison = {
      budget: Number(blueprint.estimated_cost || 0),
      estimated_total: totalEstimated,
      variance: Math.round((totalEstimated - Number(blueprint.estimated_cost || 0)) * 100) / 100,
      variance_pct:
        Number(blueprint.estimated_cost || 0) > 0
          ? Math.round(((totalEstimated - Number(blueprint.estimated_cost || 0)) / Number(blueprint.estimated_cost || 0)) * 10000) / 100
          : 0,
      status:
        totalEstimated <= Number(blueprint.estimated_cost || 0) * 0.95
          ? 'under'
          : totalEstimated <= Number(blueprint.estimated_cost || 0) * 1.05
          ? 'on_track'
          : 'over',
    };

    return {
      by_category: byCategory,
      by_supplier: bySupplier,
      cost_drivers: costDrivers,
      variance_analysis: varianceAnalysis,
      budget_comparison: budgetComparison,
    };
  }

  private identifyCostDriverReason(item: BlueprintItem): string {
    const reasons: string[] = [];
    const unitCost = Number(item.target_cost || 0);
    const qty = Number(item.quantity || 0);

    if (unitCost > 10000) reasons.push('High unit cost');
    if (qty > 1000) reasons.push('High volume');
    if (item.is_critical) reasons.push('Critical component');
    if (!item.supplier_matches?.length) reasons.push('Unsourced - estimated pricing');

    return reasons.join('; ') || 'Standard component';
  }

  private async calculateVariance(
    bomItems: BlueprintItem[],
    blueprint: Blueprint,
  ): Promise<VarianceAnalysis> {
    // Get actual PO costs for matched items
    const matchedItemIds = bomItems
      .filter((i) => i.supplier_matches && i.supplier_matches.length > 0)
      .map((i) => i.id);

    let actualCost = 0;
    let quotedCost = 0;
    let estimatedCost = 0;

    if (matchedItemIds.length > 0) {
      // Get quotes for these items
      const matches = await this.matchRepo.find({
        where: { bom_item_id: In(matchedItemIds), status: 'accepted' },
        relations: ['quote'],
      });

      for (const match of matches) {
        const item = bomItems.find((i) => i.id === match.bom_item_id);
        if (item) {
          const qty = Number(item.quantity || 0);
          estimatedCost += Number(item.target_cost || 0) * qty;
          quotedCost += Number(match.unit_cost || 0) * qty;
        }
      }

      // Get actual PO costs
      const pos = await this.poRepo
        .createQueryBuilder('po')
        .innerJoin('po.items', 'oi')
        .where('po.status IN (:...statuses)', {
          statuses: ['received', 'completed', 'closed'],
        })
        .andWhere('oi.bom_item_id IN (:...ids)', { ids: matchedItemIds })
        .select('SUM(oi.unit_price * oi.quantity_received)', 'total')
        .getRawOne();

      actualCost = Number(pos?.total || 0);
    }

    const estimatedVsQuoted = estimatedCost > 0 ? ((quotedCost - estimatedCost) / estimatedCost) * 100 : 0;
    const estimatedVsActual = estimatedCost > 0 ? ((actualCost - estimatedCost) / estimatedCost) * 100 : 0;

    let explanation = '';
    if (Math.abs(estimatedVsQuoted) > 10) {
      explanation += `Quote vs estimate variance: ${estimatedVsQuoted.toFixed(1)}%. `;
    }
    if (Math.abs(estimatedVsActual) > 10) {
      explanation += `Actual vs estimate variance: ${estimatedVsActual.toFixed(1)}%. `;
    }
    if (!explanation) {
      explanation = 'Costs tracking close to estimates';
    }

    return {
      estimated_vs_quoted: Math.round(estimatedVsQuoted * 100) / 100,
      estimated_vs_actual: Math.round(estimatedVsActual * 100) / 100,
      variance_pct: Math.round(estimatedVsQuoted * 100) / 100,
      explanation,
    };
  }

  private async analyzeSourcing(bomItems: BlueprintItem[]): Promise<SourcingAnalysis> {
    const singleSourceItems: SingleSourceItem[] = [];
    const multiSourceItems: MultiSourceItem[] = [];
    const unsourcedItems: UnsourcedItem[] = [];

    for (const item of bomItems) {
      const matches = item.supplier_matches || [];

      if (matches.length === 0) {
        unsourcedItems.push({
          item_id: item.id,
          component_name: item.component_name,
          category: this.getItemCategory(item),
          estimated_cost: Number(item.target_cost || 0) * Number(item.quantity || 0),
          criticality: item.is_critical ? 'critical' : 'standard',
          suggested_action: 'Run supplier matching or create RFQ',
        });
      } else if (matches.length === 1) {
        const match = matches[0];
        const riskLevel = this.assessSingleSourceRisk(match);
        singleSourceItems.push({
          item_id: item.id,
          component_name: item.component_name,
          supplier_id: match.supplier_profile_id,
          supplier_name: match.supplier_profile?.company_name || 'Unknown',
          risk_level: riskLevel,
          mitigation: this.getSingleSourceMitigation(riskLevel),
        });
      } else {
        const supplierOptions = matches.map((m) => ({
          id: m.supplier_profile_id,
          name: m.supplier_profile?.company_name || 'Unknown',
          cost: Number(m.unit_cost || 0) * Number(item.quantity || 0),
          reliability: Number(m.supplier_profile?.reliability_score || 0),
        }));

        // Recommend best balance of cost and reliability
        const recommended = supplierOptions.reduce((best, current) => {
          const bestScore = best.reliability * 0.6 + (1000 / Math.max(best.cost, 1)) * 0.4;
          const currentScore = current.reliability * 0.6 + (1000 / Math.max(current.cost, 1)) * 0.4;
          return currentScore > bestScore ? current : best;
        });

        multiSourceItems.push({
          item_id: item.id,
          component_name: item.component_name,
          suppliers: supplierOptions,
          recommended: recommended.id,
        });
      }
    }

    // Geographic concentration
    const geoMap: Record<string, { items: number; cost: number }> = {};
    for (const item of bomItems) {
      if (item.supplier_matches && item.supplier_matches.length > 0) {
        const supplier = item.supplier_matches[0].supplier_profile;
        if (supplier?.country) {
          const country = supplier.country;
          if (!geoMap[country]) geoMap[country] = { items: 0, cost: 0 };
          geoMap[country].items++;
          geoMap[country].cost += Number(item.supplier_matches[0].unit_cost || 0) * Number(item.quantity || 0);
        }
      }
    }

    const totalCost = Object.values(geoMap).reduce((sum, g) => sum + g.cost, 0);
    const geographicConcentration: GeographicConcentration[] = Object.entries(geoMap).map(([country, data]) => ({
      country,
      item_count: data.items,
      cost_pct: totalCost > 0 ? Math.round((data.cost / totalCost) * 10000) / 100 : 0,
      risk_level: data.cost / totalCost > 0.7 ? 'high' : data.cost / totalCost > 0.4 ? 'medium' : 'low',
    }));

    // Lead time analysis
    const leadTimes: number[] = [];
    const criticalPathItems: LeadTimeAnalysis['critical_path_items'] = [];

    for (const item of bomItems) {
      if (item.supplier_matches && item.supplier_matches.length > 0) {
        const leadTime = Number(item.supplier_matches[0].lead_time_days || 0);
        if (leadTime > 0) leadTimes.push(leadTime);
        if (leadTime > 30 || item.is_critical) {
          criticalPathItems.push({
            item_id: item.id,
            component: item.component_name,
            lead_time: leadTime,
          });
        }
      }
    }

    criticalPathItems.sort((a, b) => b.lead_time - a.lead_time);

    const leadTimeAnalysis: LeadTimeAnalysis = {
      avg_lead_time: leadTimes.length > 0 ? Math.round(leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length) : 0,
      max_lead_time: leadTimes.length > 0 ? Math.max(...leadTimes) : 0,
      critical_path_items: criticalPathItems.slice(0, 5),
      parallelization_opportunity: criticalPathItems.length > 2,
    };

    return {
      single_source_items: singleSourceItems,
      multi_source_items: multiSourceItems,
      unsourced_items: unsourcedItems,
      geographic_concentration: geographicConcentration,
      lead_time_analysis: leadTimeAnalysis,
    };
  }

  private assessSingleSourceRisk(match: SupplierProductMatch): 'low' | 'medium' | 'high' {
    const reliability = Number(match.supplier_profile?.reliability_score || 50);
    const isCritical = match.bom_item?.is_critical || false;

    if (reliability < 60 || isCritical) return 'high';
    if (reliability < 80) return 'medium';
    return 'low';
  }

  private getSingleSourceMitigation(riskLevel: 'low' | 'medium' | 'high'): string {
    switch (riskLevel) {
      case 'high':
        return 'Urgent: Qualify backup supplier, negotiate supply agreement, consider safety stock';
      case 'medium':
        return 'Identify alternative suppliers, monitor supplier health, maintain 2-4 weeks safety stock';
      case 'low':
        return 'Monitor supplier performance, maintain standard safety stock';
      default:
        return 'Review supplier dependency and maintain an appropriate safety stock';
    }
  }

  private analyzeRisks(
    bomItems: BlueprintItem[],
    sourcing: SourcingAnalysis,
  ): RiskAnalysis {
    const supplyRisks: SupplyRisk[] = [];
    const costRisks: CostRisk[] = [];
    const scheduleRisks: ScheduleRisk[] = [];
    const qualityRisks: QualityRisk[] = [];
    const complianceRisks: ComplianceRisk[] = [];

    // Supply risks from single source items
    for (const item of sourcing.single_source_items) {
      supplyRisks.push({
        item_id: item.item_id,
        component: item.component_name,
        risk_type: 'single_source',
        severity: item.risk_level,
        description: `Single source dependency on ${item.supplier_name}`,
        mitigation: item.mitigation,
      });
    }

    // Geographic concentration risks
    for (const geo of sourcing.geographic_concentration) {
      if (geo.risk_level !== 'low') {
        supplyRisks.push({
          item_id: '',
          component: `Multiple (${geo.item_count} items)`,
          risk_type: 'geographic',
          severity: geo.risk_level,
          description: `${geo.cost_pct}% of BOM cost concentrated in ${geo.country}`,
          mitigation: 'Diversify supplier base across regions',
        });
      }
    }

    // Cost risks
    for (const item of bomItems) {
      if (!item.supplier_matches?.length) {
        costRisks.push({
          item_id: item.id,
          component: item.component_name,
          risk_type: 'price_volatility',
          severity: item.is_critical ? 'high' : 'medium',
          description: 'Unsourced item - price uncertainty',
          potential_impact: Number(item.target_cost || 0) * Number(item.quantity || 0) * 0.2,
        });
      }

      // Check for currency risk (simplified)
      if (item.supplier_matches?.[0]?.supplier_profile?.country &&
        item.supplier_matches[0].supplier_profile.country !== 'India') {
        costRisks.push({
          item_id: item.id,
          component: item.component_name,
          risk_type: 'currency',
          severity: 'medium',
          description: 'Foreign supplier - currency fluctuation risk',
          potential_impact: Number(item.supplier_matches[0].unit_cost || 0) * Number(item.quantity || 0) * 0.05,
        });
      }
    }

    // Schedule risks
    for (const item of sourcing.lead_time_analysis.critical_path_items) {
      scheduleRisks.push({
        item_id: item.item_id,
        component: item.component,
        risk_type: 'long_lead_time',
        severity: item.lead_time > 60 ? 'high' : item.lead_time > 30 ? 'medium' : 'low',
        description: `Lead time of ${item.lead_time} days on critical path`,
        impact_days: item.lead_time,
      });
    }

    // Quality risks
    for (const item of bomItems) {
      const specifications = this.getItemSpecifications(item);
      if (Object.keys(specifications).length === 0) {
        qualityRisks.push({
          item_id: item.id,
          component: item.component_name,
          risk_type: 'no_specs',
          severity: item.is_critical ? 'high' : 'medium',
          description: 'No quality specifications defined',
          mitigation: 'Define detailed quality requirements and acceptance criteria',
        });
      }

      const supplierQuality = Number(
        item.supplier_matches?.[0]?.supplier_profile?.quality_score ??
        item.supplier_matches?.[0]?.quality_rating ??
        0,
      );
      if (item.is_critical && item.supplier_matches?.[0] && supplierQuality < 80) {
        qualityRisks.push({
          item_id: item.id,
          component: item.component_name,
          risk_type: 'supplier_quality',
          severity: 'high',
          description: `Critical component from supplier with quality rating ${supplierQuality}`,
          mitigation: 'Implement incoming inspection, request quality certificates',
        });
      }
    }

    // Compliance risks (simplified)
    for (const item of bomItems) {
      const requiredCerts = this.getRequiredCertifications(item);
      if (requiredCerts.length > 0 && item.supplier_matches?.[0]) {
        const supplierCerts = (item.supplier_matches[0].supplier_profile.certifications || []).map((c) =>
          c.name.toLowerCase(),
        );
        const missing = requiredCerts.filter((c) => !supplierCerts.includes(c.toLowerCase()));
        if (missing.length > 0) {
          complianceRisks.push({
            item_id: item.id,
            component: item.component_name,
            risk_type: 'certification',
            severity: missing.length > 1 ? 'high' : 'medium',
            description: `Missing required certifications: ${missing.join(', ')}`,
            required_action: 'Obtain certifications before production',
          });
        }
      }
    }

    // Overall risk assessment
    const allRisks = [...supplyRisks, ...costRisks, ...scheduleRisks, ...qualityRisks, ...complianceRisks];
    const highCount = allRisks.filter((r) => r.severity === 'high').length;
    const mediumCount = allRisks.filter((r) => r.severity === 'medium').length;

    let overallRisk: 'low' | 'medium' | 'high' = 'low';
    if (highCount > 2) overallRisk = 'high';
    else if (highCount > 0 || mediumCount > 3) overallRisk = 'medium';

    return {
      overall_risk: overallRisk,
      supply_risk: supplyRisks,
      cost_risk: costRisks,
      schedule_risk: scheduleRisks,
      quality_risk: qualityRisks,
      compliance_risk: complianceRisks,
    };
  }

  private identifyOptimizations(
    bomItems: BlueprintItem[],
    costAnalysis: CostAnalysis,
    sourcing: SourcingAnalysis,
    risk: RiskAnalysis,
  ): OptimizationOpportunity[] {
    const opportunities: OptimizationOpportunity[] = [];

    // Consolidation opportunity - same supplier for multiple items
    const supplierItemMap: Record<string, BlueprintItem[]> = {};
    for (const item of bomItems) {
      if (item.supplier_matches && item.supplier_matches.length > 0) {
        const supplierId = item.supplier_matches[0].supplier_profile_id;
        if (!supplierItemMap[supplierId]) supplierItemMap[supplierId] = [];
        supplierItemMap[supplierId].push(item);
      }
    }

    for (const [supplierId, items] of Object.entries(supplierItemMap)) {
      if (items.length >= 3) {
        const totalCost = items.reduce((sum, i) => sum + Number(i.target_cost || 0) * Number(i.quantity || 0), 0);
        opportunities.push({
          type: 'consolidation',
          title: `Consolidate ${items.length} items with single supplier`,
          description: `Items sourced from same supplier could be consolidated for volume discount and simplified logistics`,
          affected_items: items.map((i) => i.id),
          estimated_savings: Math.round(totalCost * 0.05 * 100) / 100, // 5% savings estimate
          effort: 'low',
          priority: 'medium',
          implementation_steps: [
            'Negotiate volume discount for combined order',
            'Consolidate shipping and logistics',
            'Simplify purchase order management',
          ],
        });
      }
    }

    // Substitution opportunities - high cost items with alternatives
    for (const driver of costAnalysis.cost_drivers.slice(0, 5)) {
      if (driver.pct_of_total > 10) {
        opportunities.push({
          type: 'substitution',
          title: `Evaluate alternatives for ${driver.component_name}`,
          description: `This component represents ${driver.pct_of_total}% of BOM cost - consider design alternatives or equivalent parts`,
          affected_items: [driver.item_id],
          estimated_savings: Math.round(driver.cost * 0.15 * 100) / 100, // 15% savings estimate
          effort: 'high',
          priority: 'high',
          implementation_steps: [
            'Identify form-fit-function equivalents',
            'Qualify alternative components',
            'Update BOM and requalify',
          ],
        });
      }
    }

    // Volume discount opportunities
    const unsourcedByCategory: Record<string, BlueprintItem[]> = {};
    for (const item of sourcing.unsourced_items) {
      const sourceItem = bomItems.find((candidate) => candidate.id === item.item_id);
      if (!sourceItem) continue;
      const category = this.getItemCategory(sourceItem);
      if (!unsourcedByCategory[category]) unsourcedByCategory[category] = [];
      unsourcedByCategory[category].push(sourceItem);
    }

    for (const [category, items] of Object.entries(unsourcedByCategory)) {
      if (items.length >= 2) {
        const totalQty = items.reduce((sum, i) => sum + Number(i.quantity || 0), 0);
        if (totalQty > 100) {
          const totalCost = items.reduce((sum, i) => sum + Number(i.target_cost || 0) * Number(i.quantity || 0), 0);
          opportunities.push({
            type: 'volume_discount',
            title: `Bundle ${category} items for volume pricing`,
            description: `${items.length} unsourced items in ${category} category - combined volume could unlock discounts`,
            affected_items: items.map((i) => i.id),
            estimated_savings: Math.round(totalCost * 0.08 * 100) / 100,
            effort: 'medium',
            priority: 'medium',
            implementation_steps: [
              'Create combined RFQ for category',
              'Negotiate tiered volume pricing',
              'Coordinate delivery schedule',
            ],
          });
        }
      }
    }

    // Alternative supplier for single-source high-risk items
    for (const item of sourcing.single_source_items) {
      if (item.risk_level === 'high') {
        opportunities.push({
          type: 'alternative_supplier',
          title: `Qualify backup supplier for ${item.component_name}`,
          description: `High-risk single source - qualify alternative to reduce supply chain risk`,
          affected_items: [item.item_id],
          estimated_savings: 0, // Risk reduction, not direct savings
          effort: 'medium',
          priority: 'high',
          implementation_steps: [
            'Identify 2-3 alternative suppliers',
            'Request samples and qualifications',
            'Run pilot production',
            'Establish approved supplier list',
          ],
        });
      }
    }

    // Standardization - similar items that could use common part
    const componentGroups: Record<string, BlueprintItem[]> = {};
    for (const item of bomItems) {
      const key = this.getStandardizationKey(item);
      if (!componentGroups[key]) componentGroups[key] = [];
      componentGroups[key].push(item);
    }

    for (const [key, items] of Object.entries(componentGroups)) {
      if (items.length >= 2) {
        const suppliers = new Set(items.flatMap((i) => i.supplier_matches?.map((m) => m.supplier_profile_id) || []));
        if (suppliers.size > 1) {
          const totalCost = items.reduce((sum, i) => sum + Number(i.target_cost || 0) * Number(i.quantity || 0), 0);
          opportunities.push({
            type: 'standardization',
            title: `Standardize ${key} across ${items.length} BOM lines`,
            description: `Multiple similar components with different suppliers - standardize to reduce complexity`,
            affected_items: items.map((i) => i.id),
            estimated_savings: Math.round(totalCost * 0.1 * 100) / 100,
            effort: 'medium',
            priority: 'medium',
            implementation_steps: [
              'Engineering review for common part feasibility',
              'Select preferred supplier and part number',
              'Update all affected BOMs',
              'Qualify and transition',
            ],
          });
        }
      }
    }

    return opportunities.sort((a, b) => {
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });
  }

  private getStandardizationKey(item: BlueprintItem): string {
    // Group by category and similar specifications
    const specs = this.getItemSpecifications(item);
    const keyParts = [this.getItemCategory(item) || 'uncategorized'];

    // Add key specs that affect interchangeability
    if (specs.voltage) keyParts.push(`V${specs.voltage}`);
    if (specs.power) keyParts.push(`P${specs.power}`);
    if (specs.package) keyParts.push(`PKG${specs.package}`);
    if (specs.material) keyParts.push(`MAT${specs.material}`);
    if (specs.tolerance) keyParts.push(`TOL${specs.tolerance}`);

    return keyParts.join('_');
  }

  private generateRecommendations(
    summary: BomSummary,
    costAnalysis: CostAnalysis,
    sourcing: SourcingAnalysis,
    risk: RiskAnalysis,
    optimizations: OptimizationOpportunity[],
  ): string[] {
    const recommendations: string[] = [];

    if (summary.unmatched_items > 0) {
      recommendations.push(
        `🔍 ${summary.unmatched_items} of ${summary.total_items} BOM items are unsourced. Run supplier matching or create RFQs to close sourcing gaps.`,
      );
    }

    if (summary.cost_coverage_pct < 50) {
      recommendations.push(
        `💰 Only ${summary.cost_coverage_pct}% of estimated cost is covered by supplier quotes. Prioritize sourcing for high-value unsourced items.`,
      );
    }

    if (costAnalysis.budget_comparison.status === 'over') {
      recommendations.push(
        `📊 BOM estimated cost (₹${costAnalysis.budget_comparison.estimated_total.toLocaleString()}) exceeds budget (₹${costAnalysis.budget_comparison.budget.toLocaleString()}) by ${costAnalysis.budget_comparison.variance_pct}%. Review cost drivers and optimization opportunities.`,
      );
    }

    if (sourcing.single_source_items.filter((i) => i.risk_level === 'high').length > 0) {
      const count = sourcing.single_source_items.filter((i) => i.risk_level === 'high').length;
      recommendations.push(
        `⚠️ ${count} critical items have high-risk single-source dependencies. Qualify backup suppliers urgently.`,
      );
    }

    if (sourcing.geographic_concentration.some((g) => g.risk_level === 'high')) {
      const countries = sourcing.geographic_concentration.filter((g) => g.risk_level === 'high').map((g) => g.country);
      recommendations.push(
        `🌍 Geographic concentration risk: ${countries.join(', ')} account for majority of spend. Diversify supplier base.`,
      );
    }

    if (sourcing.lead_time_analysis.max_lead_time > 60) {
      recommendations.push(
        `⏱️ Maximum lead time is ${sourcing.lead_time_analysis.max_lead_time} days. Consider safety stock or alternative suppliers for critical path items.`,
      );
    }

    if (risk.overall_risk === 'high') {
      recommendations.push(
        `🚨 Overall BOM risk is HIGH. Address supply, cost, schedule, and quality risks before committing to production.`,
      );
    }

    // Top optimization
    if (optimizations.length > 0) {
      const topOpt = optimizations[0];
      recommendations.push(
        `💡 Top optimization: ${topOpt.title} - Potential savings: ₹${topOpt.estimated_savings.toLocaleString()} (${topOpt.effort} effort)`,
      );
    }

    if (recommendations.length === 0) {
      recommendations.push('✅ BOM analysis complete - no major issues identified. Continue monitoring supplier performance and market conditions.');
    }

    return recommendations;
  }

  private async runSupplierMatching(blueprintId: string, bomItems: BlueprintItem[]): Promise<void> {
    const unmatchedItems = bomItems.filter((i) => !i.supplier_matches || i.supplier_matches.length === 0);

    for (const item of unmatchedItems.slice(0, 10)) {
      // Limit to 10 to avoid overload
      try {
        await this.supplierMatching.findSuppliers({
          component_name: item.component_name,
          specifications: this.getItemSpecifications(item),
          quantity: Number(item.quantity || 0),
          target_price: item.target_cost,
          required_certifications: this.getRequiredCertifications(item),
        });
      } catch (error) {
        this.logger.warn(`Supplier matching failed for ${item.component_name}:`, error);
      }
    }
  }

  private getItemCategory(item: BlueprintItem): string {
    return item.product?.category?.name || 'Uncategorized';
  }

  private getItemSpecifications(item: BlueprintItem): Record<string, any> {
    return (item.product?.specifications || []).reduce<Record<string, any>>((specs, specification) => {
      specs[specification.attribute_name] = specification.attribute_value;
      return specs;
    }, {});
  }

  private getRequiredCertifications(item: BlueprintItem): string[] {
    return (item.product?.certifications || []).map((certification) => certification.name);
  }

  async compareBlueprints(blueprintIds: string[]): Promise<{
    comparison: any[];
    common_items: any[];
    unique_items: Record<string, any[]>;
  }> {
    const blueprints = await this.blueprintRepo.findByIds(blueprintIds);
    // Implementation for blueprint comparison
    return { comparison: [], common_items: [], unique_items: {} };
  }

  async getBomHealthScore(blueprintId: string): Promise<{
    score: number;
    breakdown: Record<string, number>;
    trend: 'improving' | 'stable' | 'declining';
  }> {
    const result = await this.analyzeBlueprint(blueprintId);

    const breakdown = {
      sourcing_coverage: result.summary.cost_coverage_pct,
      budget_compliance: result.cost_analysis.budget_comparison.status === 'under' ? 100 : result.cost_analysis.budget_comparison.status === 'on_track' ? 80 : 50,
      supply_risk: result.risk_analysis.overall_risk === 'low' ? 100 : result.risk_analysis.overall_risk === 'medium' ? 60 : 30,
      schedule_risk: result.sourcing_analysis.lead_time_analysis.max_lead_time < 30 ? 100 : result.sourcing_analysis.lead_time_analysis.max_lead_time < 60 ? 70 : 40,
      quality_readiness: result.risk_analysis.quality_risk.filter((r) => r.severity === 'high').length === 0 ? 100 : 60,
    };

    const score = Math.round(Object.values(breakdown).reduce((a, b) => a + b, 0) / Object.keys(breakdown).length);

    return { score, breakdown, trend: 'stable' };
  }
}
