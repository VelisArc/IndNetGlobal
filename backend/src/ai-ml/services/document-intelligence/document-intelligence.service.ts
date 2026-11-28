import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { LLMService } from '../llm.service';
import { RAGService } from '../rag/rag.service';
import { AuditService } from '../../../audit/audit.service';
import { DocumentService } from '../../../document/document.service';
import { Quote, QuoteLineItem } from '../../../procurement/entities';
import { PurchaseOrder, OrderItem } from '../../../procurement/entities';
import { SupplierProfile } from '../../../public-profile/entities/supplier-profile.entity';
import { MessageRole } from '../../entities/llm-conversation.entity';

export interface DocumentAnalysisResult {
  document_id: string;
  document_type: DocumentType;
  extracted_data: Record<string, any>;
  confidence_scores: Record<string, number>;
  anomalies: Anomaly[];
  compliance_check: ComplianceCheck[];
  summary: string;
  processing_time_ms: number;
}

export enum DocumentType {
  QUOTE = 'quote',
  INVOICE = 'invoice',
  PURCHASE_ORDER = 'purchase_order',
  PACKING_LIST = 'packing_list',
  CERTIFICATE = 'certificate',
  CONTRACT = 'contract',
  SPECIFICATION = 'specification',
  TEST_REPORT = 'test_report',
  INSPECTION_REPORT = 'inspection_report',
  SHIPPING_DOCUMENT = 'shipping_document',
  CUSTOMS_DOCUMENT = 'customs_document',
  OTHER = 'other',
}

export interface Anomaly {
  type: 'price' | 'quantity' | 'date' | 'specification' | 'compliance' | 'duplicate' | 'missing_data' | 'inconsistency';
  severity: 'low' | 'medium' | 'high' | 'critical';
  field: string;
  expected: any;
  actual: any;
  description: string;
  confidence: number;
}

export interface ComplianceCheck {
  rule: string;
  status: 'pass' | 'fail' | 'warning' | 'not_applicable';
  description: string;
  details: string;
}

export interface QuoteComparison {
  quote_request_id: string;
  quotes: QuoteAnalysis[];
  comparison: ComparisonMatrix;
  recommendation: QuoteRecommendation;
}

export interface QuoteAnalysis {
  quote_id: string;
  supplier_id: string;
  supplier_name: string;
  total_price: number;
  currency: string;
  line_items: QuoteLineAnalysis[];
  terms: QuoteTerms;
  risk_score: number;
  anomalies: Anomaly[];
  score_breakdown: ScoreBreakdown;
}

export interface QuoteLineAnalysis {
  line_item_id: string;
  product_name: string;
  specification: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  lead_time_days: number;
  payment_terms: string;
  warranty_months: number;
  certifications: string[];
  anomalies: Anomaly[];
}

export interface QuoteTerms {
  payment_terms: string;
  delivery_terms: string;
  validity_days: number;
  warranty: string;
  penalties: string;
  special_conditions: string[];
}

export interface ScoreBreakdown {
  price: number;
  lead_time: number;
  quality: number;
  terms: number;
  supplier_reliability: number;
  total: number;
}

export interface ComparisonMatrix {
  criteria: ComparisonCriterion[];
  rankings: SupplierRanking[];
}

export interface ComparisonCriterion {
  name: string;
  weight: number;
  type: 'lower_better' | 'higher_better' | 'target';
  target_value?: number;
}

export interface SupplierRanking {
  supplier_id: string;
  supplier_name: string;
  scores: Record<string, number>;
  weighted_score: number;
  rank: number;
}

export interface QuoteRecommendation {
  recommended_quote_id: string;
  recommended_supplier_id: string;
  rationale: string;
  negotiation_points: string[];
  conditions: string[];
  estimated_savings: number;
}

export interface InvoiceVerification {
  invoice_id: string;
  po_match: POMatchResult;
  grn_match: GRNMatchResult;
  price_verification: PriceVerification;
  quantity_verification: QuantityVerification;
  tax_verification: TaxVerification;
  overall_status: 'approved' | 'rejected' | 'requires_review';
  discrepancies: Discrepancy[];
  recommended_action: string;
}

export interface POMatchResult {
  matched: boolean;
  po_id?: string;
  match_score: number;
  matched_fields: string[];
  unmatched_fields: string[];
}

export interface GRNMatchResult {
  matched: boolean;
  grn_id?: string;
  match_score: number;
  received_quantity: number;
  invoiced_quantity: number;
  variance: number;
}

export interface PriceVerification {
  verified: boolean;
  po_price: number;
  invoice_price: number;
  variance_pct: number;
  tolerance_pct: number;
}

export interface QuantityVerification {
  verified: boolean;
  po_quantity: number;
  grn_quantity: number;
  invoice_quantity: number;
  variance_pct: number;
}

export interface TaxVerification {
  verified: boolean;
  calculated_tax: number;
  invoice_tax: number;
  variance: number;
  tax_rate_applied: number;
}

export interface Discrepancy {
  field: string;
  po_value: any;
  invoice_value: any;
  grn_value?: any;
  severity: 'low' | 'medium' | 'high';
  description: string;
}

export interface ContractAnalysis {
  contract_id: string;
  key_terms: ContractTerm[];
  obligations: ContractObligation[];
  risks: ContractRisk[];
  compliance_gaps: ComplianceGap[];
  renewal_dates: RenewalDate[];
  summary: string;
}

export interface ContractTerm {
  clause: string;
  term: string;
  value: string;
  category: 'commercial' | 'legal' | 'operational' | 'compliance';
  importance: 'critical' | 'high' | 'medium' | 'low';
}

export interface ContractObligation {
  party: 'buyer' | 'supplier' | 'both';
  description: string;
  deadline: Date | null;
  frequency: 'once' | 'recurring' | 'continuous';
  measurable: boolean;
  metrics?: string[];
}

export interface ContractRisk {
  clause: string;
  risk: string;
  likelihood: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
  mitigation: string;
}

export interface ComplianceGap {
  requirement: string;
  current_status: 'compliant' | 'non_compliant' | 'partial' | 'unknown';
  gap_description: string;
  remediation: string;
  deadline: Date | null;
}

export interface RenewalDate {
  event: string;
  date: Date;
  notice_period_days: number;
  auto_renewal: boolean;
  action_required: string;
}

@Injectable()
export class DocumentIntelligenceService {
  private readonly logger = new Logger(DocumentIntelligenceService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly llmService: LLMService,
    private readonly ragService: RAGService,
    private readonly auditService: AuditService,
    private readonly documentService: DocumentService,
  ) {}

  // ============================================================
  // Document Classification
  // ============================================================

  async classifyDocument(
    organizationId: string,
    content: string,
    fileName?: string,
  ): Promise<{ document_type: DocumentType; confidence: number }> {
    const modelConfig = await this.llmService.getDefaultModel(organizationId, 'chat');
    if (!modelConfig) throw new Error('No default model configured');

    const prompt = `Classify this procurement document into one of these types:
${Object.values(DocumentType).join(', ')}

File name: ${fileName || 'unknown'}

Content (first 3000 chars):
${content.substring(0, 3000)}

Return ONLY a JSON object:
{
  "document_type": "type",
  "confidence": 0.95
}`;

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        { role: MessageRole.SYSTEM, content: 'You are a document classification expert for procurement documents.' },
        { role: MessageRole.USER, content: prompt },
      ],
      temperature: 0.1,
      max_tokens: 200,
    });

    try {
      const result = JSON.parse(response.content);
      return {
        document_type: result.document_type as DocumentType,
        confidence: result.confidence,
      };
    } catch {
      return { document_type: DocumentType.OTHER, confidence: 0.5 };
    }
  }

  // ============================================================
  // Quote Analysis
  // ============================================================

  async analyzeQuote(
    organizationId: string,
    quoteId: string,
  ): Promise<DocumentAnalysisResult> {
    const startTime = Date.now();

    const quote = await this.ds.getRepository(Quote).findOne({
      where: { id: quoteId, organization_id: organizationId },
      relations: ['line_items', 'quote_request'],
    });

    if (!quote) throw new NotFoundException('Quote not found');

    // Get supplier info
    const supplier = await this.ds.getRepository(SupplierProfile).findOne({
      where: { id: quote.supplier_profile_id },
    });

    // Build quote content for analysis
    const quoteContent = this.buildQuoteContent(quote, supplier);

    // Analyze with LLM
    const analysis = await this.analyzeWithLLM(organizationId, quoteContent, 'quote');

    // Detect anomalies
    const anomalies = await this.detectQuoteAnomalies(quote, organizationId);

    // Compliance checks
    const compliance = this.checkQuoteCompliance(quote, supplier);

    // Calculate risk score
    const riskScore = this.calculateQuoteRiskScore(quote, anomalies, supplier);

    const result: DocumentAnalysisResult = {
      document_id: quoteId,
      document_type: DocumentType.QUOTE,
      extracted_data: {
        supplier_name: supplier?.company_name,
        total_amount: quote.total_amount,
        currency: quote.currency,
        line_items_count: quote.line_items?.length,
        validity_date: quote.valid_until,
        payment_terms: this.getQuotePaymentTerms(quote),
        delivery_terms: this.getQuoteDeliveryTerms(quote),
      },
      confidence_scores: analysis.confidence_scores || {},
      anomalies,
      compliance_check: compliance,
      summary: analysis.summary || 'Quote analyzed successfully',
      processing_time_ms: Date.now() - startTime,
    };

    await this.auditService.log({
      organization_id: organizationId,
      action: 'document_intelligence.analyze_quote',
      resource_type: 'quote',
      resource_id: quoteId,
      metadata: { risk_score: riskScore, anomaly_count: anomalies.length },
    });

    return result;
  }

  async compareQuotes(
    organizationId: string,
    quoteRequestId: string,
  ): Promise<QuoteComparison> {
    const quotes = await this.ds.getRepository(Quote).find({
      where: { quote_request_id: quoteRequestId, organization_id: organizationId },
      relations: ['line_items', 'quote_request'],
    });

    if (quotes.length < 2) {
      throw new BadRequestException('Need at least 2 quotes to compare');
    }

    // Analyze each quote
    const quoteAnalyses: QuoteAnalysis[] = [];

    for (const quote of quotes) {
      const supplier = await this.ds.getRepository(SupplierProfile).findOne({
        where: { id: quote.supplier_profile_id },
      });

      const anomalies = await this.detectQuoteAnomalies(quote, organizationId);
      const scoreBreakdown = this.calculateScoreBreakdown(quote, anomalies, supplier);

      quoteAnalyses.push({
        quote_id: quote.id,
        supplier_id: quote.supplier_profile_id,
        supplier_name: supplier?.company_name || 'Unknown',
        total_price: parseFloat(quote.total_amount?.toString() || '0'),
        currency: quote.currency,
        line_items: quote.line_items?.map(li => ({
          line_item_id: li.id,
          product_name: li.component_name,
          specification: this.getLineItemSpecification(li),
          quantity: li.quantity,
          unit_price: parseFloat(li.unit_price?.toString() || '0'),
          total_price: parseFloat(li.total_price?.toString() || '0'),
          lead_time_days: li.lead_time_days,
          payment_terms: this.getQuotePaymentTerms(quote),
          warranty_months: li.warranty_period || 0,
          certifications: supplier?.certifications?.map(certification => certification.name) || [],
          anomalies: anomalies.filter(a => a.field.includes(li.id)),
        })) || [],
        terms: {
          payment_terms: this.getQuotePaymentTerms(quote),
          delivery_terms: this.getQuoteDeliveryTerms(quote),
          validity_days: quote.valid_until ? Math.ceil((new Date(quote.valid_until).getTime() - Date.now()) / 86400000) : 0,
          warranty: quote.warranty_terms,
          penalties: '',
          special_conditions: [quote.terms_conditions, quote.notes].filter((value): value is string => Boolean(value)),
        },
        risk_score: this.calculateQuoteRiskScore(quote, anomalies, supplier),
        anomalies,
        score_breakdown: scoreBreakdown,
      });
    }

    // Build comparison matrix
    const comparison = this.buildComparisonMatrix(quoteAnalyses);

    // Generate recommendation
    const recommendation = this.generateQuoteRecommendation(quoteAnalyses, comparison);

    return {
      quote_request_id: quoteRequestId,
      quotes: quoteAnalyses,
      comparison,
      recommendation,
    };
  }

  private getQuotePaymentTerms(quote: Quote): string {
    return quote.quote_request?.payment_terms || '';
  }

  private getQuoteDeliveryTerms(quote: Quote): string {
    return quote.quote_request?.shipping_terms || quote.terms_conditions || '';
  }

  private getLineItemSpecification(item: QuoteLineItem): string {
    if (typeof item.specifications === 'string') return item.specifications;
    if (item.specifications == null) return '';
    return JSON.stringify(item.specifications);
  }

  private buildComparisonMatrix(analyses: QuoteAnalysis[]): ComparisonMatrix {
    const criteria: ComparisonCriterion[] = [
      { name: 'Total Price', weight: 0.35, type: 'lower_better' },
      { name: 'Lead Time', weight: 0.20, type: 'lower_better' },
      { name: 'Payment Terms', weight: 0.15, type: 'higher_better' }, // Longer terms better for buyer
      { name: 'Warranty', weight: 0.10, type: 'higher_better' },
      { name: 'Supplier Reliability', weight: 0.20, type: 'higher_better' },
    ];

    const rankings: SupplierRanking[] = analyses.map((a, idx) => ({
      supplier_id: a.supplier_id,
      supplier_name: a.supplier_name,
      scores: {
        'Total Price': a.total_price,
        'Lead Time': a.line_items.reduce((sum, li) => sum + li.lead_time_days, 0) / Math.max(1, a.line_items.length),
        'Payment Terms': this.parsePaymentTermsDays(a.terms.payment_terms),
        'Warranty': a.line_items.reduce((sum, li) => sum + li.warranty_months, 0) / Math.max(1, a.line_items.length),
        'Supplier Reliability': a.score_breakdown.supplier_reliability,
      },
      weighted_score: 0,
      rank: 0,
    }));

    // Normalize and calculate weighted scores
    for (const criterion of criteria) {
      const values = rankings.map(r => r.scores[criterion.name]);
      const min = Math.min(...values);
      const max = Math.max(...values);
      const range = max - min || 1;

      for (const ranking of rankings) {
        let normalized = 0;
        if (criterion.type === 'lower_better') {
          normalized = (max - ranking.scores[criterion.name]) / range;
        } else if (criterion.type === 'higher_better') {
          normalized = (ranking.scores[criterion.name] - min) / range;
        }
        ranking.weighted_score += normalized * criterion.weight;
      }
    }

    // Sort by weighted score (descending)
    rankings.sort((a, b) => b.weighted_score - a.weighted_score);
    rankings.forEach((r, i) => r.rank = i + 1);

    return { criteria, rankings };
  }

  private generateQuoteRecommendation(
    analyses: QuoteAnalysis[],
    comparison: ComparisonMatrix,
  ): QuoteRecommendation {
    const topRanked = comparison.rankings[0];
    const topAnalysis = analyses.find(a => a.supplier_id === topRanked.supplier_id);

    const negotiationPoints: string[] = [];

    // Price negotiation
    const secondBest = comparison.rankings[1];
    if (secondBest) {
      const priceDiff = topAnalysis!.total_price - analyses.find(a => a.supplier_id === secondBest.supplier_id)!.total_price;
      if (priceDiff > 0) {
        negotiationPoints.push(`Supplier ${secondBest.supplier_name} offers ${this.formatCurrency(priceDiff)} lower price`);
      }
    }

    // Terms negotiation
    if (topAnalysis!.terms.payment_terms && this.parsePaymentTermsDays(topAnalysis!.terms.payment_terms) < 60) {
      negotiationPoints.push('Request extended payment terms (Net 60+)');
    }

    if (topAnalysis!.line_items.some(li => li.lead_time_days > 30)) {
      negotiationPoints.push('Negotiate reduced lead times for critical items');
    }

    return {
      recommended_quote_id: topAnalysis!.quote_id,
      recommended_supplier_id: topRanked.supplier_id,
      rationale: `${topRanked.supplier_name} ranks highest with weighted score of ${(topRanked.weighted_score * 100).toFixed(1)}`,
      negotiation_points: negotiationPoints,
      conditions: [
        'Subject to successful sample approval',
        'First delivery within agreed lead time',
        'Quality compliance with specifications',
      ],
      estimated_savings: 0, // Would calculate vs next best
    };
  }

  private async detectQuoteAnomalies(
    quote: Quote,
    organizationId: string,
  ): Promise<Anomaly[]> {
    const anomalies: Anomaly[] = [];

    // Check for unusually high/low prices
    const historicalQuotes = await this.ds.getRepository(Quote)
      .createQueryBuilder('quote')
      .leftJoinAndSelect('quote.line_items', 'lineItem')
      .where('quote.organization_id = :organizationId', { organizationId })
      .andWhere('quote.status IN (:...statuses)', { statuses: ['submitted', 'accepted'] })
      .andWhere('quote.created_at >= :cutoff', { cutoff: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) })
      .getMany();

    for (const item of quote.line_items || []) {
      const historicalPrices = historicalQuotes.flatMap(historicalQuote =>
        (historicalQuote.line_items || [])
          .filter(historicalItem => historicalItem.component_name === item.component_name)
          .map(historicalItem => Number(historicalItem.unit_price)),
      ).filter(price => Number.isFinite(price));

      if (historicalPrices.length > 1) {
        const avgPrice = historicalPrices.reduce((sum, price) => sum + price, 0) / historicalPrices.length;
        const variance = historicalPrices.reduce((sum, price) => sum + Math.pow(price - avgPrice, 2), 0) / historicalPrices.length;
        const stdPrice = Math.sqrt(variance);
        const currentPrice = Number(item.unit_price);

        if (stdPrice > 0) {
          const zScore = Math.abs(currentPrice - avgPrice) / stdPrice;
          if (zScore > 3) {
            anomalies.push({
              type: 'price',
              severity: zScore > 5 ? 'critical' : 'high',
              field: `line_item_${item.id}_unit_price`,
              expected: avgPrice,
              actual: currentPrice,
              description: `Unit price ${currentPrice} is ${zScore.toFixed(1)} standard deviations from historical average ${avgPrice.toFixed(2)}`,
              confidence: Math.min(zScore / 5, 1),
            });
          }
        }
      }
    }

    // Check for duplicate quotes
    const duplicateCheck = quote.quote_request_id
      ? (await this.ds.getRepository(Quote).find({
          where: { quote_request_id: quote.quote_request_id, organization_id: organizationId },
        })).filter(candidate => candidate.id !== quote.id && Math.abs(Number(candidate.total_amount) - Number(quote.total_amount)) < 0.01)
      : [];

    if (duplicateCheck.length > 0) {
      anomalies.push({
        type: 'duplicate',
        severity: 'high',
        field: 'total_amount',
        expected: 'Unique quote',
        actual: 'Duplicate amount detected',
        description: `Found ${duplicateCheck.length} other quote(s) with identical total amount`,
        confidence: 0.9,
      });
    }

    // Check validity date
    if (quote.valid_until && new Date(quote.valid_until) < new Date()) {
      anomalies.push({
        type: 'date',
        severity: 'high',
        field: 'valid_until',
        expected: 'Future date',
        actual: quote.valid_until,
        description: 'Quote has expired',
        confidence: 1.0,
      });
    }

    // Check for missing critical fields
    if (!this.getQuotePaymentTerms(quote)) {
      anomalies.push({
        type: 'missing_data',
        severity: 'medium',
        field: 'payment_terms',
        expected: 'Payment terms',
        actual: 'Not specified',
        description: 'Payment terms not specified in quote',
        confidence: 1.0,
      });
    }

    if (!this.getQuoteDeliveryTerms(quote)) {
      anomalies.push({
        type: 'missing_data',
        severity: 'medium',
        field: 'delivery_terms',
        expected: 'Delivery terms',
        actual: 'Not specified',
        description: 'Delivery terms not specified in quote',
        confidence: 1.0,
      });
    }

    return anomalies;
  }

  private checkQuoteCompliance(quote: Quote, supplier: SupplierProfile | null): ComplianceCheck[] {
    const checks: ComplianceCheck[] = [];

    // Payment terms compliance
    checks.push({
      rule: 'Payment terms specified',
      status: this.getQuotePaymentTerms(quote) ? 'pass' : 'fail',
      description: 'Quote must include payment terms',
      details: this.getQuotePaymentTerms(quote) || 'Not specified',
    });

    // Delivery terms compliance
    checks.push({
      rule: 'Delivery terms specified',
      status: this.getQuoteDeliveryTerms(quote) ? 'pass' : 'fail',
      description: 'Quote must include delivery terms (Incoterms)',
      details: this.getQuoteDeliveryTerms(quote) || 'Not specified',
    });

    // Validity period
    if (quote.valid_until) {
      const daysValid = Math.ceil((new Date(quote.valid_until).getTime() - Date.now()) / 86400000);
      checks.push({
        rule: 'Adequate validity period',
        status: daysValid >= 30 ? 'pass' : daysValid > 0 ? 'warning' : 'fail',
        description: 'Quote should be valid for at least 30 days',
        details: `${daysValid} days remaining`,
      });
    }

    // Supplier certifications
    if (supplier?.certifications && supplier.certifications.length > 0) {
      checks.push({
        rule: 'Supplier certifications',
        status: 'pass',
        description: 'Supplier has valid certifications',
        details: `${supplier.certifications.length} certification(s)`,
      });
    } else {
      checks.push({
        rule: 'Supplier certifications',
        status: 'warning',
        description: 'Supplier certifications not verified',
        details: 'No certifications on file',
      });
    }

    return checks;
  }

  private calculateQuoteRiskScore(
    quote: Quote,
    anomalies: Anomaly[],
    supplier: SupplierProfile | null,
  ): number {
    let score = 0;

    // Anomaly penalties
    for (const anomaly of anomalies) {
      switch (anomaly.severity) {
        case 'critical': score += 30; break;
        case 'high': score += 20; break;
        case 'medium': score += 10; break;
        case 'low': score += 5; break;
      }
    }

    // Supplier risk
    if (!supplier) score += 15;
    else if (!supplier.certifications || supplier.certifications.length === 0) score += 10;

    // Missing terms
    if (!this.getQuotePaymentTerms(quote)) score += 10;
    if (!this.getQuoteDeliveryTerms(quote)) score += 10;
    if (!quote.warranty_terms) score += 5;

    return Math.min(score, 100);
  }

  private calculateScoreBreakdown(
    quote: Quote,
    anomalies: Anomaly[],
    supplier: SupplierProfile | null,
  ): ScoreBreakdown {
    // Price score (lower is better, but we invert for scoring)
    const priceScore = Math.max(0, 100 - anomalies.filter(a => a.type === 'price').length * 20);

    // Lead time score
    const avgLeadTime = quote.line_items?.reduce((sum, li) => sum + (li.lead_time_days || 0), 0) /
      Math.max(1, quote.line_items?.length || 1);
    const leadTimeScore = Math.max(0, 100 - avgLeadTime * 2);

    // Quality score (based on supplier)
    const qualityScore = supplier?.certifications && supplier.certifications.length > 0 ? 80 : 50;

    // Terms score
    let termsScore = 50;
    if (this.getQuotePaymentTerms(quote)) termsScore += 15;
    if (this.getQuoteDeliveryTerms(quote)) termsScore += 15;
    if (quote.warranty_terms) termsScore += 10;

    // Supplier reliability
    const supplierReliability = 70; // Would come from performance data

    const total = Math.round(
      priceScore * 0.3 +
      leadTimeScore * 0.2 +
      qualityScore * 0.15 +
      termsScore * 0.15 +
      supplierReliability * 0.2
    );

    return {
      price: priceScore,
      lead_time: leadTimeScore,
      quality: qualityScore,
      terms: termsScore,
      supplier_reliability: supplierReliability,
      total,
    };
  }

  private buildQuoteContent(quote: Quote, supplier: SupplierProfile | null): string {
    let content = `QUOTE ANALYSIS\n`;
    content += `Quote ID: ${quote.id}\n`;
    content += `Supplier: ${supplier?.company_name || 'Unknown'}\n`;
    content += `Total Amount: ${quote.total_amount} ${quote.currency}\n`;
    content += `Payment Terms: ${this.getQuotePaymentTerms(quote) || 'Not specified'}\n`;
    content += `Delivery Terms: ${this.getQuoteDeliveryTerms(quote) || 'Not specified'}\n`;
    content += `Valid Until: ${quote.valid_until || 'Not specified'}\n`;
    content += `Warranty: ${quote.warranty_terms || 'Not specified'}\n`;
    content += `\nLINE ITEMS:\n`;

    for (const item of quote.line_items || []) {
      content += `- ${item.component_name}: Qty ${item.quantity}, Unit Price ${item.unit_price} ${quote.currency}, Lead Time ${item.lead_time_days} days\n`;
      const specification = this.getLineItemSpecification(item);
      if (specification) content += `  Spec: ${specification}\n`;
    }

    return content;
  }

  // ============================================================
  // Invoice Verification (3-way match)
  // ============================================================

  async verifyInvoice(
    organizationId: string,
    invoiceDocumentId: string,
  ): Promise<InvoiceVerification> {
    // Get invoice document
    const invoiceDoc = await this.documentService.getDocumentById(organizationId, invoiceDocumentId);
    if (!invoiceDoc) throw new NotFoundException('Invoice document not found');

    const invoiceContent = (await this.documentService.getDocumentContent(organizationId, invoiceDocumentId)).toString('utf8');
    const invoiceData = await this.extractInvoiceData(organizationId, invoiceContent);

    // Find matching PO
    const poMatch = await this.matchInvoiceToPO(organizationId, invoiceData);

    // Find matching GRN
    const grnMatch = await this.matchInvoiceToGRN(organizationId, invoiceData, poMatch.po_id);

    // Verify prices
    const priceVerification = await this.verifyPrices(invoiceData, poMatch.po_id);

    // Verify quantities
    const quantityVerification = await this.verifyQuantities(invoiceData, poMatch.po_id, grnMatch.grn_id);

    // Verify tax
    const taxVerification = this.verifyTax(invoiceData);

    // Collect discrepancies
    const discrepancies = this.collectDiscrepancies(
      priceVerification,
      quantityVerification,
      taxVerification,
      poMatch,
      grnMatch,
    );

    // Determine overall status
    const overallStatus = discrepancies.some(d => d.severity === 'high') ? 'rejected' :
                          discrepancies.some(d => d.severity === 'medium') ? 'requires_review' :
                          'approved';

    return {
      invoice_id: invoiceDocumentId,
      po_match: poMatch,
      grn_match: grnMatch,
      price_verification: priceVerification,
      quantity_verification: quantityVerification,
      tax_verification: taxVerification,
      overall_status: overallStatus,
      discrepancies,
      recommended_action: this.getRecommendedAction(overallStatus, discrepancies),
    };
  }

  private async extractInvoiceData(
    organizationId: string,
    content: string,
  ): Promise<any> {
    const modelConfig = await this.llmService.getDefaultModel(organizationId, 'chat');
    if (!modelConfig) throw new Error('No default model configured');

    const prompt = `Extract structured data from this invoice:

${content.substring(0, 5000)}

Return JSON:
{
  "invoice_number": "string",
  "invoice_date": "YYYY-MM-DD",
  "due_date": "YYYY-MM-DD",
  "supplier_name": "string",
  "supplier_gst": "string",
  "buyer_name": "string",
  "buyer_gst": "string",
  "po_number": "string",
  "grn_number": "string",
  "currency": "string",
  "line_items": [
    {
      "description": "string",
      "quantity": number,
      "unit": "string",
      "unit_price": number,
      "total_price": number,
      "tax_rate": number,
      "tax_amount": number
    }
  ],
  "subtotal": number,
  "tax_total": number,
  "total": number,
  "payment_terms": "string"
}`;

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        { role: MessageRole.SYSTEM, content: 'You are an invoice data extraction expert.' },
        { role: MessageRole.USER, content: prompt },
      ],
      temperature: 0.1,
      max_tokens: 2000,
    });

    try {
      return JSON.parse(response.content);
    } catch {
      throw new Error('Failed to parse invoice data');
    }
  }

  private async matchInvoiceToPO(
    organizationId: string,
    invoiceData: any,
  ): Promise<POMatchResult> {
    if (!invoiceData.po_number) {
      return { matched: false, match_score: 0, matched_fields: [], unmatched_fields: ['po_number'] };
    }

    const po = await this.ds.getRepository(PurchaseOrder).findOne({
      where: { po_number: invoiceData.po_number, organization_id: organizationId },
    });

    if (!po) {
      return { matched: false, match_score: 0, matched_fields: [], unmatched_fields: ['po_number'] };
    }

    // Compare fields
    const matchedFields: string[] = ['po_number'];
    const unmatchedFields: string[] = [];

    if (po.supplier_id) {
      // Would compare supplier
      matchedFields.push('supplier');
    }

    return {
      matched: true,
      po_id: po.id,
      match_score: 0.95,
      matched_fields: matchedFields,
      unmatched_fields: unmatchedFields,
    };
  }

  private async matchInvoiceToGRN(
    organizationId: string,
    invoiceData: any,
    poId?: string,
  ): Promise<GRNMatchResult> {
    // Simplified - would match to goods receipt note
    return {
      matched: false,
      match_score: 0,
      received_quantity: 0,
      invoiced_quantity: invoiceData.line_items?.reduce((sum: number, li: any) => sum + li.quantity, 0) || 0,
      variance: 0,
    };
  }

  private async verifyPrices(
    invoiceData: any,
    poId?: string,
  ): Promise<PriceVerification> {
    if (!poId) {
      return { verified: false, po_price: 0, invoice_price: 0, variance_pct: 100, tolerance_pct: 2 };
    }

    // Get PO line item prices
    const poItems = await this.ds.getRepository(OrderItem).find({
      where: { purchase_order_id: poId },
    });

    let totalVariance = 0;
    let matchedItems = 0;

    for (const invItem of invoiceData.line_items || []) {
      const poItem = poItems.find(p => p.component_name === invItem.description);
      if (poItem) {
        const poPrice = parseFloat(poItem.unit_price?.toString() || '0');
        const invPrice = invItem.unit_price;
        const variance = poPrice > 0 ? ((invPrice - poPrice) / poPrice) * 100 : 0;
        totalVariance += Math.abs(variance);
        matchedItems++;
      }
    }

    const avgVariance = matchedItems > 0 ? totalVariance / matchedItems : 100;
    return {
      verified: avgVariance <= 2, // 2% tolerance
      po_price: poItems.reduce((sum, i) => sum + parseFloat(i.unit_price?.toString() || '0'), 0),
      invoice_price: invoiceData.subtotal,
      variance_pct: avgVariance,
      tolerance_pct: 2,
    };
  }

  private async verifyQuantities(
    invoiceData: any,
    poId?: string,
    grnId?: string,
  ): Promise<QuantityVerification> {
    const invoiceQty = invoiceData.line_items?.reduce((sum: number, li: any) => sum + li.quantity, 0) || 0;

    let poQty = 0;
    if (poId) {
      const poItems = await this.ds.getRepository(OrderItem).find({
        where: { purchase_order_id: poId },
      });
      poQty = poItems.reduce((sum, i) => sum + i.quantity, 0);
    }

    const variancePct = poQty > 0 ? ((invoiceQty - poQty) / poQty) * 100 : 100;

    return {
      verified: Math.abs(variancePct) <= 5, // 5% tolerance
      po_quantity: poQty,
      grn_quantity: 0, // Would get from GRN
      invoice_quantity: invoiceQty,
      variance_pct: variancePct,
    };
  }

  private verifyTax(invoiceData: any): TaxVerification {
    const calculatedTax = invoiceData.line_items?.reduce((sum: number, li: any) =>
      sum + (li.unit_price * li.quantity * (li.tax_rate || 0) / 100), 0) || 0;
    const invoiceTax = invoiceData.tax_total || 0;
    const variance = Math.abs(calculatedTax - invoiceTax);
    const taxRate = invoiceData.subtotal > 0 ? (invoiceTax / invoiceData.subtotal) * 100 : 0;

    return {
      verified: variance < 1, // 1 rupee tolerance
      calculated_tax: calculatedTax,
      invoice_tax: invoiceTax,
      variance,
      tax_rate_applied: taxRate,
    };
  }

  private collectDiscrepancies(
    price: PriceVerification,
    quantity: QuantityVerification,
    tax: TaxVerification,
    poMatch: POMatchResult,
    grnMatch: GRNMatchResult,
  ): Discrepancy[] {
    const discrepancies: Discrepancy[] = [];

    if (!price.verified) {
      discrepancies.push({
        field: 'price',
        po_value: price.po_price,
        invoice_value: price.invoice_price,
        severity: price.variance_pct > 5 ? 'high' : 'medium',
        description: `Price variance ${price.variance_pct.toFixed(2)}% exceeds tolerance ${price.tolerance_pct}%`,
      });
    }

    if (!quantity.verified) {
      discrepancies.push({
        field: 'quantity',
        po_value: quantity.po_quantity,
        invoice_value: quantity.invoice_quantity,
        grn_value: quantity.grn_quantity,
        severity: Math.abs(quantity.variance_pct) > 10 ? 'high' : 'medium',
        description: `Quantity variance ${quantity.variance_pct.toFixed(2)}%`,
      });
    }

    if (!tax.verified) {
      discrepancies.push({
        field: 'tax',
        po_value: tax.calculated_tax,
        invoice_value: tax.invoice_tax,
        severity: 'medium',
        description: `Tax calculation mismatch: ₹${tax.variance.toFixed(2)}`,
      });
    }

    if (!poMatch.matched) {
      discrepancies.push({
        field: 'po_match',
        po_value: null,
        invoice_value: 'No matching PO',
        severity: 'high',
        description: 'Invoice does not match any purchase order',
      });
    }

    return discrepancies;
  }

  private getRecommendedAction(status: string, discrepancies: Discrepancy[]): string {
    switch (status) {
      case 'approved':
        return 'Process payment automatically';
      case 'requires_review':
        return 'Route to finance team for review';
      case 'rejected':
        return 'Reject and request corrected invoice from supplier';
      default:
        return 'Manual review required';
    }
  }

  // ============================================================
  // Contract Analysis
  // ============================================================

  async analyzeContract(
    organizationId: string,
    contractDocumentId: string,
  ): Promise<ContractAnalysis> {
    const contractDoc = await this.documentService.getDocumentById(organizationId, contractDocumentId);
    if (!contractDoc) throw new NotFoundException('Contract document not found');
    const contractContent = (await this.documentService.getDocumentContent(organizationId, contractDocumentId)).toString('utf8');

    const modelConfig = await this.llmService.getDefaultModel(organizationId, 'chat');
    if (!modelConfig) throw new Error('No default model configured');

    const prompt = `Analyze this procurement contract and extract structured information:

${contractContent.substring(0, 8000)}

Return JSON:
{
  "key_terms": [
    {"clause": "section", "term": "term name", "value": "value", "category": "commercial|legal|operational|compliance", "importance": "critical|high|medium|low"}
  ],
  "obligations": [
    {"party": "buyer|supplier|both", "description": "obligation", "deadline": "YYYY-MM-DD|null", "frequency": "once|recurring|continuous", "measurable": true, "metrics": []}
  ],
  "risks": [
    {"clause": "section", "risk": "risk description", "likelihood": "low|medium|high", "impact": "low|medium|high", "mitigation": "mitigation strategy"}
  ],
  "compliance_gaps": [
    {"requirement": "requirement", "current_status": "compliant|non_compliant|partial|unknown", "gap_description": "description", "remediation": "action", "deadline": "YYYY-MM-DD|null"}
  ],
  "renewal_dates": [
    {"event": "event name", "date": "YYYY-MM-DD", "notice_period_days": number, "auto_renewal": true, "action_required": "action"}
  ],
  "summary": "Executive summary of contract"
}`;

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        { role: MessageRole.SYSTEM, content: 'You are a contract analysis expert for procurement agreements.' },
        { role: MessageRole.USER, content: prompt },
      ],
      temperature: 0.1,
      max_tokens: 4000,
    });

    try {
      const result = JSON.parse(response.content);

      // Convert dates
      for (const obligation of result.obligations) {
        if (obligation.deadline) obligation.deadline = new Date(obligation.deadline);
      }
      for (const gap of result.compliance_gaps) {
        if (gap.deadline) gap.deadline = new Date(gap.deadline);
      }
      for (const renewal of result.renewal_dates) {
        renewal.date = new Date(renewal.date);
      }

      return {
        contract_id: contractDocumentId,
        ...result,
      };
    } catch (error) {
      throw new Error(`Contract analysis failed: ${error.message}`);
    }
  }

  // ============================================================
  // Generic Document Analysis with LLM
  // ============================================================

  private async analyzeWithLLM(
    organizationId: string,
    content: string,
    documentType: string,
  ): Promise<{ confidence_scores: Record<string, number>; summary: string }> {
    const modelConfig = await this.llmService.getDefaultModel(organizationId, 'chat');
    if (!modelConfig) throw new Error('No default model configured');

    const prompt = `Analyze this ${documentType} document and provide:
1. Confidence scores for key extracted fields (0-1)
2. A concise summary

Content:
${content.substring(0, 4000)}

Return JSON:
{
  "confidence_scores": {"field_name": 0.95},
  "summary": "Brief summary"
}`;

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        { role: MessageRole.SYSTEM, content: `You are a ${documentType} analysis expert.` },
        { role: MessageRole.USER, content: prompt },
      ],
      temperature: 0.1,
      max_tokens: 1000,
    });

    try {
      return JSON.parse(response.content);
    } catch {
      return { confidence_scores: {}, summary: 'Analysis completed' };
    }
  }

  private parsePaymentTermsDays(terms: string): number {
    const match = terms?.match(/(\d+)/);
    return match ? parseInt(match[1]) : 30;
  }

  private formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
  }
}
