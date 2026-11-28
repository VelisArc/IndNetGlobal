import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Quote } from '../../procurement/entities/quote.entity';
import { QuoteLineItem } from '../../procurement/entities/quote-line-item.entity';
import { QuoteRequest } from '../../procurement/entities/quote-request.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { LlmIntegrationService } from './llm-integration.service';

export interface QuoteAnalysisResult {
  quote_id: string;
  supplier_name: string;
  total_amount: number;
  currency: string;
  line_items: AnalyzedLineItem[];
  pricing_analysis: PricingAnalysis;
  terms_analysis: TermsAnalysis;
  risk_assessment: RiskAssessment;
  comparison?: ComparisonResult;
  recommendations: string[];
}

export interface AnalyzedLineItem {
  id: string;
  component_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  lead_time_days: number;
  moq: number;
  specifications: Record<string, any>;
  quality_requirements: string;
  packaging_requirements: string;
  warranty_period: number;
  price_competitiveness: 'competitive' | 'average' | 'expensive';
  benchmark_price?: number;
}

export interface PricingAnalysis {
  subtotal: number;
  shipping_cost: number;
  tax_amount: number;
  discounts: number;
  total: number;
  currency: string;
  unit_price_vs_market: 'below' | 'at' | 'above';
  volume_discount_potential: boolean;
  payment_terms_impact: number;
}

export interface TermsAnalysis {
  payment_terms: string;
  delivery_terms: string;
  incoterms: string;
  warranty_terms: string;
  validity_days: number;
  flexibility_score: number; // 0-100
  risk_factors: string[];
}

export interface RiskAssessment {
  overall_risk: 'low' | 'medium' | 'high';
  price_risk: 'low' | 'medium' | 'high';
  delivery_risk: 'low' | 'medium' | 'high';
  quality_risk: 'low' | 'medium' | 'high';
  supplier_risk: 'low' | 'medium' | 'high';
  compliance_risk: 'low' | 'medium' | 'high';
  risk_factors: RiskFactor[];
  mitigation_strategies: string[];
}

export interface RiskFactor {
  category: string;
  factor: string;
  severity: 'low' | 'medium' | 'high';
  description: string;
}

export interface ComparisonResult {
  compared_quotes: string[];
  best_value_quote: string;
  price_difference_pct: number;
  delivery_difference_days: number;
  recommendation: string;
}

@Injectable()
export class QuoteParsingService {
  private readonly logger = new Logger(QuoteParsingService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(QuoteLineItem)
    private readonly lineItemRepo: Repository<QuoteLineItem>,
    @InjectRepository(QuoteRequest)
    private readonly rfqRepo: Repository<QuoteRequest>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    private readonly llmService: LlmIntegrationService,
  ) {}

  async analyzeQuote(
    quoteId: string,
    comparisonQuoteIds?: string[],
  ): Promise<QuoteAnalysisResult> {
    const quote = await this.quoteRepo.findOne({
      where: { id: quoteId },
      relations: ['line_items', 'supplier_profile', 'quote_request'],
    });

    if (!quote) {
      throw new Error(`Quote ${quoteId} not found`);
    }

    const lineItems = await this.analyzeLineItems(quote.line_items || []);
    const pricingAnalysis = this.analyzePricing(quote, lineItems);
    const termsAnalysis = this.analyzeTerms(quote);
    const riskAssessment = await this.assessRisk(quote, lineItems);
    const recommendations = this.generateRecommendations(quote, lineItems, pricingAnalysis, riskAssessment);

    let comparison: ComparisonResult | undefined;
    if (comparisonQuoteIds && comparisonQuoteIds.length > 0) {
      comparison = await this.compareQuotes(quoteId, comparisonQuoteIds);
    }

    return {
      quote_id: quoteId,
      supplier_name: quote.supplier_profile?.company_name || 'Unknown Supplier',
      total_amount: Number(quote.total_amount || 0),
      currency: quote.currency || 'INR',
      line_items: lineItems,
      pricing_analysis: pricingAnalysis,
      terms_analysis: termsAnalysis,
      risk_assessment: riskAssessment,
      comparison,
      recommendations,
    };
  }

  private async analyzeLineItems(items: QuoteLineItem[]): Promise<AnalyzedLineItem[]> {
    const analyzed: AnalyzedLineItem[] = [];

    for (const item of items) {
      // Get benchmark price from historical data
      const benchmarkPrice = await this.getBenchmarkPrice(item.component_name, item.quantity);

      const unitPrice = Number(item.unit_price || 0);
      const benchmark = benchmarkPrice || unitPrice;
      let competitiveness: 'competitive' | 'average' | 'expensive' = 'average';
      if (unitPrice < benchmark * 0.95) competitiveness = 'competitive';
      else if (unitPrice > benchmark * 1.05) competitiveness = 'expensive';

      analyzed.push({
        id: item.id,
        component_name: item.component_name,
        quantity: Number(item.quantity || 0),
        unit_price: unitPrice,
        total_price: Number(item.quantity || 0) * unitPrice,
        lead_time_days: Number(item.lead_time_days || 0),
        moq: Number(item.moq || 0),
        specifications: item.specifications || {},
        quality_requirements: item.quality_requirements || '',
        packaging_requirements: item.packaging_requirements || '',
        warranty_period: Number(item.warranty_period || 0),
        price_competitiveness: competitiveness,
        benchmark_price: benchmarkPrice,
      });
    }

    return analyzed;
  }

  private analyzePricing(quote: Quote, lineItems: AnalyzedLineItem[]): QuoteAnalysisResult['pricing_analysis'] {
    const subtotal = lineItems.reduce((sum, item) => sum + item.total_price, 0);
    const shipping = Number(quote.shipping_cost || 0);
    const tax = Number(quote.tax_amount || 0);
    const discounts = Number(quote.discounts || 0);
    const total = Number(quote.total_amount || subtotal + shipping + tax - discounts);

    // Determine if unit prices are below/at/above market
    const competitiveCount = lineItems.filter((i) => i.price_competitiveness === 'competitive').length;
    const expensiveCount = lineItems.filter((i) => i.price_competitiveness === 'expensive').length;
    let unitPriceVsMarket: 'below' | 'at' | 'above' = 'at';
    if (competitiveCount > expensiveCount) unitPriceVsMarket = 'below';
    else if (expensiveCount > competitiveCount) unitPriceVsMarket = 'above';

    // Check for volume discount potential
    const totalQty = lineItems.reduce((sum, item) => sum + item.quantity, 0);
    const volumeDiscountPotential = totalQty > 100 || lineItems.some((i) => i.quantity > i.moq * 2);

    // Calculate payment terms impact (simplified)
    const paymentTermsImpact = this.calculatePaymentTermsImpact(quote.payment_terms, total);

    return {
      subtotal,
      shipping_cost: shipping,
      tax_amount: tax,
      discounts,
      total,
      currency: quote.currency || 'INR',
      unit_price_vs_market: unitPriceVsMarket,
      volume_discount_potential: volumeDiscountPotential,
      payment_terms_impact: paymentTermsImpact,
    };
  }

  private analyzeTerms(quote: Quote): QuoteAnalysisResult['terms_analysis'] {
    const paymentTerms = quote.payment_terms || 'Not specified';
    const deliveryTerms = quote.delivery_terms || 'Not specified';
    const incoterms = quote.incoterms || 'Not specified';
    const warranty = quote.warranty_terms || 'Not specified';
    const validityDays = quote.valid_until
      ? Math.ceil((new Date(quote.valid_until).getTime() - Date.now()) / 86400000)
      : 0;

    const riskFactors: string[] = [];
    let flexibilityScore = 100;

    // Analyze payment terms
    if (paymentTerms.includes('advance') || paymentTerms.includes('100%')) {
      riskFactors.push('Full advance payment required');
      flexibilityScore -= 20;
    } else if (paymentTerms.includes('50%')) {
      riskFactors.push('50% advance payment required');
      flexibilityScore -= 10;
    }

    // Analyze delivery terms
    if (deliveryTerms.toLowerCase().includes('ex works') || deliveryTerms.toLowerCase().includes('exw')) {
      riskFactors.push('Buyer bears all shipping risk (EXW)');
      flexibilityScore -= 10;
    }

    // Analyze validity
    if (validityDays < 7) {
      riskFactors.push('Short quote validity period');
      flexibilityScore -= 15;
    } else if (validityDays > 60) {
      flexibilityScore += 10; // Bonus for long validity
    }

    // Analyze warranty
    if (!warranty || warranty.toLowerCase().includes('no warranty')) {
      riskFactors.push('No warranty specified');
      flexibilityScore -= 15;
    }

    return {
      payment_terms: paymentTerms,
      delivery_terms: deliveryTerms,
      incoterms,
      warranty_terms: warranty,
      validity_days: Math.max(0, validityDays),
      flexibility_score: Math.max(0, Math.min(100, flexibilityScore)),
      risk_factors: riskFactors,
    };
  }

  private async assessRisk(
    quote: Quote,
    lineItems: AnalyzedLineItem[],
  ): Promise<QuoteAnalysisResult['risk_assessment']> {
    const riskFactors: QuoteAnalysisResult['risk_assessment']['risk_factors'] = [];
    const mitigationStrategies: string[] = [];

    // Price risk
    const expensiveItems = lineItems.filter((i) => i.price_competitiveness === 'expensive');
    let priceRisk: 'low' | 'medium' | 'high' = 'low';
    if (expensiveItems.length > lineItems.length * 0.5) {
      priceRisk = 'high';
      riskFactors.push({
        category: 'price',
        factor: 'Majority of items priced above market',
        severity: 'high',
        description: `${expensiveItems.length} of ${lineItems.length} items are priced above market benchmark`,
      });
      mitigationStrategies.push('Negotiate volume discounts or request price breakdown');
    } else if (expensiveItems.length > 0) {
      priceRisk = 'medium';
      riskFactors.push({
        category: 'price',
        factor: 'Some items priced above market',
        severity: 'medium',
        description: `${expensiveItems.length} items are priced above market benchmark`,
      });
      mitigationStrategies.push('Request competitive pricing on specific line items');
    }

    // Delivery risk
    const avgLeadTime = lineItems.reduce((sum, i) => sum + i.lead_time_days, 0) / (lineItems.length || 1);
    let deliveryRisk: 'low' | 'medium' | 'high' = 'low';
    if (avgLeadTime > 60) {
      deliveryRisk = 'high';
      riskFactors.push({
        category: 'delivery',
        factor: 'Long lead times',
        severity: 'high',
        description: `Average lead time of ${avgLeadTime.toFixed(0)} days`,
      });
      mitigationStrategies.push('Expedite critical items or identify alternative suppliers');
    } else if (avgLeadTime > 30) {
      deliveryRisk = 'medium';
      riskFactors.push({
        category: 'delivery',
        factor: 'Moderate lead times',
        severity: 'medium',
        description: `Average lead time of ${avgLeadTime.toFixed(0)} days`,
      });
    }

    // Supplier risk
    const supplier = quote.supplier_profile;
    let supplierRisk: 'low' | 'medium' | 'high' = 'low';
    if (supplier) {
      const reliability = Number(supplier.reliability_score || 0);
      if (reliability < 60) {
        supplierRisk = 'high';
        riskFactors.push({
          category: 'supplier',
          factor: 'Low supplier reliability score',
          severity: 'high',
          description: `Supplier reliability score: ${reliability}/100`,
        });
        mitigationStrategies.push('Request performance guarantees or identify backup suppliers');
      } else if (reliability < 80) {
        supplierRisk = 'medium';
        riskFactors.push({
          category: 'supplier',
          factor: 'Moderate supplier reliability',
          severity: 'medium',
          description: `Supplier reliability score: ${reliability}/100`,
        });
      }
    }

    // Quality risk
    let qualityRisk: 'low' | 'medium' | 'high' = 'low';
    const itemsWithoutSpecs = lineItems.filter((i) => !i.specifications || Object.keys(i.specifications).length === 0);
    if (itemsWithoutSpecs.length > 0) {
      qualityRisk = 'medium';
      riskFactors.push({
        category: 'quality',
        factor: 'Missing quality specifications',
        severity: 'medium',
        description: `${itemsWithoutSpecs.length} items lack detailed quality requirements`,
      });
      mitigationStrategies.push('Define clear quality specifications and acceptance criteria');
    }

    // Compliance risk
    let complianceRisk: 'low' | 'medium' | 'high' = 'low';
    if (supplier && !supplier.certifications?.length) {
      complianceRisk = 'medium';
      riskFactors.push({
        category: 'compliance',
        factor: 'No supplier certifications verified',
        severity: 'medium',
        description: 'Supplier has no verified certifications on record',
      });
      mitigationStrategies.push('Request relevant certifications (ISO, industry-specific)');
    }

    // Overall risk
    const risks = [priceRisk, deliveryRisk, supplierRisk, qualityRisk, complianceRisk];
    const highCount = risks.filter((r) => r === 'high').length;
    const mediumCount = risks.filter((r) => r === 'medium').length;
    let overallRisk: 'low' | 'medium' | 'high' = 'low';
    if (highCount > 0) overallRisk = 'high';
    else if (mediumCount > 1) overallRisk = 'medium';

    return {
      overall_risk: overallRisk,
      price_risk: priceRisk,
      delivery_risk: deliveryRisk,
      quality_risk: qualityRisk,
      supplier_risk: supplierRisk,
      compliance_risk: complianceRisk,
      risk_factors: riskFactors,
      mitigation_strategies: mitigationStrategies,
    };
  }

  private generateRecommendations(
    quote: Quote,
    lineItems: AnalyzedLineItem[],
    pricing: QuoteAnalysisResult['pricing_analysis'],
    risk: QuoteAnalysisResult['risk_assessment'],
  ): string[] {
    const recommendations: string[] = [];

    if (risk.overall_risk === 'high') {
      recommendations.push('⚠️ High overall risk - consider alternative suppliers or renegotiate terms');
    }

    if (pricing.volume_discount_potential) {
      recommendations.push('💰 Volume discount potential identified - negotiate tiered pricing');
    }

    if (pricing.unit_price_vs_market === 'above') {
      recommendations.push('📊 Unit prices above market benchmark - request price justification or counter-offer');
    }

    if (risk.delivery_risk === 'high') {
      recommendations.push('🚚 Long lead times - consider splitting order or expediting critical items');
    }

    if (risk.supplier_risk === 'high') {
      recommendations.push('🏭 Low supplier reliability - request performance bond or identify backup supplier');
    }

    if (risk.compliance_risk !== 'low') {
      recommendations.push('📋 Compliance gaps - request certifications before committing');
    }

    if (quote.valid_until) {
      const daysLeft = Math.ceil((new Date(quote.valid_until).getTime() - Date.now()) / 86400000);
      if (daysLeft < 7) {
        recommendations.push(`⏰ Quote expires in ${daysLeft} days - decide quickly or request extension`);
      }
    }

    if (recommendations.length === 0) {
      recommendations.push('✅ Quote appears competitive and low-risk - proceed with standard review');
    }

    return recommendations;
  }

  private async compareQuotes(
    baseQuoteId: string,
    comparisonQuoteIds: string[],
  ): Promise<ComparisonResult> {
    const baseQuote = await this.quoteRepo.findOne({ where: { id: baseQuoteId } });
    const comparisonQuotes = await this.quoteRepo.findByIds(comparisonQuoteIds);

    if (!baseQuote || comparisonQuotes.length === 0) {
      throw new Error('Quotes not found for comparison');
    }

    const baseTotal = Number(baseQuote.total_amount || 0);
    let bestQuote = baseQuote;
    let bestTotal = baseTotal;

    for (const q of comparisonQuotes) {
      const total = Number(q.total_amount || 0);
      if (total < bestTotal) {
        bestTotal = total;
        bestQuote = q;
      }
    }

    const priceDiffPct = ((baseTotal - bestTotal) / baseTotal) * 100;

    // Compare delivery times (simplified)
    const baseLeadTime = 30; // Would calculate from line items
    const bestLeadTime = 25; // Would calculate from line items
    const deliveryDiff = baseLeadTime - bestLeadTime;

    return {
      compared_quotes: comparisonQuoteIds,
      best_value_quote: bestQuote.id,
      price_difference_pct: Math.round(priceDiffPct * 100) / 100,
      delivery_difference_days: deliveryDiff,
      recommendation:
        bestQuote.id === baseQuoteId
          ? 'Current quote offers best value'
          : `Quote ${bestQuote.id} offers ${priceDiffPct.toFixed(1)}% better pricing`,
    };
  }

  private async getBenchmarkPrice(componentName: string, quantity: number): Promise<number | null> {
    // Query historical quotes for similar components
    const result = await this.ds
      .createQueryBuilder(QuoteLineItem, 'li')
      .innerJoin(Quote, 'q', 'q.id = li.quote_id')
      .where('li.component_name ILIKE :name', { name: `%${componentName}%` })
      .andWhere('q.status IN (:...statuses)', { statuses: ['accepted', 'converted'] })
      .andWhere('li.quantity >= :qty', { qty: quantity * 0.5 })
      .andWhere('li.quantity <= :qty', { qty: quantity * 2 })
      .select('AVG(li.unit_price)', 'avg_price')
      .getRawOne();

    return result?.avg_price ? Number(result.avg_price) : null;
  }

  private calculatePaymentTermsImpact(terms: string | null, total: number): number {
    if (!terms) return 0;
    const lower = terms.toLowerCase();
    if (lower.includes('net 60') || lower.includes('net 90')) return total * 0.02; // 2% cost of capital
    if (lower.includes('net 30')) return total * 0.01;
    if (lower.includes('advance') || lower.includes('prepaid')) return -total * 0.005; // Benefit to supplier
    return 0;
  }

  async parseQuoteDocument(
    fileBuffer: Buffer,
    mimeType: string,
  ): Promise<Partial<Quote> & { line_items: Partial<QuoteLineItem>[] }> {
    // Use LLM to extract structured data from quote document
    // This would use the document_processing service
    // Simplified implementation
    return {
      supplier_reference: 'AUTO-PARSED',
      status: 'draft',
      currency: 'INR',
      line_items: [],
    };
  }
}
