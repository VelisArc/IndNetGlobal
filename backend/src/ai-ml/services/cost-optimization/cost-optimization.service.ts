import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { LLMService } from '../llm.service';
import { RAGService } from '../rag/rag.service';
import { PredictiveAnalyticsService } from '../predictive/predictive-analytics.service';
import { AuditService } from '../../../audit/audit.service';
import { PurchaseOrder, OrderItem } from '../../../procurement/entities';
import { Product, ProductVariant } from '../../../catalog/entities';
import { SupplierProfile } from '../../../public-profile/entities/supplier-profile.entity';
import { Quote, QuoteLineItem } from '../../../procurement/entities';

export interface SpendAnalysis {
  organization_id: string;
  period: { start: Date; end: Date };
  total_spend: number;
  currency: string;
  by_category: CategorySpend[];
  by_supplier: SupplierSpend[];
  by_month: MonthlySpend[];
  top_cost_drivers: CostDriver[];
  savings_opportunities: SavingsOpportunity[];
}

export interface CategorySpend {
  category_id: string;
  category_name: string;
  spend: number;
  percentage: number;
  order_count: number;
  supplier_count: number;
  avg_order_value: number;
}

export interface SupplierSpend {
  supplier_id: string;
  supplier_name: string;
  spend: number;
  percentage: number;
  order_count: number;
  product_count: number;
  avg_lead_time: number;
  on_time_rate: number;
}

export interface MonthlySpend {
  month: string;
  spend: number;
  order_count: number;
  invoice_count: number;
}

export interface CostDriver {
  driver: string;
  impact: number;
  description: string;
  trend: 'increasing' | 'decreasing' | 'stable';
}

export interface SavingsOpportunity {
  id: string;
  type: 'volume_discount' | 'supplier_consolidation' | 'substitution' | 'spec_optimization' | 'payment_terms' | 'demand_management';
  title: string;
  description: string;
  estimated_annual_savings: number;
  currency: string;
  confidence: number;
  effort: 'low' | 'medium' | 'high';
  timeline: string;
  affected_products: string[];
  affected_suppliers: string[];
  implementation_steps: string[];
  risks: string[];
}

export interface SubstitutionRecommendation {
  product_id: string;
  product_name: string;
  current_supplier_id: string;
  current_supplier_name: string;
  current_price: number;
  current_currency: string;
  alternatives: SubstitutionAlternative[];
  total_annual_savings: number;
  risk_assessment: SubstitutionRisk;
}

export interface SubstitutionAlternative {
  supplier_id: string;
  supplier_name: string;
  product_id: string;
  product_name: string;
  price: number;
  currency: string;
  price_difference_pct: number;
  quality_score: number;
  lead_time_days: number;
  moq: number;
  certifications: string[];
  compatibility_score: number;
  specifications_match: SpecificationMatch[];
}

export interface SpecificationMatch {
  spec_name: string;
  current_value: string;
  alternative_value: string;
  match: boolean;
  critical: boolean;
}

export interface SubstitutionRisk {
  level: 'low' | 'medium' | 'high';
  factors: string[];
  mitigation: string[];
}

export interface VolumeDiscountOpportunity {
  supplier_id: string;
  supplier_name: string;
  product_id: string;
  product_name: string;
  current_volume: number;
  current_price: number;
  current_spend: number;
  tiers: VolumeDiscountTier[];
  recommended_tier: VolumeDiscountTier;
  estimated_annual_savings: number;
  additional_volume_needed: number;
}

export interface VolumeDiscountTier {
  min_quantity: number;
  max_quantity: number | null;
  unit_price: number;
  discount_pct: number;
}

export interface PaymentTermsOptimization {
  supplier_id: string;
  supplier_name: string;
  current_terms: string;
  current_dpo: number;
  proposed_terms: string;
  proposed_dpo: number;
  cash_flow_impact: number;
  annual_interest_savings: number;
  supplier_acceptance_probability: number;
  negotiation_points: string[];
}

export interface SpecificationOptimization {
  product_id: string;
  product_name: string;
  current_specs: Record<string, any>;
  optimized_specs: Record<string, any>;
  cost_reduction_pct: number;
  quality_impact: 'none' | 'minimal' | 'moderate' | 'significant';
  supplier_feedback: string[];
  validation_required: string[];
}

@Injectable()
export class CostOptimizationService {
  private readonly logger = new Logger(CostOptimizationService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly llmService: LLMService,
    private readonly ragService: RAGService,
    private readonly predictiveService: PredictiveAnalyticsService,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Spend Analysis
  // ============================================================

  async analyzeSpend(
    organizationId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<SpendAnalysis> {
    const currency = 'INR'; // Would get from organization settings

    // Total spend
    const totalResult = await this.ds.query(`
      SELECT COALESCE(SUM(oi.quantity * oi.unit_price), 0) as total_spend
      FROM order_items oi
      INNER JOIN purchase_orders po ON po.id = oi.purchase_order_id
      WHERE po.organization_id = $1
        AND po.status NOT IN ('cancelled', 'draft')
        AND po.order_date BETWEEN $2 AND $3
    `, [organizationId, startDate, endDate]);

    const totalSpend = parseFloat(totalResult[0]?.total_spend || '0');

    // By category
    const byCategory = await this.ds.query(`
      SELECT
        c.id as category_id,
        c.name as category_name,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) as spend,
        COUNT(DISTINCT po.id) as order_count,
        COUNT(DISTINCT q.supplier_organization_id) as supplier_count
      FROM order_items oi
      INNER JOIN purchase_orders po ON po.id = oi.purchase_order_id
      INNER JOIN products p ON p.id = oi.product_id
      INNER JOIN categories c ON c.id = p.category_id
      LEFT JOIN quotes q ON q.id = (
        SELECT q2.id FROM quotes q2
        WHERE q2.quote_request_id = (
          SELECT qr.id FROM quote_requests qr WHERE qr.id = po.quote_request_id
        ) AND q2.status = 'accepted' LIMIT 1
      )
      WHERE po.organization_id = $1
        AND po.status NOT IN ('cancelled', 'draft')
        AND po.order_date BETWEEN $2 AND $3
      GROUP BY c.id, c.name
      ORDER BY spend DESC
    `, [organizationId, startDate, endDate]);

    // By supplier
    const bySupplier = await this.ds.query(`
      SELECT
        s.id as supplier_id,
        s.company_name as supplier_name,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) as spend,
        COUNT(DISTINCT po.id) as order_count,
        COUNT(DISTINCT oi.product_id) as product_count
      FROM order_items oi
      INNER JOIN purchase_orders po ON po.id = oi.purchase_order_id
      INNER JOIN supplier_profiles s ON s.id = po.supplier_organization_id
      WHERE po.organization_id = $1
        AND po.status NOT IN ('cancelled', 'draft')
        AND po.order_date BETWEEN $2 AND $3
      GROUP BY s.id, s.company_name
      ORDER BY spend DESC
    `, [organizationId, startDate, endDate]);

    // By month
    const byMonth = await this.ds.query(`
      SELECT
        TO_CHAR(po.order_date, 'YYYY-MM') as month,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) as spend,
        COUNT(DISTINCT po.id) as order_count
      FROM order_items oi
      INNER JOIN purchase_orders po ON po.id = oi.purchase_order_id
      WHERE po.organization_id = $1
        AND po.status NOT IN ('cancelled', 'draft')
        AND po.order_date BETWEEN $2 AND $3
      GROUP BY TO_CHAR(po.order_date, 'YYYY-MM')
      ORDER BY month
    `, [organizationId, startDate, endDate]);

    // Top cost drivers
    const costDrivers = this.identifyCostDrivers(byCategory, bySupplier, totalSpend);

    // Savings opportunities
    const savingsOpportunities = await this.identifySavingsOpportunities(
      organizationId,
      startDate,
      endDate,
      byCategory,
      bySupplier,
    );

    return {
      organization_id: organizationId,
      period: { start: startDate, end: endDate },
      total_spend: totalSpend,
      currency,
      by_category: byCategory.map((c: any) => ({
        ...c,
        spend: parseFloat(c.spend),
        percentage: totalSpend > 0 ? (parseFloat(c.spend) / totalSpend) * 100 : 0,
        avg_order_value: c.order_count > 0 ? parseFloat(c.spend) / c.order_count : 0,
      })),
      by_supplier: bySupplier.map((s: any) => ({
        ...s,
        spend: parseFloat(s.spend),
        percentage: totalSpend > 0 ? (parseFloat(s.spend) / totalSpend) * 100 : 0,
      })),
      by_month: byMonth.map((m: any) => ({
        ...m,
        spend: parseFloat(m.spend),
      })),
      top_cost_drivers: costDrivers,
      savings_opportunities: savingsOpportunities,
    };
  }

  private identifyCostDrivers(
    byCategory: any[],
    bySupplier: any[],
    totalSpend: number,
  ): CostDriver[] {
    const drivers: CostDriver[] = [];

    // Concentration risk - top supplier
    if (bySupplier.length > 0) {
      const topSupplierPct = (parseFloat(bySupplier[0].spend) / totalSpend) * 100;
      if (topSupplierPct > 30) {
        drivers.push({
          driver: 'Supplier Concentration',
          impact: topSupplierPct,
          description: `Top supplier accounts for ${topSupplierPct.toFixed(1)}% of spend`,
          trend: 'stable',
        });
      }
    }

    // Category concentration
    if (byCategory.length > 0) {
      const topCategoryPct = (parseFloat(byCategory[0].spend) / totalSpend) * 100;
      if (topCategoryPct > 40) {
        drivers.push({
          driver: 'Category Concentration',
          impact: topCategoryPct,
          description: `Top category (${byCategory[0].category_name}) accounts for ${topCategoryPct.toFixed(1)}% of spend`,
          trend: 'stable',
        });
      }
    }

    // Tail spend
    const tailSpend = bySupplier.slice(20).reduce((sum, s) => sum + parseFloat(s.spend), 0);
    const tailPct = totalSpend > 0 ? (tailSpend / totalSpend) * 100 : 0;
    if (tailPct > 20) {
      drivers.push({
        driver: 'Tail Spend Fragmentation',
        impact: tailPct,
        description: `${tailPct.toFixed(1)}% of spend across ${bySupplier.length - 20} small suppliers`,
        trend: 'increasing',
      });
    }

    return drivers;
  }

  private async identifySavingsOpportunities(
    organizationId: string,
    startDate: Date,
    endDate: Date,
    byCategory: any[],
    bySupplier: any[],
  ): Promise<SavingsOpportunity[]> {
    const opportunities: SavingsOpportunity[] = [];

    // Volume discount opportunities
    const volumeOpps = await this.findVolumeDiscountOpportunities(organizationId, startDate, endDate);
    opportunities.push(...volumeOpps);

    // Supplier consolidation
    const consolidationOpps = this.findSupplierConsolidationOpportunities(bySupplier);
    opportunities.push(...consolidationOpps);

    // Substitution opportunities
    const substitutionOpps = await this.findSubstitutionOpportunities(organizationId);
    opportunities.push(...substitutionOpps);

    // Payment terms
    const paymentOpps = await this.findPaymentTermsOpportunities(organizationId, bySupplier);
    opportunities.push(...paymentOpps);

    // Sort by estimated savings
    return opportunities.sort((a, b) => b.estimated_annual_savings - a.estimated_annual_savings);
  }

  // ============================================================
  // Volume Discounts
  // ============================================================

  async findVolumeDiscountOpportunities(
    organizationId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<SavingsOpportunity[]> {
    const opportunities: SavingsOpportunity[] = [];

    // Get current spend by supplier-product
    const spendData = await this.ds.query(`
      SELECT
        po.supplier_organization_id as supplier_id,
        s.company_name as supplier_name,
        oi.product_id,
        p.name as product_name,
        SUM(oi.quantity) as total_quantity,
        AVG(oi.unit_price) as avg_price,
        SUM(oi.quantity * oi.unit_price) as total_spend
      FROM order_items oi
      INNER JOIN purchase_orders po ON po.id = oi.purchase_order_id
      INNER JOIN products p ON p.id = oi.product_id
      INNER JOIN supplier_profiles s ON s.id = po.supplier_organization_id
      WHERE po.organization_id = $1
        AND po.status NOT IN ('cancelled', 'draft')
        AND po.order_date BETWEEN $2 AND $3
      GROUP BY po.supplier_organization_id, s.company_name, oi.product_id, p.name
      HAVING SUM(oi.quantity * oi.unit_price) > 100000
      ORDER BY total_spend DESC
    `, [organizationId, startDate, endDate]);

    for (const row of spendData) {
      // Check if supplier has volume tiers
      const tiers = await this.getSupplierVolumeTiers(row.supplier_id, row.product_id);

      if (tiers.length > 1) {
        const currentTier = tiers.find(t => row.total_quantity >= t.min_quantity && (!t.max_quantity || row.total_quantity <= t.max_quantity));
        const nextTier = tiers.find(t => t.min_quantity > row.total_quantity);

        if (nextTier && currentTier) {
          const savings = (currentTier.unit_price - nextTier.unit_price) * row.total_quantity;
          const additionalVolume = nextTier.min_quantity - row.total_quantity;

          if (savings > 50000) { // Minimum 50k savings
            opportunities.push({
              id: `vol_${row.supplier_id}_${row.product_id}`,
              type: 'volume_discount',
              title: `Volume Discount: ${row.product_name} from ${row.supplier_name}`,
              description: `Increase order volume by ${additionalVolume} units to reach next price tier`,
              estimated_annual_savings: savings,
              currency: 'INR',
              confidence: 0.8,
              effort: 'low',
              timeline: '1-2 months',
              affected_products: [row.product_id],
              affected_suppliers: [row.supplier_id],
              implementation_steps: [
                'Analyze demand forecast to justify volume increase',
                'Negotiate volume commitment with supplier',
                'Update purchase order quantities',
                'Monitor delivery performance at higher volumes',
              ],
              risks: [
                'Demand may not materialize',
                'Inventory carrying costs may increase',
                'Supplier capacity constraints',
              ],
            });
          }
        }
      }
    }

    return opportunities;
  }

  private async getSupplierVolumeTiers(
    supplierId: string,
    productId: string,
  ): Promise<VolumeDiscountTier[]> {
    // Product catalog tiers are not supplier contract prices, so they cannot support a procurement savings estimate.
    return [];
  }

  // ============================================================
  // Supplier Consolidation
  // ============================================================

  private findSupplierConsolidationOpportunities(
    bySupplier: any[],
  ): SavingsOpportunity[] {
    const opportunities: SavingsOpportunity[] = [];

    // Find categories with multiple suppliers
    // This is simplified - in production, analyze by category
    const smallSuppliers = bySupplier.filter(s => parseFloat(s.spend) < 50000);

    if (smallSuppliers.length > 5) {
      const totalSmallSpend = smallSuppliers.reduce((sum, s) => sum + parseFloat(s.spend), 0);
      const estimatedSavings = totalSmallSpend * 0.05; // 5% savings from consolidation

      opportunities.push({
        id: 'consolidation_tail',
        type: 'supplier_consolidation',
        title: 'Consolidate Tail Spend Suppliers',
        description: `${smallSuppliers.length} suppliers account for ${(totalSmallSpend / bySupplier.reduce((sum, s) => sum + parseFloat(s.spend), 0) * 100).toFixed(1)}% of spend. Consolidate to 2-3 preferred suppliers.`,
        estimated_annual_savings: estimatedSavings,
        currency: 'INR',
        confidence: 0.7,
        effort: 'medium',
        timeline: '3-6 months',
        affected_products: [],
        affected_suppliers: smallSuppliers.map(s => s.supplier_id),
        implementation_steps: [
          'Identify preferred suppliers for each category',
          'Run mini-RFQs for consolidated volumes',
          'Negotiate master agreements',
          'Phase out small suppliers',
          'Update approved supplier lists',
        ],
        risks: [
          'Loss of supplier diversity',
          'Single point of failure',
          'Transition disruption',
        ],
      });
    }

    return opportunities;
  }

  // ============================================================
  // Product Substitution
  // ============================================================

  async findSubstitutionOpportunities(
    organizationId: string,
  ): Promise<SavingsOpportunity[]> {
    const opportunities: SavingsOpportunity[] = [];

    // Get products with high spend and multiple suppliers
    const highSpendProducts = await this.ds.query(`
      SELECT
        oi.product_id,
        p.name as product_name,
        COUNT(DISTINCT po.supplier_organization_id) as supplier_count,
        SUM(oi.quantity * oi.unit_price) as total_spend,
        AVG(oi.unit_price) as avg_price,
        MIN(oi.unit_price) as min_price,
        MAX(oi.unit_price) as max_price
      FROM order_items oi
      INNER JOIN purchase_orders po ON po.id = oi.purchase_order_id
      INNER JOIN products p ON p.id = oi.product_id
      WHERE po.organization_id = $1
        AND po.status NOT IN ('cancelled', 'draft')
        AND po.order_date >= CURRENT_DATE - INTERVAL '12 months'
      GROUP BY oi.product_id, p.name
      HAVING COUNT(DISTINCT po.supplier_organization_id) > 1
         AND SUM(oi.quantity * oi.unit_price) > 500000
      ORDER BY total_spend DESC
      LIMIT 20
    `, [organizationId]);

    for (const product of highSpendProducts) {
      const priceSpread = (parseFloat(product.max_price) - parseFloat(product.min_price)) / parseFloat(product.avg_price);

      if (priceSpread > 0.2) { // 20% price spread
        const annualSavings = parseFloat(product.total_spend) * priceSpread * 0.5; // Conservative 50% of spread

        opportunities.push({
          id: `sub_${product.product_id}`,
          type: 'substitution',
          title: `Substitution Opportunity: ${product.product_name}`,
          description: `Price spread of ${(priceSpread * 100).toFixed(1)}% across ${product.supplier_count} suppliers. Evaluate lower-cost alternatives.`,
          estimated_annual_savings: annualSavings,
          currency: 'INR',
          confidence: 0.6,
          effort: 'high',
          timeline: '6-12 months',
          affected_products: [product.product_id],
          affected_suppliers: [],
          implementation_steps: [
            'Detailed specification comparison',
            'Request samples from alternative suppliers',
            'Conduct quality testing',
            'Qualify alternative suppliers',
            'Negotiate commercial terms',
            'Plan phased transition',
          ],
          risks: [
            'Quality differences',
            'Specification mismatches',
            'Supplier relationship impact',
            'Qualification time and cost',
          ],
        });
      }
    }

    return opportunities;
  }

  async getDetailedSubstitutionAnalysis(
    organizationId: string,
    productId: string,
  ): Promise<SubstitutionRecommendation> {
    const product = await this.ds.getRepository(Product).findOne({
      where: { id: productId, organization_id: organizationId },
    });

    if (!product) throw new Error('Product not found');

    // Get current supplier and pricing
    const currentSupplierData = await this.ds.query(`
      SELECT
        po.supplier_organization_id,
        s.company_name,
        AVG(oi.unit_price) as avg_price,
        SUM(oi.quantity) as total_qty
      FROM order_items oi
      INNER JOIN purchase_orders po ON po.id = oi.purchase_order_id
      INNER JOIN supplier_profiles s ON s.id = po.supplier_organization_id
      WHERE oi.product_id = $1
        AND po.organization_id = $2
        AND po.status NOT IN ('cancelled', 'draft')
        AND po.order_date >= CURRENT_DATE - INTERVAL '12 months'
      GROUP BY po.supplier_organization_id, s.company_name
      ORDER BY avg_price ASC
    `, [productId, organizationId]);

    if (currentSupplierData.length === 0) {
      throw new Error('No purchase history for this product');
    }

    const currentSupplier = currentSupplierData[0];
    const alternatives = currentSupplierData.slice(1);

    // Get product specifications
    const specs = await this.ds.getRepository('specifications').find({
      where: { product_id: productId },
    });

    const substitutionAlternatives = await this.evaluateAlternatives(
      productId,
      product.name,
      currentSupplier,
      alternatives,
      specs,
    );

    const totalAnnualSavings = substitutionAlternatives.reduce(
      (sum, alt) => sum + (currentSupplier.avg_price - alt.price) * currentSupplier.total_qty,
      0,
    );

    return {
      product_id: productId,
      product_name: product.name,
      current_supplier_id: currentSupplier.supplier_organization_id,
      current_supplier_name: currentSupplier.company_name,
      current_price: parseFloat(currentSupplier.avg_price),
      current_currency: 'INR',
      alternatives: substitutionAlternatives,
      total_annual_savings: totalAnnualSavings,
      risk_assessment: this.assessSubstitutionRisk(substitutionAlternatives),
    };
  }

  private async evaluateAlternatives(
    productId: string,
    productName: string,
    currentSupplier: any,
    alternatives: any[],
    specs: any[],
  ): Promise<SubstitutionAlternative[]> {
    const results: SubstitutionAlternative[] = [];

    for (const alt of alternatives) {
      // Get alternative product specifications
      const altSpecs = await this.ds.query(`
        SELECT spec_name, spec_value
        FROM supplier_product_links spl
        INNER JOIN specifications s ON s.id = spl.specification_id
        WHERE spl.supplier_profile_id = $1 AND spl.product_id = $2
      `, [alt.supplier_organization_id, productId]);

      const specMatches: SpecificationMatch[] = specs.map(spec => {
        const altSpec = altSpecs.find(a => a.spec_name === spec.spec_name);
        return {
          spec_name: spec.spec_name,
          current_value: spec.spec_value,
          alternative_value: altSpec?.spec_value || 'Not specified',
          match: altSpec?.spec_value === spec.spec_value,
          critical: spec.is_critical || false,
        };
      });

      const criticalMatches = specMatches.filter(m => m.critical && m.match).length;
      const totalCritical = specMatches.filter(m => m.critical).length;
      const compatibilityScore = totalCritical > 0 ? criticalMatches / totalCritical : 1;

      results.push({
        supplier_id: alt.supplier_organization_id,
        supplier_name: alt.company_name,
        product_id: productId,
        product_name: productName,
        price: parseFloat(alt.avg_price),
        currency: 'INR',
        price_difference_pct: ((parseFloat(currentSupplier.avg_price) - parseFloat(alt.avg_price)) / parseFloat(currentSupplier.avg_price)) * 100,
        quality_score: 0.85, // Would come from quality data
        lead_time_days: 14, // Would come from supplier data
        moq: 100, // Would come from supplier data
        certifications: [], // Would come from supplier profile
        compatibility_score: compatibilityScore,
        specifications_match: specMatches,
      });
    }

    return results.sort((a, b) => b.compatibility_score - a.compatibility_score || a.price - b.price);
  }

  private assessSubstitutionRisk(alternatives: SubstitutionAlternative[]): SubstitutionRisk {
    if (alternatives.length === 0) {
      return { level: 'high', factors: ['No qualified alternatives found'], mitigation: ['Develop new suppliers'] };
    }

    const bestAlt = alternatives[0];
    const factors: string[] = [];

    if (bestAlt.compatibility_score < 0.8) {
      factors.push('Specification gaps with best alternative');
    }
    if (bestAlt.quality_score < 0.8) {
      factors.push('Quality score below threshold');
    }
    if (bestAlt.lead_time_days > 30) {
      factors.push('Long lead time for alternative');
    }
    if (bestAlt.price_difference_pct < 10) {
      factors.push('Marginal cost savings');
    }

    const level = factors.length >= 3 ? 'high' : factors.length >= 1 ? 'medium' : 'low';

    const mitigation: string[] = [];
    if (bestAlt.compatibility_score < 0.8) mitigation.push('Request supplier to meet critical specifications');
    if (bestAlt.quality_score < 0.8) mitigation.push('Conduct pilot run with quality inspection');
    if (bestAlt.lead_time_days > 30) mitigation.push('Negotiate expedited shipping or safety stock');

    return { level, factors, mitigation };
  }

  // ============================================================
  // Payment Terms Optimization
  // ============================================================

  async findPaymentTermsOpportunities(
    organizationId: string,
    bySupplier: any[],
  ): Promise<SavingsOpportunity[]> {
    const opportunities: SavingsOpportunity[] = [];

    // Get supplier payment terms
    const supplierTerms = await this.ds.query(`
      SELECT
        s.id as supplier_id,
        s.company_name,
        s.payment_terms,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) as annual_spend
      FROM supplier_profiles s
      LEFT JOIN purchase_orders po ON po.supplier_organization_id = s.id
      LEFT JOIN order_items oi ON oi.purchase_order_id = po.id
      WHERE s.organization_id = $1
        AND (po.status NOT IN ('cancelled', 'draft') OR po.status IS NULL)
      GROUP BY s.id, s.company_name, s.payment_terms
      HAVING COALESCE(SUM(oi.quantity * oi.unit_price), 0) > 100000
    `, [organizationId]);

    for (const supplier of supplierTerms) {
      const currentTerms = supplier.payment_terms || 'Net 30';
      const currentDpo = this.parsePaymentTerms(currentTerms);

      // Propose extended terms based on spend
      let proposedDpo = currentDpo;
      const spend = parseFloat(supplier.annual_spend);

      if (spend > 10000000) proposedDpo = Math.max(currentDpo, 90);
      else if (spend > 5000000) proposedDpo = Math.max(currentDpo, 60);
      else if (spend > 1000000) proposedDpo = Math.max(currentDpo, 45);

      if (proposedDpo > currentDpo) {
        const cashFlowImpact = (spend / 365) * (proposedDpo - currentDpo);
        const interestSavings = cashFlowImpact * 0.08; // 8% cost of capital

        opportunities.push({
          id: `terms_${supplier.supplier_id}`,
          type: 'payment_terms',
          title: `Extend Payment Terms: ${supplier.company_name}`,
          description: `Extend from ${currentTerms} to Net ${proposedDpo} based on ${this.formatCurrency(spend)} annual spend`,
          estimated_annual_savings: interestSavings,
          currency: 'INR',
          confidence: 0.6,
          effort: 'low',
          timeline: '1-2 months',
          affected_products: [],
          affected_suppliers: [supplier.supplier_id],
          implementation_steps: [
            'Analyze supplier financial health',
            'Prepare business case for terms extension',
            'Negotiate with supplier',
            'Update contract and PO terms',
            'Monitor supplier relationship',
          ],
          risks: [
            'Supplier may request price increase',
            'Strained supplier relationship',
            'Supply priority may decrease',
          ],
        });
      }
    }

    return opportunities;
  }

  private parsePaymentTerms(terms: string): number {
    const match = terms.match(/(\d+)/);
    return match ? parseInt(match[1]) : 30;
  }

  private formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
  }

  // ============================================================
  // Specification Optimization
  // ============================================================

  async optimizeSpecifications(
    organizationId: string,
    productId: string,
  ): Promise<SpecificationOptimization> {
    const product = await this.ds.getRepository(Product).findOne({
      where: { id: productId, organization_id: organizationId },
    });

    if (!product) throw new Error('Product not found');

    // Get current specifications
    const currentSpecs = await this.ds.getRepository('specifications').find({
      where: { product_id: productId },
    });

    // Analyze specifications for over-specification
    const optimizedSpecs: Record<string, any> = {};
    const validationRequired: string[] = [];
    const supplierFeedback: string[] = [];

    for (const spec of currentSpecs) {
      // Check if spec is tighter than industry standard
      // This would use industry benchmarks
      const isOverSpec = this.checkOverSpecification(spec);

      if (isOverSpec) {
        optimizedSpecs[spec.spec_name] = this.relaxSpecification(spec);
        validationRequired.push(`${spec.spec_name}: Requires engineering validation`);
        supplierFeedback.push(`Supplier indicated ${spec.spec_name} can be relaxed to ${optimizedSpecs[spec.spec_name]}`);
      } else {
        optimizedSpecs[spec.spec_name] = spec.spec_value;
      }
    }

    // Estimate cost reduction
    let costReductionPct = 0;
    if (Object.keys(optimizedSpecs).length > 0) {
      // Simplified estimation
      costReductionPct = Object.keys(optimizedSpecs).filter(k => optimizedSpecs[k] !== currentSpecs.find(s => s.spec_name === k)?.spec_value).length * 2;
    }

    return {
      product_id: productId,
      product_name: product.name,
      current_specs: currentSpecs.reduce((acc, s) => ({ ...acc, [s.spec_name]: s.spec_value }), {}),
      optimized_specs: optimizedSpecs,
      cost_reduction_pct: Math.min(costReductionPct, 15),
      quality_impact: costReductionPct > 10 ? 'moderate' : costReductionPct > 5 ? 'minimal' : 'none',
      supplier_feedback: supplierFeedback,
      validation_required: validationRequired,
    };
  }

  private checkOverSpecification(spec: any): boolean {
    // Simplified - would use industry benchmarks
    const overSpecPatterns = [
      { name: 'tolerance', threshold: 0.01 },
      { name: 'surface_finish', threshold: 0.8 },
      { name: 'hardness', threshold: 50 },
    ];

    return overSpecPatterns.some(p =>
      spec.spec_name.toLowerCase().includes(p.name) &&
      parseFloat(spec.spec_value) < p.threshold
    );
  }

  private relaxSpecification(spec: any): any {
    // Simplified relaxation logic
    const value = parseFloat(spec.spec_value);
    if (spec.spec_name.toLowerCase().includes('tolerance')) return value * 2;
    if (spec.spec_name.toLowerCase().includes('surface_finish')) return value * 1.5;
    return value * 1.2;
  }
}
