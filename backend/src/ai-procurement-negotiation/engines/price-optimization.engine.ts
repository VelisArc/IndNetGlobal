import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { PriceBenchmark } from '../entities/price-benchmark.entity';
import { NegotiationSession } from '../entities/negotiation-session.entity';
import { SupplierNegotiationProfile } from '../entities/supplier-negotiation-profile.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { OrderItem } from '../../procurement/entities/order-item.entity';
import { Product } from '../../catalog/entities/product.entity';
import { AuditService } from '../../audit/audit.service';

import {
  calculatePriceStatistics,
  calculateWeightedAveragePrice,
  calculatePriceElasticity,
  calculateTCO,
  calculateZOPA,
  NegotiationPosition,
} from '../negotiation-math.util';

export interface PriceOptimizationResult {
  productId: string;
  productName: string;
  supplierId: string;
  supplierName: string;
  currentPrice: number;
  optimizedPrice: number;
  savingsPotential: number;
  savingsPercentage: number;
  confidence: number;
  reasoning: string[];
  marketData: {
    benchmarkPrice: number;
    marketTrend: string;
    competitiveQuotes: Array<{ supplier: string; price: number }>;
    priceHistory: Array<{ date: Date; price: number }>;
  };
  tcoAnalysis: {
    unitTCO: number;
    costBreakdown: Record<string, number>;
    tcoSavings: number;
  };
  elasticityAnalysis: {
    predictedVolumeChange: number;
    revenueImpact: number;
    optimalPrice: number;
  };
  negotiationGuidance: {
    targetPrice: number;
    walkAwayPrice: number;
    anchoringPrice: number;
    concessionRoom: number;
    leveragePoints: string[];
  };
}

export interface CategoryPriceOptimization {
  category: string;
  subcategory?: string;
  totalSpend: number;
  optimizationPotential: number;
  optimizationPercentage: number;
  topOpportunities: PriceOptimizationResult[];
  categoryBenchmarks: {
    averagePrice: number;
    medianPrice: number;
    priceRange: { min: number; max: number };
    benchmarkPrice: number;
  };
  recommendations: Array<{
    type: 'consolidate' | 'renegotiate' | 'alternative_source' | 'specification_change' | 'volume_pooling';
    description: string;
    estimatedSavings: number;
    effortLevel: 'low' | 'medium' | 'high';
    timeline: string;
  }>;
}

@Injectable()
export class PriceOptimizationEngine {
  private readonly logger = new Logger(PriceOptimizationEngine.name);

  constructor(
    @InjectRepository(PriceBenchmark)
    private readonly benchmarkRepo: Repository<PriceBenchmark>,
    @InjectRepository(NegotiationSession)
    private readonly sessionRepo: Repository<NegotiationSession>,
    @InjectRepository(SupplierNegotiationProfile)
    private readonly supplierProfileRepo: Repository<SupplierNegotiationProfile>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Optimize price for a specific product-supplier combination
   */
  async optimizeProductPrice(
    organizationId: string,
    productId: string,
    supplierId: string,
    userId: string
  ): Promise<PriceOptimizationResult> {
    const product = await this.productRepo.findOne({
      where: { id: productId, organization_id: organizationId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Get current price from latest PO items
    const currentPriceData = await this.getCurrentPrice(organizationId, productId, supplierId);
    const currentPrice = currentPriceData.price;

    // Get benchmarks for this product/category
    const benchmarks = await this.getBenchmarks(organizationId, product);
    const benchmarkPrice = benchmarks.length > 0 ? benchmarks[0].benchmark_price : currentPrice;

    // Get competitive price history from POs
    const competitiveQuotes = await this.getCompetitiveQuotes(organizationId, productId, supplierId);
    const priceHistory = await this.getPriceHistory(organizationId, productId, supplierId);
    const marketTrend = benchmarks[0]?.market_context?.market_trend || 'stable';

    const benchmarkPrices = benchmarks.map(b => Number(b.benchmark_price));
    const stats = calculatePriceStatistics(benchmarkPrices.length > 0 ? benchmarkPrices : [currentPrice]);

    const optimizationResult = this.calculateOptimizedPrice(
      currentPrice,
      benchmarkPrice,
      stats,
      competitiveQuotes,
      marketTrend
    );

    const tcoAnalysis = await this.calculateTCOAnalysis(
      organizationId,
      productId,
      supplierId,
      currentPrice,
      optimizationResult.optimizedPrice
    );

    const elasticityAnalysis = this.calculateElasticityAnalysis(
      currentPrice,
      optimizationResult.optimizedPrice,
      product
    );

    const negotiationGuidance = this.generateNegotiationGuidance(
      currentPrice,
      benchmarkPrice,
      stats,
      competitiveQuotes,
      optimizationResult
    );

    const result: PriceOptimizationResult = {
      productId,
      productName: product.name,
      supplierId,
      supplierName: currentPriceData.supplierName,
      currentPrice,
      optimizedPrice: optimizationResult.optimizedPrice,
      savingsPotential: optimizationResult.savingsPotential,
      savingsPercentage: optimizationResult.savingsPercentage,
      confidence: optimizationResult.confidence,
      reasoning: optimizationResult.reasoning,
      marketData: {
        benchmarkPrice,
        marketTrend,
        competitiveQuotes,
        priceHistory,
      },
      tcoAnalysis,
      elasticityAnalysis,
      negotiationGuidance,
    };

    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'price_optimization_calculated',
      resource_type: 'product',
      resource_id: productId,
      metadata: {
        supplier_id: supplierId,
        current_price: currentPrice,
        optimized_price: optimizationResult.optimizedPrice,
        savings_potential: optimizationResult.savingsPotential,
        savings_percentage: optimizationResult.savingsPercentage,
      },
    });

    return result;
  }

  /**
   * Optimize prices across a category
   */
  async optimizeCategoryPrices(
    organizationId: string,
    category: string,
    subcategory?: string,
    userId?: string
  ): Promise<CategoryPriceOptimization> {
    // Get all POs in this category
    const pos = await this.poRepo.find({
      where: { organization_id: organizationId, category: category },
      relations: ['order_items'],
      order: { created_at: 'DESC' },
      take: 200,
    });

    const totalSpend = pos.reduce((sum, po) => sum + Number(po.total_amount || 0), 0);

    // Identify product-supplier pairs from PO items
    const productSupplierMap = new Map<string, { productName: string; supplierId: string; supplierName: string; avgPrice: number; quantity: number }>();

    for (const po of pos) {
      for (const item of po.order_items || []) {
        const key = `${item.component_name}__${po.supplier_id}`;
        const existing = productSupplierMap.get(key);
        if (existing) {
          existing.quantity += item.quantity;
          existing.avgPrice = (existing.avgPrice + Number(item.unit_price)) / 2;
        } else {
          productSupplierMap.set(key, {
            productName: item.component_name,
            supplierId: po.supplier_id || 'unknown',
            supplierName: po.supplier_name || 'Unknown',
            avgPrice: Number(item.unit_price),
            quantity: item.quantity,
          });
        }
      }
    }

    // Optimize each product-supplier combination
    const optimizations: PriceOptimizationResult[] = [];
    const productCache = new Map<string, Product | null>();

    for (const [key, entry] of productSupplierMap.entries()) {
      // Find matching product by name
      let product = productCache.get(entry.productName);
      if (product === undefined) {
        product = await this.productRepo.findOne({
          where: { organization_id: organizationId, name: entry.productName },
        });
        productCache.set(entry.productName, product);
      }

      if (!product) {
        // Use catalogue price data directly with benchmark fallback
        const optimizationResult = this.calculateOptimizedPrice(
          entry.avgPrice,
          entry.avgPrice,
          calculatePriceStatistics([entry.avgPrice]),
          [],
          'stable'
        );

        optimizations.push({
          productId: product?.id || key,
          productName: entry.productName,
          supplierId: entry.supplierId,
          supplierName: entry.supplierName,
          currentPrice: entry.avgPrice,
          optimizedPrice: optimizationResult.optimizedPrice,
          savingsPotential: optimizationResult.savingsPotential * entry.quantity,
          savingsPercentage: optimizationResult.savingsPercentage,
          confidence: optimizationResult.confidence,
          reasoning: optimizationResult.reasoning,
          marketData: {
            benchmarkPrice: entry.avgPrice,
            marketTrend: 'stable',
            competitiveQuotes: [],
            priceHistory: [],
          },
          tcoAnalysis: {
            unitTCO: entry.avgPrice,
            costBreakdown: { materialCost: entry.avgPrice * entry.quantity },
            tcoSavings: 0,
          },
          elasticityAnalysis: {
            predictedVolumeChange: 0,
            revenueImpact: 0,
            optimalPrice: entry.avgPrice,
          },
          negotiationGuidance: {
            targetPrice: optimizationResult.optimizedPrice,
            walkAwayPrice: entry.avgPrice,
            anchoringPrice: entry.avgPrice * 0.9,
            concessionRoom: 0,
            leveragePoints: [],
          },
        });
        continue;
      }

      try {
        const opt = await this.optimizeProductPrice(
          organizationId,
          product.id,
          entry.supplierId,
          userId || ''
        );
        if (opt.savingsPotential > 0) {
          optimizations.push(opt);
        }
      } catch (error) {
        this.logger.warn(`Failed to optimize ${entry.productName}: ${error.message}`);
      }
    }

    optimizations.sort((a, b) => b.savingsPotential - a.savingsPotential);

    // Category benchmarks
    const allBenchmarks = await this.getCategoryBenchmarks(organizationId, category);
    const benchmarkPrices = allBenchmarks.map(b => Number(b.benchmark_price));
    const catStats = calculatePriceStatistics(benchmarkPrices.length > 0 ? benchmarkPrices : [totalSpend]);

    const optimizationPotential = optimizations.reduce((sum, o) => sum + o.savingsPotential, 0);
    const optimizationPercentage = totalSpend > 0 ? (optimizationPotential / totalSpend) * 100 : 0;

    const recommendations = this.generateCategoryRecommendations(
      optimizations,
      totalSpend,
      category
    );

    return {
      category,
      subcategory,
      totalSpend: Math.round(totalSpend * 100) / 100,
      optimizationPotential: Math.round(optimizationPotential * 100) / 100,
      optimizationPercentage: Math.round(optimizationPercentage * 100) / 100,
      topOpportunities: optimizations.slice(0, 20),
      categoryBenchmarks: {
        averagePrice: Math.round(catStats.mean * 100) / 100,
        medianPrice: Math.round(catStats.median * 100) / 100,
        priceRange: { min: catStats.min, max: catStats.max },
        benchmarkPrice: Math.round(catStats.median * 100) / 100,
      },
      recommendations,
    };
  }

  /**
   * Identify price anomalies using internal history and benchmarks
   */
  async detectPriceAnomalies(
    organizationId: string,
    threshold: number = 2.0
  ): Promise<Array<{
    productName: string;
    supplierId: string;
    supplierName: string;
    currentPrice: number;
    expectedPrice: number;
    deviation: number;
    deviationStdDev: number;
    severity: 'low' | 'medium' | 'high' | 'critical';
    possibleCauses: string[];
  }>> {
    const anomalies = [];

    // Analyze PO item prices against historical PO prices for the same component/supplier
    const recentPOs = await this.poRepo.find({
      where: { organization_id: organizationId },
      relations: ['order_items'],
      order: { created_at: 'DESC' },
      take: 300,
    });

    // Build price history per (component_name, supplier_id)
    const historyMap = new Map<string, number[]>();
    for (const po of recentPOs) {
      const supplierKey = po.supplier_id || 'unknown';
      for (const item of po.order_items || []) {
        const key = `${item.component_name}__${supplierKey}`;
        const prices = historyMap.get(key) || [];
        prices.push(Number(item.unit_price));
        historyMap.set(key, prices);
      }
    }

    // Also gather approved benchmarks per product name
    const benchmarks = await this.benchmarkRepo.find({
      where: { organization_id: organizationId, status: 'approved' as any },
      take: 200,
    });
    const benchmarkMap = new Map<string, number>();
    for (const b of benchmarks) {
      const key = b.product_name?.toLowerCase();
      if (key) benchmarkMap.set(key, Number(b.benchmark_price));
    }

    for (const [key, prices] of historyMap.entries()) {
      if (prices.length < 4) continue;

      const stats = calculatePriceStatistics(prices);
      if (stats.stdDev === 0) continue;

      // Check latest price against history stats and benchmark
      const latestPrice = prices[0];
      const reference = benchmarkMap.has(key.split('__')[0].toLowerCase())
        ? benchmarkMap.get(key.split('__')[0].toLowerCase())!
        : stats.mean;

      const deviation = latestPrice - reference;
      const denominator = stats.stdDev > 0 ? stats.stdDev : Math.abs(reference) * 0.05 || 1;
      const deviationStdDev = Math.abs(deviation) / denominator;

      if (deviationStdDev >= threshold) {
        let severity: 'low' | 'medium' | 'high' | 'critical';
        if (deviationStdDev >= 4) severity = 'critical';
        else if (deviationStdDev >= 3) severity = 'high';
        else if (deviationStdDev >= 2.5) severity = 'medium';
        else severity = 'low';

        const [productName, supplierId] = key.split('__');
        const supplierName = this.findSupplierName(recentPOs, supplierId);

        anomalies.push({
          productName,
          supplierId,
          supplierName,
          currentPrice: Math.round(latestPrice * 100) / 100,
          expectedPrice: Math.round(reference * 100) / 100,
          deviation: Math.round(deviation * 100) / 100,
          deviationStdDev: Math.round(deviationStdDev * 100) / 100,
          severity,
          possibleCauses: this.identifyAnomalyCauses(deviation, reference),
        });
      }
    }

    const severityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
    anomalies.sort((a, b) => {
      if (severityOrder[b.severity] !== severityOrder[a.severity]) {
        return severityOrder[b.severity] - severityOrder[a.severity];
      }
      return b.deviationStdDev - a.deviationStdDev;
    });

    return anomalies;
  }

  /**
   * Generate price negotiation strategy based on market data and history
   */
  async generateNegotiationStrategy(
    organizationId: string,
    productId: string,
    supplierId: string,
    targetSavingsPercentage: number = 10
  ): Promise<{
    currentPrice: number;
    targetPrice: number;
    walkAwayPrice: number;
    anchoringPrice: number;
    marketPosition: 'advantaged' | 'at_market' | 'disadvantaged' | 'significantly_disadvantaged';
    leveragePoints: string[];
    risks: string[];
    recommendedTactics: string[];
    concessionStrategy: {
      maxConcession: number;
      concessionPace: 'fast' | 'moderate' | 'slow';
      requireReciprocity: boolean;
    };
  }> {
    const product = await this.productRepo.findOne({
      where: { id: productId, organization_id: organizationId },
    });

    const currentPriceData = await this.getCurrentPrice(organizationId, productId, supplierId);
    const currentPrice = currentPriceData.price;

    const benchmarks = product ? await this.getBenchmarks(organizationId, product!) : [];
    const benchmarkPrice = benchmarks.length > 0 ? Number(benchmarks[0].benchmark_price) : currentPrice;

    const competitiveQuotes = await this.getCompetitiveQuotes(organizationId, productId, supplierId);
    const supplierProfile = await this.supplierProfileRepo.findOne({
      where: { organization_id: organizationId, supplier_id: supplierId },
    });

    const targetPrice = currentPrice * (1 - targetSavingsPercentage / 100);
    const walkAwayPrice = Math.max(benchmarkPrice * 1.05, currentPrice * 0.98);
    const anchoringPrice = targetPrice * 0.9;

    let marketPosition: 'advantaged' | 'at_market' | 'disadvantaged' | 'significantly_disadvantaged';
    if (benchmarkPrice === 0 || currentPrice === 0) marketPosition = 'at_market';
    else if (currentPrice <= benchmarkPrice * 0.9) marketPosition = 'advantaged';
    else if (currentPrice <= benchmarkPrice * 1.1) marketPosition = 'at_market';
    else if (currentPrice <= benchmarkPrice * 1.2) marketPosition = 'disadvantaged';
    else marketPosition = 'significantly_disadvantaged';

    const leveragePoints: string[] = [];
    if (competitiveQuotes.length > 0) {
      const bestCompetitive = Math.min(...competitiveQuotes.map(q => q.price));
      if (bestCompetitive < currentPrice) {
        leveragePoints.push(`Alternative supplier offers ${bestCompetitive}`);
      }
    }
    if (benchmarkPrice > 0 && benchmarkPrice < currentPrice * 0.95) {
      leveragePoints.push(`Internal benchmark at ${benchmarkPrice} is below current price`);
    }
    if (supplierProfile?.financial_profile?.price_stability === 'volatile') {
      leveragePoints.push('Supplier price volatility creates negotiation opportunity');
    }
    if (supplierProfile?.behavioral_patterns?.responds_to_data === 'well') {
      leveragePoints.push('Supplier responds well to data-driven arguments');
    }

    const risks: string[] = [];
    if (supplierProfile?.risk_factors?.supply_reliability === 'low') {
      risks.push('Supplier reliability concerns - aggressive negotiation may impact delivery');
    }
    if (supplierProfile?.behavioral_patterns?.walks_away_easily) {
      risks.push('Supplier has high walk-away tendency');
    }
    if (marketPosition === 'advantaged') {
      risks.push('Already well-positioned - limited upside');
    }
    if (competitiveQuotes.length === 0 && marketPosition === 'significantly_disadvantaged') {
      risks.push('No alternative source - limited leverage');
    }

    const recommendedTactics: string[] = [];
    if (supplierProfile?.behavioral_patterns?.responds_to_data === 'well') {
      recommendedTactics.push('Present detailed benchmark analysis and market data');
    }
    if (competitiveQuotes.length > 0) {
      recommendedTactics.push('Reference competitive alternatives without revealing sources');
    }
    if (supplierProfile?.behavioral_patterns?.values_relationship === 'high') {
      recommendedTactics.push('Frame negotiation as partnership enhancement');
    }
    recommendedTactics.push('Use objective criteria (benchmarks, indices) rather than positional bargaining');

    const concessionStrategy: {
      maxConcession: number;
      concessionPace: 'fast' | 'moderate' | 'slow';
      requireReciprocity: boolean;
    } = {
      maxConcession: currentPrice - targetPrice,
      concessionPace: 'moderate',
      requireReciprocity: true,
    };

    if (marketPosition === 'significantly_disadvantaged') {
      concessionStrategy.concessionPace = 'fast';
      concessionStrategy.maxConcession = currentPrice - walkAwayPrice;
    } else if (marketPosition === 'advantaged') {
      concessionStrategy.concessionPace = 'slow';
    }

    return {
      currentPrice: Math.round(currentPrice * 100) / 100,
      targetPrice: Math.round(targetPrice * 100) / 100,
      walkAwayPrice: Math.round(walkAwayPrice * 100) / 100,
      anchoringPrice: Math.round(anchoringPrice * 100) / 100,
      marketPosition,
      leveragePoints,
      risks,
      recommendedTactics,
      concessionStrategy,
    };
  }

  // ==================== Private Helper Methods ====================

  private async getCurrentPrice(
    organizationId: string,
    productId: string,
    supplierId: string
  ): Promise<{ price: number; supplierName: string }> {
    // Try product base price first
    const product = await this.productRepo.findOne({
      where: { id: productId, organization_id: organizationId },
    });

    if (product?.base_price) {
      return { price: Number(product.base_price), supplierName: supplierId };
    }

    // Try latest PO items matching the product name
    const po = await this.poRepo.findOne({
      where: { organization_id: organizationId, supplier_id: supplierId },
      relations: ['order_items'],
      order: { created_at: 'DESC' },
    });

    if (po && product) {
      const item = po.order_items.find(i => i.component_name.toLowerCase() === product.name.toLowerCase());
      if (item) {
        return { price: Number(item.unit_price), supplierName: po.supplier_name || supplierId };
      }
    }

    return { price: 0, supplierName: supplierId };
  }

  private async getBenchmarks(
    organizationId: string,
    product: Product
  ): Promise<PriceBenchmark[]> {
    return this.benchmarkRepo.find({
      where: {
        organization_id: organizationId,
        product_name: product.name,
        status: 'approved' as any,
        effective_date: LessThanOrEqual(new Date()),
      },
      order: { effective_date: 'DESC' },
      take: 20,
    });
  }

  private async getCategoryBenchmarks(
    organizationId: string,
    category: string
  ): Promise<PriceBenchmark[]> {
    return this.benchmarkRepo.find({
      where: {
        organization_id: organizationId,
        category: category,
        status: 'approved' as any,
        effective_date: LessThanOrEqual(new Date()),
      },
      order: { effective_date: 'DESC' },
      take: 50,
    });
  }

  private async getCompetitiveQuotes(
    organizationId: string,
    productId: string,
    excludeSupplierId: string
  ): Promise<Array<{ supplier: string; price: number }>> {
    const product = await this.productRepo.findOne({ where: { id: productId } });
    if (!product) return [];

    // Find historical prices from other suppliers for the same component
    const pos = await this.poRepo.find({
      where: { organization_id: organizationId },
      relations: ['order_items'],
      order: { created_at: 'DESC' },
      take: 200,
    });

    const quotes = new Map<string, number[]>();
    for (const po of pos) {
      if (po.supplier_id === excludeSupplierId) continue;
      for (const item of po.order_items || []) {
        if (item.component_name.toLowerCase() === product.name.toLowerCase()) {
          const supplierName = po.supplier_name || po.supplier_id || 'Unknown';
          const prices = quotes.get(supplierName) || [];
          prices.push(Number(item.unit_price));
          quotes.set(supplierName, prices);
        }
      }
    }

    return Array.from(quotes.entries())
      .map(([supplier, prices]) => ({
        supplier,
        price: prices.reduce((a, b) => a + b, 0) / prices.length,
      }))
      .sort((a, b) => a.price - b.price)
      .slice(0, 5);
  }

  private async getPriceHistory(
    organizationId: string,
    productId: string,
    supplierId: string
  ): Promise<Array<{ date: Date; price: number }>> {
    const product = await this.productRepo.findOne({ where: { id: productId } });
    if (!product) return [];

    const pos = await this.poRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
      relations: ['order_items'],
      order: { created_at: 'DESC' },
      take: 20,
    });

    const history: Array<{ date: Date; price: number }> = [];
    for (const po of pos) {
      const item = po.order_items.find(i => i.component_name.toLowerCase() === product.name.toLowerCase());
      if (item) {
        history.push({ date: po.created_at, price: Number(item.unit_price) });
      }
    }

    return history;
  }

  private calculateOptimizedPrice(
    currentPrice: number,
    benchmarkPrice: number,
    stats: ReturnType<typeof calculatePriceStatistics>,
    competitiveQuotes: Array<{ supplier: string; price: number }>,
    marketTrend: string
  ): {
    optimizedPrice: number;
    savingsPotential: number;
    savingsPercentage: number;
    confidence: number;
    reasoning: string[];
  } {
    const reasoning: string[] = [];
    let optimizedPrice = currentPrice;
    let confidence = 0.5;

    if (currentPrice === 0) {
      return {
        optimizedPrice: 0,
        savingsPotential: 0,
        savingsPercentage: 0,
        confidence: 0,
        reasoning: ['No current price data available'],
      };
    }

    if (benchmarkPrice > 0 && benchmarkPrice < currentPrice) {
      optimizedPrice = benchmarkPrice * 1.02;
      reasoning.push(`Benchmark price (${benchmarkPrice}) is below current price (${currentPrice})`);
      confidence += 0.2;
    }

    if (competitiveQuotes.length > 0) {
      const bestCompetitive = competitiveQuotes[0].price;
      if (bestCompetitive < optimizedPrice) {
        optimizedPrice = Math.max(bestCompetitive * 1.01, optimizedPrice * 0.98);
        reasoning.push(`Alternative supplier offers ${bestCompetitive} from ${competitiveQuotes[0].supplier}`);
        confidence += 0.15;
      }
    }

    if (marketTrend === 'falling') {
      optimizedPrice *= 0.98;
      reasoning.push('Market trend is falling - additional room for negotiation');
      confidence += 0.1;
    } else if (marketTrend === 'rising') {
      optimizedPrice *= 1.02;
      reasoning.push('Market trend is rising - limited negotiation room');
      confidence -= 0.1;
    }

    if (stats.coefficientOfVariation > 20) {
      reasoning.push('High price volatility in market - benchmarks less reliable');
      confidence -= 0.15;
    }

    if (stats.min > 0) {
      const floorPrice = stats.min * 1.05;
      if (optimizedPrice < floorPrice) {
        optimizedPrice = floorPrice;
        reasoning.push(`Adjusted to market floor price (${Math.round(floorPrice * 100) / 100})`);
      }
    }

    optimizedPrice = Math.min(optimizedPrice, currentPrice);

    const savingsPotential = currentPrice - optimizedPrice;
    const savingsPercentage = currentPrice > 0 ? (savingsPotential / currentPrice) * 100 : 0;
    confidence = Math.max(0.1, Math.min(0.95, confidence));

    return {
      optimizedPrice: Math.round(optimizedPrice * 100) / 100,
      savingsPotential: Math.round(savingsPotential * 100) / 100,
      savingsPercentage: Math.round(savingsPercentage * 100) / 100,
      confidence: Math.round(confidence * 100) / 100,
      reasoning,
    };
  }

  private async calculateTCOAnalysis(
    organizationId: string,
    productId: string,
    supplierId: string,
    currentPrice: number,
    optimizedPrice: number
  ): Promise<{
    unitTCO: number;
    costBreakdown: Record<string, number>;
    tcoSavings: number;
  }> {
    const annualVolume = await this.estimateAnnualVolume(organizationId, productId, supplierId);
    const paymentTermsDays = await this.estimatePaymentTerms(organizationId, supplierId);

    const currentTCO = calculateTCO({
      unitPrice: currentPrice,
      annualVolume,
      paymentTermsDays,
    });

    const optimizedTCO = calculateTCO({
      unitPrice: optimizedPrice,
      annualVolume,
      paymentTermsDays,
    });

    return {
      unitTCO: optimizedTCO.unitTCO,
      costBreakdown: optimizedTCO.costBreakdown,
      tcoSavings: Math.round((currentTCO.totalAnnualCost - optimizedTCO.totalAnnualCost) * 100) / 100,
    };
  }

  private async estimateAnnualVolume(
    organizationId: string,
    productId: string,
    supplierId: string
  ): Promise<number> {
    const product = await this.productRepo.findOne({ where: { id: productId } });
    if (!product) return 1000;

    const pos = await this.poRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
      relations: ['order_items'],
      take: 50,
    });

    let volume = 0;
    for (const po of pos) {
      for (const item of po.order_items || []) {
        if (item.component_name.toLowerCase() === product.name.toLowerCase()) {
          volume += item.quantity;
        }
      }
    }

    return volume > 0 ? volume : 1000;
  }

  private async estimatePaymentTerms(organizationId: string, supplierId: string): Promise<number> {
    const po = await this.poRepo.findOne({
      where: { organization_id: organizationId, supplier_id: supplierId, payment_terms: In(['Net 30', 'Net 60', 'Net 90']) },
      order: { created_at: 'DESC' },
    });

    const termsMap: Record<string, number> = { 'Net 30': 30, 'Net 60': 60, 'Net 90': 90 };
    return po?.payment_terms ? (termsMap[po.payment_terms] || 30) : 30;
  }

  private calculateElasticityAnalysis(
    currentPrice: number,
    optimizedPrice: number,
    product: Product
  ): {
    predictedVolumeChange: number;
    revenueImpact: number;
    optimalPrice: number;
  } {
    const elasticity = -1.5;
    const baseVolume = 1000;
    const elasticityResult = calculatePriceElasticity(currentPrice, baseVolume, optimizedPrice, elasticity);

    let optimalPrice = currentPrice;
    let maxRevenue = currentPrice * baseVolume;

    if (currentPrice > 0) {
      for (let p = currentPrice * 0.7; p <= currentPrice * 1.3; p += currentPrice * 0.01) {
        const result = calculatePriceElasticity(currentPrice, baseVolume, p, elasticity);
        const revenue = p * result.predictedVolume;
        if (revenue > maxRevenue) {
          maxRevenue = revenue;
          optimalPrice = p;
        }
      }
    }

    return {
      predictedVolumeChange: elasticityResult.volumeChangePercentage,
      revenueImpact: elasticityResult.revenueImpact,
      optimalPrice: Math.round(optimalPrice * 100) / 100,
    };
  }

  private generateNegotiationGuidance(
    currentPrice: number,
    benchmarkPrice: number,
    stats: ReturnType<typeof calculatePriceStatistics>,
    competitiveQuotes: Array<{ supplier: string; price: number }>,
    optimizationResult: any
  ): {
    targetPrice: number;
    walkAwayPrice: number;
    anchoringPrice: number;
    concessionRoom: number;
    leveragePoints: string[];
  } {
    const targetPrice = optimizationResult.optimizedPrice;
    const walkAwayPrice = Math.max(benchmarkPrice * 1.05, currentPrice * 0.98);
    const anchoringPrice = targetPrice * 0.92;
    const concessionRoom = currentPrice - targetPrice;

    const leveragePoints: string[] = [];
    if (benchmarkPrice > 0 && benchmarkPrice < currentPrice) {
      leveragePoints.push(`Market benchmark at ${benchmarkPrice} (${((currentPrice - benchmarkPrice) / currentPrice * 100).toFixed(1)}% below current)`);
    }
    if (competitiveQuotes.length > 0) {
      leveragePoints.push(`${competitiveQuotes.length} alternative suppliers identified`);
    }
    if (stats.coefficientOfVariation < 15 && stats.mean > 0) {
      leveragePoints.push('Stable market pricing supports benchmark-based negotiation');
    }

    return {
      targetPrice,
      walkAwayPrice: Math.round(walkAwayPrice * 100) / 100,
      anchoringPrice: Math.round(anchoringPrice * 100) / 100,
      concessionRoom: Math.round(concessionRoom * 100) / 100,
      leveragePoints,
    };
  }

  private findSupplierName(pos: PurchaseOrder[], supplierId: string): string {
    for (const po of pos) {
      if (po.supplier_id === supplierId && po.supplier_name) {
        return po.supplier_name;
      }
    }
    return supplierId;
  }

  private identifyAnomalyCauses(deviation: number, reference: number): string[] {
    const causes: string[] = [];
    if (deviation > 0) {
      causes.push('Possible volume discount not applied');
      causes.push('Supplier-specific pricing premium');
      causes.push('Outdated contract pricing');
      causes.push('Expedited delivery or special handling costs');
    } else {
      causes.push('Negotiated volume discount');
      causes.push('Preferred supplier pricing');
      causes.push('Long-term contract favorable terms');
      causes.push('Possible data quality issue in reference price');
    }
    return causes;
  }

  private generateCategoryRecommendations(
    optimizations: PriceOptimizationResult[],
    totalSpend: number,
    category: string
  ): Array<{
    type: 'consolidate' | 'renegotiate' | 'alternative_source' | 'specification_change' | 'volume_pooling';
    description: string;
    estimatedSavings: number;
    effortLevel: 'low' | 'medium' | 'high';
    timeline: string;
  }> {
    const recommendations = [];

    const supplierCounts = new Map<string, number>();
    for (const opt of optimizations) {
      supplierCounts.set(opt.supplierId, (supplierCounts.get(opt.supplierId) || 0) + 1);
    }
    const multiProductSuppliers = Array.from(supplierCounts.values()).filter(c => c > 3).length;

    if (multiProductSuppliers > 0) {
      recommendations.push({
        type: 'consolidate' as const,
        description: `Consolidate spend across ${multiProductSuppliers} suppliers providing 3+ products for volume leverage`,
        estimatedSavings: Math.round(totalSpend * 0.03 * 100) / 100,
        effortLevel: 'medium' as const,
        timeline: '3-6 months',
      });
    }

    const highSavingsItems = optimizations.filter(o => o.savingsPercentage > 15);
    if (highSavingsItems.length > 0) {
      recommendations.push({
        type: 'renegotiate' as const,
        description: `Renegotiate ${highSavingsItems.length} products with >15% savings potential`,
        estimatedSavings: Math.round(highSavingsItems.reduce((sum, o) => sum + o.savingsPotential, 0) * 100) / 100,
        effortLevel: 'medium' as const,
        timeline: '1-3 months',
      });
    }

    const singleSourceItems = optimizations.filter(o => o.marketData.competitiveQuotes.length === 0);
    if (singleSourceItems.length > 0) {
      recommendations.push({
        type: 'alternative_source' as const,
        description: `Qualify alternative suppliers for ${singleSourceItems.length} items without competitive quotes`,
        estimatedSavings: Math.round(totalSpend * 0.05 * 100) / 100,
        effortLevel: 'high' as const,
        timeline: '6-12 months',
      });
    }

    recommendations.push({
      type: 'specification_change' as const,
      description: 'Review product specifications for over-engineering or standardization opportunities',
      estimatedSavings: Math.round(totalSpend * 0.02 * 100) / 100,
      effortLevel: 'high' as const,
      timeline: '6-12 months',
    });

    return recommendations;
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async dailyPriceMonitoring(): Promise<void> {
    this.logger.log('Running daily price anomaly detection');
    // Anomaly detection is run on-demand per organization; scheduled sweep would
    // iterate active organizations here once a multi-tenant scheduler is wired.
  }
}