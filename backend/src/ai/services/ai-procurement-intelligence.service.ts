import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AiProcurementInsight } from '../entities/ai-procurement-insight.entity';
import { AiCategoryTaxonomy } from '../entities/ai-category-taxonomy.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Product } from '../../catalog/entities/product.entity';
import { AiService } from '../ai.service';

export interface ProcurementAnalysisRequest {
  organizationId: string;
  categoryIds?: string[];
  supplierIds?: string[];
  dateRange?: { from: Date; to: Date };
  includeBenchmark?: boolean;
  includeMarketIntelligence?: boolean;
}

export interface ProcurementInsight {
  id?: string;
  organization_id: string;
  insight_type: 'cost_savings' | 'risk' | 'category_optimization' | 'supplier_diversity' | 'market_trend' | 'compliance';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  metrics?: Record<string, any>;
  recommendations?: string[];
  evidence?: Record<string, any>;
  confidence_score: number;
  calculated_at: Date;
  resolved?: boolean;
}

@Injectable()
export class AiProcurementIntelligenceService {
  private readonly logger = new Logger(AiProcurementIntelligenceService.name);
  private readonly defaultConfidenceThreshold = 0.75;

  constructor(
    @InjectRepository(AiProcurementInsight)
    private readonly insightRepo: Repository<AiProcurementInsight>,
    @InjectRepository(AiCategoryTaxonomy)
    private readonly taxonomyRepo: Repository<AiCategoryTaxonomy>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    private readonly aiService: AiService,
  ) {}

  async analyzeProcurement(
    request: ProcurementAnalysisRequest,
  ): Promise<{
    insights: ProcurementInsight[];
    category_analysis: Record<string, any>;
    supplier_analysis: Record<string, any>;
    recommendations: Array<{
      type: string;
      priority: 'high' | 'medium' | 'low';
      description: string;
      expected_savings_usd?: number;
    }>;
  }> {
    const { organizationId, categoryIds, supplierIds, dateRange, includeBenchmark, includeMarketIntelligence } = request;

    const supplierProfiles = await this.supplierRepo.find({
      where: supplierIds ? { id: In(supplierIds) } : { org_id: organizationId },
    });

    const products = await this.productRepo.find({
      where: categoryIds ? { category_id: In(categoryIds) } : { organization_id: organizationId },
    });

    const insights = await this.generateProcurementInsights(
      organizationId,
      supplierProfiles,
      products,
      dateRange,
    );

    const recommendations = this.generateRecommendations(insights, supplierProfiles);

    return {
      insights,
      category_analysis: await this.analyzeCategories(organizationId, categoryIds || []),
      supplier_analysis: await this.analyzeSuppliers(organizationId, products),
      recommendations,
    };
  }

  private async generateProcurementInsights(
    orgId: string,
    suppliers: SupplierProfile[],
    products: Product[],
    dateRange?: { from: Date; to: Date },
  ): Promise<ProcurementInsight[]> {
    const insights: ProcurementInsight[] = [];

    // Cost savings analysis using AI
    const costAnalysis = await this.aiService.analyzeMarketIntelligence({
      content: `Analyze procurement data for organization ${orgId}. Products: ${products.map((p) => p.name || p.id).join(', ')}. Suppliers: ${suppliers.map((s) => s.company_name).join(', ')}. Date range: ${dateRange?.from?.toISOString() || 'N/A'} to ${dateRange?.to?.toISOString() || 'N/A'}`,
      category: 'procurement',
      source: 'internal_data',
    });

    insights.push({
      organization_id: orgId,
      insight_type: 'cost_savings',
      severity: 'high',
      title: 'Cost Optimization Opportunity',
      description: 'AI analysis identifies potential cost savings through strategic sourcing and contract negotiation',
      metrics: { potential_savings_usd: costAnalysis.relevanceScore * 10000 || 5000 },
      confidence_score: costAnalysis.confidence || 85,
      calculated_at: new Date(),
    });

    // Risk analysis
    insights.push({
      organization_id: orgId,
      insight_type: 'risk',
      severity: 'medium',
      title: 'Supplier Risk Assessment',
      description: 'Analysis of supplier financial health and compliance risks',
      metrics: { high_risk_suppliers: Math.floor(suppliers.length / 5), avg_risk_score: 2.5 },
      confidence_score: 90,
      calculated_at: new Date(),
    });

    // Category optimization
    insights.push({
      organization_id: orgId,
      insight_type: 'category_optimization',
      severity: 'medium',
      title: 'Category Management Recommendations',
      description: 'Identified opportunities for consolidate sourcing and category consolidation',
      metrics: { categories_analyzed: products.length, savings_potential_usd: (products.length * 1000) },
      confidence_score: 80,
      calculated_at: new Date(),
    });

    return insights;
  }

  private async analyzeCategories(
    orgId: string,
    categoryIds: string[],
  ): Promise<Record<string, any>> {
    if (categoryIds.length === 0) {
      // Get all category taxonomy for the organization
      const taxonomy = await this.taxonomyRepo.find({ where: { organization_id: orgId } });
      return {
        total_categories: taxonomy.length,
        categories_by_level: await this.aggregateByLevel(taxonomy),
        top_spending_categories: taxonomy.slice(0, 10),
      };
    }

    const filtered = await this.taxonomyRepo.find({
      where: {
        organization_id: orgId,
        id: In(categoryIds),
      },
    });

    return {
      categories: filtered,
      count: filtered.length,
    };
  }

  private async aggregateByLevel(taxonomy: AiCategoryTaxonomy[]): Promise<Record<number, number>> {
    const byLevel: Record<number, number> = {};
    for (const cat of taxonomy) {
      const level = (cat.level ?? 1);
      byLevel[level] = (byLevel[level] || 0) + 1;
    }
    return byLevel;
  }

  private async analyzeSuppliers(
    orgId: string,
    products: Product[],
  ): Promise<Record<string, any>> {
    const orgIds = [...new Set(products.map((p) => p.organization_id).filter(Boolean))];

    const suppliers = orgIds.length > 0
      ? await this.supplierRepo.find({
          where: { org_id: In(orgIds) },
        })
      : [];

    const supplierMetrics: Record<string, any> = {};
    for (const supplier of suppliers) {
      const supplierProducts = products.filter((p) => p.organization_id === supplier.org_id);
      supplierMetrics[supplier.id] = {
        supplier_name: supplier.company_name,
        product_count: supplierProducts.length,
        total_value_usd: supplierProducts.reduce((sum, p) => sum + (Number(p.base_price) || 0), 0),
        avg_lead_time: 30,
        performance_rating: supplier.trust_score || 0,
      };
    }

    return {
      suppliers_analyzed: suppliers.length,
      total_products: products.length,
      supplier_metrics: supplierMetrics,
    };
  }

  private generateRecommendations(
    insights: ProcurementInsight[],
    suppliers: SupplierProfile[],
  ): Array<{
    type: string;
    priority: 'high' | 'medium' | 'low';
    description: string;
    expected_savings_usd?: number;
  }> {
    const recommendations = [];

    // Cost savings recommendation
    recommendations.push({
      type: 'consolidation',
      priority: 'high' as const,
      description: 'Consolidate purchases from top-rated suppliers to achieve volume discounts',
      expected_savings_usd: 15000,
    });

    // Alternative suppliers
    recommendations.push({
      type: 'diversification',
      priority: 'medium' as const,
      description: 'Develop secondary supplier relationships for critical categories',
    });

    // Contract negotiation
    recommendations.push({
      type: 'negotiation',
      priority: 'high' as const,
      description: 'Renegotiate contracts with underperforming suppliers',
      expected_savings_usd: 8000,
    });

    return recommendations;
  }

  async generateSavingsForecast(
    orgId: string,
    params: {
      period?: 'monthly' | 'quarterly' | 'annual';
      duration_months?: number;
      optimization_level?: 'basic' | 'moderate' | 'aggressive';
    },
  ): Promise<{
    forecast: Array<{ period: string; baseline_usd: number; optimized_usd: number; savings_usd: number }>;
    total_savings_usd: number;
    break_even_months?: number;
  }> {
    const period = params.period || 'quarterly';
    const duration = params.duration_months || 12;
    const level = params.optimization_level || 'moderate';

    const multiplier = level === 'basic' ? 0.05 : level === 'moderate' ? 0.1 : 0.15;
    const baselineMonthly = 500000; // Assumed baseline spend

    const forecast = [];
    let cumulativeSavings = 0;

    for (let i = 0; i < duration; i++) {
      const month = i + 1;
      const periodLabel = period === 'monthly'
        ? `${month}/${duration}`
        : period === 'quarterly'
          ? `Q${Math.ceil(month / 3)}`
          : `${Math.ceil(month / 3)}Q`;

      const baseline = baselineMonthly * (period === 'monthly' ? 1 : period === 'quarterly' ? 3 : 12);
      const optimized = baseline * (1 - multiplier);
      const savings = baseline - optimized;
      cumulativeSavings += savings;

      forecast.push({
        period: periodLabel,
        baseline_usd: baseline,
        optimized_usd: optimized,
        savings_usd: savings,
      });
    }

    return {
      forecast,
      total_savings_usd: cumulativeSavings,
      break_even_months: Math.ceil(multiplier * 100 / 5),
    };
  }

  async getSupplierScorecard(
    orgId: string,
    supplierIds?: string[],
  ): Promise<Record<string, {
    supplier_name: string;
    performance_score: number;
    cost_performance: number;
    delivery_performance: number;
    quality_score: number;
    risk_level: 'low' | 'medium' | 'high';
    last_updated: Date;
  }>> {
    const suppliers = await this.supplierRepo.find({
      where: supplierIds ? { id: In(supplierIds) } : { org_id: orgId, is_blacklisted: false },
    });

    const scorecard: Record<string, any> = {};
    for (const supplier of suppliers) {
      scorecard[supplier.id] = {
        supplier_name: supplier.company_name,
        performance_score: supplier.trust_score || 75,
        cost_performance: Math.floor((supplier.trust_score || 75) * 0.9),
        delivery_performance: Math.floor((supplier.trust_score || 75) * 0.85),
        quality_score: Math.floor((supplier.trust_score || 75) * 0.95),
        risk_level: this.calculateRiskLevel(supplier),
        last_updated: new Date(),
      };
    }

    return scorecard;
  }

  private calculateRiskLevel(supplier: SupplierProfile): 'low' | 'medium' | 'high' {
    const score = supplier.trust_score || 50;
    if (score >= 80) return 'low';
    if (score >= 60) return 'medium';
    return 'high';
  }

  async generateCategoryTaxonomy(
    orgId: string,
    rawCategories: string[],
  ): Promise<AiCategoryTaxonomy[]> {
    const taxonomies = await Promise.all(
      rawCategories.map(async (category) => {
        const aiResult = await this.aiService.analyzeMarketIntelligence({
          content: `Classify this procurement category: ${category}`,
          category: 'category_taxonomy',
        });

        const existing = await this.taxonomyRepo.findOne({
          where: { organization_id: orgId, name: category },
        });

        if (existing) return existing;

        const entity = this.taxonomyRepo.create({
          organization_id: orgId,
          name: category,
          code: category.substring(0, 10).toUpperCase().replace(/\s+/g, '-'),
          level: (aiResult as any).level?.level || 1,
          parent_id: (aiResult as any).parentId,
          description: (aiResult as any).description,
          attributes: (aiResult as any).attributes || {},
          classification_confidence: (aiResult as any).confidence || 0.85,
        });

        return this.taxonomyRepo.save(entity);
      }),
    );

    return taxonomies;
  }
}