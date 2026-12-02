import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { OrderItem } from '../../procurement/entities/order-item.entity';
import { SpendCategory } from '../entities/spend-category.entity';

import {
  PriceOptimization,
  PriceOptimizationType,
  PriceOptimizationStatus,
  PriceStrategy,
} from '../entities';

@Injectable()
export class PriceOptimizationEngine {
  private readonly logger = new Logger(PriceOptimizationEngine.name);

  constructor(
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(SpendCategory)
    private readonly categoryRepo: Repository<SpendCategory>,
    @InjectRepository(PriceOptimization)
    private readonly priceOptRepo: Repository<PriceOptimization>,
  ) {}

  async optimize(
    organizationId: string,
    userId: string,
    data: { categoryId?: string; productId?: string; supplierId?: string },
  ): Promise<PriceOptimization[]> {
    const optimizations: PriceOptimization[] = [];

    // Get target products
    let products: Product[];
    if (data.productId) {
      products = await this.productRepo.findByIds([data.productId]);
    } else if (data.categoryId) {
      products = await this.productRepo.find({ where: { category_id: data.categoryId, organization_id: organizationId } });
    } else {
      products = await this.productRepo.find({ where: { organization_id: organizationId }, take: 50 });
    }

    for (const product of products) {
      // Get suppliers for this product
      const suppliers = await this.getProductSuppliers(organizationId, product.id, data.supplierId);
      
      for (const supplier of suppliers) {
        const optimization = await this.optimizeProductSupplier(organizationId, product, supplier, userId);
        if (optimization) {
          optimizations.push(optimization);
        }
      }
    }

    // Save all optimizations
    await this.priceOptRepo.save(optimizations);

    return optimizations;
  }

  private async getProductSuppliers(
    organizationId: string,
    productId: string,
    supplierId?: string,
  ): Promise<SupplierProfile[]> {
    const qb = this.orderItemRepo
      .createQueryBuilder('oi')
      .leftJoin('oi.purchase_order', 'po')
      .where('po.organization_id = :orgId', { orgId: organizationId })
      .andWhere('oi.product_id = :productId', { productId })
      .andWhere('po.created_at >= :date', { date: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) });

    if (supplierId) {
      qb.andWhere('po.supplier_id = :supplierId', { supplierId });
    }

    const rows = await qb.select('DISTINCT po.supplier_id', 'supplier_id').getRawMany();
    const supplierIds = rows.map(r => r.supplier_id).filter(Boolean);
    if (supplierIds.length === 0) return [];
    return this.supplierRepo.findBy({ id: In(supplierIds) });
  }

  private async optimizeProductSupplier(
    organizationId: string,
    product: Product,
    supplier: SupplierProfile,
    userId: string,
  ): Promise<PriceOptimization | null> {
    // Get historical pricing
    const pricingHistory = await this.getPricingHistory(organizationId, product.id, supplier.id);
    
    if (pricingHistory.length < 3) return null;

    const currentPrice = pricingHistory[pricingHistory.length - 1].unit_price;
    const avgPrice = pricingHistory.reduce((sum, p) => sum + p.unit_price, 0) / pricingHistory.length;
    const minPrice = Math.min(...pricingHistory.map(p => p.unit_price));
    const maxPrice = Math.max(...pricingHistory.map(p => p.unit_price));
    const priceVariance = maxPrice > 0 ? (maxPrice - minPrice) / maxPrice : 0;

    // Get market price benchmarks
    const marketData = await this.getMarketPriceData(product.category_id);
    
    // Calculate optimized price
    const optimizationResult = this.calculateOptimizedPrice(
      currentPrice,
      avgPrice,
      minPrice,
      maxPrice,
      priceVariance,
      marketData,
      supplier,
    );

    if (optimizationResult.priceReductionPct < 2) return null; // Not worth optimizing

    // Get annual volume and spend
    const annualData = await this.getAnnualVolumeSpend(organizationId, product.id, supplier.id);

    // Determine optimization type
    const optType = this.determineOptimizationType(optimizationResult, priceVariance, annualData);

    // Generate negotiation levers
    const levers = this.generateNegotiationLevers(optimizationResult, annualData, marketData, supplier);

    // Assess risks
    const risks = this.assessOptimizationRisks(optimizationResult, supplier, annualData);

    const optimization = this.priceOptRepo.create({
      organization_id: organizationId,
      product_id: product.id,
      supplier_id: supplier.id,
      category_id: product.category_id,
      type: optType,
      status: PriceOptimizationStatus.RECOMMENDED,
      strategy: optimizationResult.strategy,
      current_price: currentPrice,
      optimized_price: optimizationResult.optimizedPrice,
      target_price: optimizationResult.targetPrice,
      price_reduction: optimizationResult.priceReduction,
      price_reduction_percentage: optimizationResult.priceReductionPct,
      annual_volume: annualData.volume,
      annual_spend: annualData.spend,
      estimated_annual_savings: optimizationResult.priceReduction * annualData.volume,
      cost_breakdown: optimizationResult.costBreakdown,
      market_price_range: { min: marketData.min, max: marketData.max, avg: marketData.avg },
      competitor_prices: marketData.competitors,
      price_elasticity: optimizationResult.elasticity,
      volume_discount_tiers: optimizationResult.volumeTiers,
      payment_terms_options: optimizationResult.paymentTerms,
      total_cost_analysis: optimizationResult.totalCostAnalysis,
      should_cost_model: optimizationResult.shouldCost,
      negotiation_levers: levers,
      risk_factors: risks,
      implementation_complexity: this.assessComplexity(optimizationResult, risks),
      timeline_weeks: this.estimateTimeline(optimizationResult, risks),
      created_by: userId,
    });

    return optimization;
  }

  private async getPricingHistory(
    organizationId: string,
    productId: string,
    supplierId: string,
  ): Promise<{ date: Date; unit_price: number; quantity: number }[]> {
    const items = await this.orderItemRepo
      .createQueryBuilder('oi')
      .leftJoin('oi.purchase_order', 'po')
      .where('po.organization_id = :orgId', { orgId: organizationId })
      .andWhere('oi.product_id = :productId', { productId })
      .andWhere('po.supplier_id = :supplierId', { supplierId })
      .andWhere('po.created_at >= :date', { date: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) })
      .orderBy('po.created_at', 'ASC')
      .select(['po.created_at as date', 'oi.unit_price as unit_price', 'oi.quantity as quantity'])
      .getRawMany();

    return items.map(i => ({
      date: new Date(i.date),
      unit_price: Number(i.unit_price),
      quantity: Number(i.quantity),
    }));
  }

  private async getMarketPriceData(categoryId?: string): Promise<any> {
    // In production, this would query external market data sources
    // For now, return simulated data based on category
    return {
      min: 100,
      max: 200,
      avg: 150,
      competitors: [
        { supplier: 'Competitor A', price: 140, source: 'Market Survey' },
        { supplier: 'Competitor B', price: 155, source: 'Public Tender' },
        { supplier: 'Competitor C', price: 148, source: 'Industry Report' },
      ],
      source: 'Simulated Market Data',
    };
  }

  private calculateOptimizedPrice(
    currentPrice: number,
    avgPrice: number,
    minPrice: number,
    maxPrice: number,
    priceVariance: number,
    marketData: any,
    supplier: SupplierProfile,
  ): any {
    let optimizedPrice = currentPrice;
    let targetPrice = currentPrice;
    let strategy: PriceStrategy = PriceStrategy.MARKET_BASED;

    // If current price is above market average, target market average
    if (currentPrice > marketData.avg * 1.1) {
      targetPrice = marketData.avg;
      strategy = PriceStrategy.MARKET_BASED;
    }
    // If high variance, target minimum historical
    else if (priceVariance > 0.2) {
      targetPrice = minPrice * 1.05; // Slight buffer
      strategy = PriceStrategy.COMPETITIVE;
    }
    // If supplier has strong position, use cost-plus
    else if (supplier.annual_revenue && supplier.annual_revenue > 100000000) {
      targetPrice = avgPrice * 0.95;
      strategy = PriceStrategy.COST_PLUS;
    }
    // Otherwise, aim for 5% reduction
    else {
      targetPrice = currentPrice * 0.95;
      strategy = PriceStrategy.COMPETITIVE;
    }

    // Ensure target is not below absolute minimum
    targetPrice = Math.max(targetPrice, minPrice * 0.98);

    const priceReduction = currentPrice - targetPrice;
    const priceReductionPct = currentPrice > 0 ? (priceReduction / currentPrice) * 100 : 0;

    // Volume discount tiers
    const volumeTiers = this.generateVolumeTiers(targetPrice, marketData);

    // Payment terms options
    const paymentTerms = [
      { terms: 'Net 30', discount: 0, description: 'Standard terms' },
      { terms: 'Net 45', discount: -0.5, description: 'Extended terms, slight price increase' },
      { terms: 'Net 60', discount: -1.0, description: 'Extended terms, moderate price increase' },
      { terms: '2/10 Net 30', discount: 2.0, description: '2% discount for payment within 10 days' },
      { terms: '1/15 Net 45', discount: 1.0, description: '1% discount for payment within 15 days' },
    ];

    // Should-cost model (simplified)
    const shouldCost = this.buildShouldCostModel(currentPrice, marketData);

    // Total cost analysis
    const totalCostAnalysis = this.analyzeTotalCost(currentPrice, targetPrice, supplier);

    // Price elasticity estimation
    const elasticity = this.estimateElasticity(currentPrice, marketData);

    return {
      optimizedPrice: targetPrice,
      targetPrice,
      priceReduction,
      priceReductionPct: Math.round(priceReductionPct * 100) / 100,
      strategy,
      costBreakdown: shouldCost,
      volumeTiers,
      paymentTerms,
      shouldCost,
      totalCostAnalysis,
      elasticity,
      drivers: [
        { driver: 'Market benchmark', impact: currentPrice > marketData.avg ? 'high' : 'low' },
        { driver: 'Historical variance', impact: priceVariance > 0.15 ? 'high' : 'medium' },
        { driver: 'Supplier leverage', impact: supplier.annual_revenue > 50000000 ? 'high' : 'medium' },
      ],
    };
  }

  private buildShouldCostModel(currentPrice: number, marketData: any): Record<string, any> {
    // Simplified should-cost breakdown
    const materialPct = 0.55;
    const laborPct = 0.20;
    const overheadPct = 0.15;
    const profitPct = 0.10;

    return {
      material_cost: currentPrice * materialPct,
      labor_cost: currentPrice * laborPct,
      overhead_cost: currentPrice * overheadPct,
      supplier_profit: currentPrice * profitPct,
      total_should_cost: currentPrice * (materialPct + laborPct + overheadPct + profitPct * 0.8),
      assumptions: [
        'Material costs based on commodity indices',
        'Labor rates based on regional averages',
        'Overhead at 15% of direct costs',
        'Target supplier profit at 8%',
      ],
    };
  }

  private analyzeTotalCost(currentPrice: number, targetPrice: number, supplier: SupplierProfile): Record<string, any> {
    // Total Cost of Ownership analysis
    const unitPrice = currentPrice;
    const targetUnitPrice = targetPrice;
    
    // Estimated additional costs
    const shippingPct = 0.03;
    const dutyPct = 0.05;
    const qualityCostPct = 0.02;
    const inventoryCarryingPct = 0.15; // Annual
    const paymentTermsCost = (supplier as any).payment_terms === 'Net 60' ? 0.015 : 0; // Opportunity cost

    const currentTCO = unitPrice * (1 + shippingPct + dutyPct + qualityCostPct + inventoryCarryingPct / 12 + paymentTermsCost);
    const targetTCO = targetUnitPrice * (1 + shippingPct + dutyPct + qualityCostPct + inventoryCarryingPct / 12 + paymentTermsCost);

    return {
      current_unit_price: unitPrice,
      target_unit_price: targetUnitPrice,
      shipping_cost_pct: shippingPct,
      duty_cost_pct: dutyPct,
      quality_cost_pct: qualityCostPct,
      inventory_carrying_pct: inventoryCarryingPct,
      payment_terms_cost_pct: paymentTermsCost,
      current_tco: currentTCO,
      target_tco: targetTCO,
      tco_savings: currentTCO - targetTCO,
      tco_savings_pct: currentTCO > 0 ? ((currentTCO - targetTCO) / currentTCO) * 100 : 0,
    };
  }

  private estimateElasticity(currentPrice: number, marketData: any): number {
    // Simplified elasticity estimation
    // Based on price position relative to market
    const pricePosition = currentPrice / marketData.avg;
    
    if (pricePosition > 1.3) return -2.5; // High price, elastic demand
    if (pricePosition > 1.1) return -1.8;
    if (pricePosition > 0.9) return -1.2;
    return -0.8; // Low price, inelastic
  }

  private generateVolumeTiers(targetPrice: number, marketData: any): any[] {
    return [
      { min_qty: 1, max_qty: 100, unit_price: targetPrice * 1.05, discount: 0 },
      { min_qty: 101, max_qty: 500, unit_price: targetPrice, discount: 5 },
      { min_qty: 501, max_qty: 1000, unit_price: targetPrice * 0.97, discount: 8 },
      { min_qty: 1001, max_qty: 5000, unit_price: targetPrice * 0.94, discount: 11 },
      { min_qty: 5001, max_qty: null, unit_price: targetPrice * 0.90, discount: 15 },
    ];
  }

  private async getAnnualVolumeSpend(
    organizationId: string,
    productId: string,
    supplierId: string,
  ): Promise<{ volume: number; spend: number }> {
    const result = await this.orderItemRepo
      .createQueryBuilder('oi')
      .leftJoin('oi.purchase_order', 'po')
      .where('po.organization_id = :orgId', { orgId: organizationId })
      .andWhere('oi.product_id = :productId', { productId })
      .andWhere('po.supplier_id = :supplierId', { supplierId })
      .andWhere('po.created_at >= :date', { date: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) })
      .select(['SUM(oi.quantity) as volume', 'SUM(oi.total_price) as spend'])
      .getRawOne();

    return {
      volume: Number(result?.volume || 0),
      spend: Number(result?.spend || 0),
    };
  }

  private determineOptimizationType(
    result: any,
    priceVariance: number,
    annualData: { volume: number; spend: number },
  ): PriceOptimizationType {
    if (priceVariance > 0.2) return PriceOptimizationType.UNIT_PRICE;
    if (annualData.volume > 10000) return PriceOptimizationType.VOLUME_DISCOUNT;
    if (result.paymentTerms && result.paymentTerms.some((t: any) => t.discount > 0)) {
      return PriceOptimizationType.PAYMENT_TERMS;
    }
    return PriceOptimizationType.UNIT_PRICE;
  }

  private generateNegotiationLevers(
    result: any,
    annualData: { volume: number; spend: number },
    marketData: any,
    supplier: SupplierProfile,
  ): any[] {
    const levers = [];

    // Volume leverage
    if (annualData.volume > 5000) {
      levers.push({
        lever: 'Volume Commitment',
        description: `Commit to ${annualData.volume} units annually for preferential pricing`,
        potential_savings: annualData.spend * 0.05,
        difficulty: 'low',
        risk: 'low',
      });
    }

    // Market benchmark
    if (marketData.competitors && marketData.competitors.length > 0) {
      const bestCompetitor = Math.min(...marketData.competitors.map((c: any) => c.price));
      if (bestCompetitor < result.targetPrice) {
        levers.push({
          lever: 'Competitive Benchmark',
          description: `Competitor offering at $${bestCompetitor}, use as negotiation anchor`,
          potential_savings: (result.targetPrice - bestCompetitor) * annualData.volume,
          difficulty: 'medium',
          risk: 'low',
        });
      }
    }

    // Payment terms
    levers.push({
      lever: 'Early Payment Discount',
      description: 'Offer 2/10 Net 30 for 2% price reduction',
      potential_savings: annualData.spend * 0.02,
      difficulty: 'low',
      risk: 'low',
    });

    // Multi-year contract
    levers.push({
      lever: 'Multi-Year Agreement',
      description: '3-year contract with annual price cap at CPI',
      potential_savings: annualData.spend * 0.03,
      difficulty: 'medium',
      risk: 'medium',
    });

    // Specification optimization
    levers.push({
      lever: 'Specification Review',
      description: 'Joint review of specifications to identify cost reduction opportunities',
      potential_savings: annualData.spend * 0.05,
      difficulty: 'high',
      risk: 'medium',
    });

    return levers;
  }

  private assessOptimizationRisks(result: any, supplier: SupplierProfile, annualData: any): any[] {
    const risks = [];

    // Supplier financial risk
    if (supplier.profit_margin !== undefined && supplier.profit_margin < 10) {
      risks.push({
        risk: 'Supplier margin compression',
        description: 'Aggressive price reduction may impact supplier viability',
        likelihood: 'medium',
        impact: 'high',
        mitigation: 'Phase reductions over 12-18 months, monitor supplier health',
      });
    }

    // Quality risk
    risks.push({
      risk: 'Quality degradation',
      description: 'Cost reduction pressure may lead to quality shortcuts',
      likelihood: 'low',
      impact: 'high',
      mitigation: 'Maintain quality clauses, increase inspection frequency',
    });

    // Supply continuity
    if (supplier.single_site) {
      risks.push({
        risk: 'Single site dependency',
        description: 'All supply from single facility',
        likelihood: 'medium',
        impact: 'high',
        mitigation: 'Qualify backup supplier, negotiate business continuity plan',
      });
    }

    // Market risk
    if (result.elasticity < -1.5) {
      risks.push({
        risk: 'Demand elasticity',
        description: 'Price reduction may not drive proportional volume increase',
        likelihood: 'medium',
        impact: 'medium',
        mitigation: 'Structure as volume tiers, not across-the-board reduction',
      });
    }

    return risks;
  }

  private assessComplexity(result: any, risks: any[]): string {
    const highRisks = risks.filter(r => r.impact === 'high').length;
    
    if (highRisks >= 2) return 'high';
    if (highRisks === 1 || risks.length >= 3) return 'medium';
    return 'low';
  }

  private estimateTimeline(result: any, risks: any[]): number {
    const complexity = this.assessComplexity(result, risks);
    
    switch (complexity) {
      case 'high': return 16;
      case 'medium': return 12;
      case 'low': return 8;
      default: return 12;
    }
  }
}