import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { Quote } from '../../procurement/entities/quote.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Invoice } from '../../financial/entities/invoice.entity';
import { Payment } from '../../financial/entities/payment.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { LlmIntegrationService } from './llm-integration.service';

export interface FraudAnalysisRequest {
  document_type: 'quote' | 'invoice' | 'po' | 'payment' | 'supplier_profile';
  document_id: string;
  document_data?: Record<string, any>;
  organization_id: string;
}

export interface FraudAnalysisResult {
  document_type: string;
  document_id: string;
  risk_score: number; // 0-100
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  indicators: FraudIndicator[];
  summary: string;
  recommended_actions: string[];
  requires_manual_review: boolean;
}

export interface FraudIndicator {
  type: string;
  category: 'pricing' | 'behavioral' | 'document' | 'supplier' | 'transaction' | 'network';
  severity: 'low' | 'medium' | 'high' | 'critical';
  score: number; // 0-100
  description: string;
  evidence: Record<string, any>;
  confidence: number; // 0-1
}

export interface SupplierRiskProfile {
  supplier_id: string;
  overall_risk: 'low' | 'medium' | 'high';
  risk_factors: string[];
  historical_flags: FraudIndicator[];
  recommendation: 'approve' | 'review' | 'reject';
}

@Injectable()
export class FraudDetectionService {
  private readonly logger = new Logger(FraudDetectionService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly llmService: LlmIntegrationService,
  ) {}

  async analyzeDocument(request: FraudAnalysisRequest): Promise<FraudAnalysisResult> {
    const indicators: FraudIndicator[] = [];

    // Route to appropriate analyzer
    switch (request.document_type) {
      case 'quote':
        indicators.push(...(await this.analyzeQuote(request.document_id, request.document_data, request.organization_id)));
        break;
      case 'invoice':
        indicators.push(...(await this.analyzeInvoice(request.document_id, request.document_data, request.organization_id)));
        break;
      case 'po':
        indicators.push(...(await this.analyzePO(request.document_id, request.document_data)));
        break;
      case 'payment':
        indicators.push(...(await this.analyzePayment(request.document_id, request.document_data)));
        break;
      case 'supplier_profile':
        indicators.push(...(await this.analyzeSupplierProfile(request.document_id, request.document_data)));
        break;
    }

    // Cross-document analysis
    indicators.push(...(await this.crossDocumentAnalysis(request)));

    // Network analysis
    indicators.push(...(await this.networkAnalysis(request)));

    // Calculate overall risk score
    const riskScore = this.calculateRiskScore(indicators);
    const riskLevel = this.getRiskLevel(riskScore);

    // Generate summary and recommendations
    const summary = this.generateSummary(indicators, riskLevel);
    const recommendedActions = this.generateRecommendations(indicators, riskLevel);
    const requiresManualReview = riskLevel === 'high' || riskLevel === 'critical' || indicators.some((i) => i.severity === 'critical');

    return {
      document_type: request.document_type,
      document_id: request.document_id,
      risk_score: riskScore,
      risk_level: riskLevel,
      indicators,
      summary,
      recommended_actions: recommendedActions,
      requires_manual_review: requiresManualReview,
    };
  }

  private async analyzeQuote(
    quoteId: string,
    documentData?: Record<string, any>,
    organizationId?: string,
  ): Promise<FraudIndicator[]> {
    const indicators: FraudIndicator[] = [];

    const quote = await this.quoteRepo.findOne({
      where: { id: quoteId, ...(organizationId ? { organization_id: organizationId } : {}) },
      relations: ['supplier_profile', 'inquiry', 'line_items'],
    });

    if (!quote && !documentData) return indicators;

    const data: Record<string, any> = documentData ?? (quote as unknown as Record<string, any>);
    const supplier = quote?.supplier_profile ?? (
      data.supplier_id ? await this.supplierRepo.findOne({ where: { id: data.supplier_id } }) : null
    );

    // 1. Price anomaly detection
    if (data.line_items) {
      for (const item of data.line_items) {
        const priceIndicator = await this.checkPriceAnomaly(item, supplier);
        if (priceIndicator) indicators.push(priceIndicator);
      }
    }

    // 2. Duplicate quote detection
    const duplicateIndicator = await this.checkDuplicateQuote(data, supplier);
    if (duplicateIndicator) indicators.push(duplicateIndicator);

    // 3. Round number pricing (potential fabrication)
    const roundNumberIndicator = this.checkRoundNumberPricing(data);
    if (roundNumberIndicator) indicators.push(roundNumberIndicator);

    // 4. Unusual payment terms
    const paymentTermsIndicator = this.checkUnusualPaymentTerms(data);
    if (paymentTermsIndicator) indicators.push(paymentTermsIndicator);

    // 5. Validity period anomalies
    const validityIndicator = this.checkValidityAnomaly(data);
    if (validityIndicator) indicators.push(validityIndicator);

    // 6. Supplier behavior anomalies
    if (supplier) {
      const behaviorIndicators = await this.checkSupplierBehavior(supplier, data);
      indicators.push(...behaviorIndicators);
    }

    // 7. Document metadata anomalies (if PDF/upload)
    const fileMetadata = data.file_metadata as Record<string, any> | undefined;
    if (fileMetadata) {
      const metadataIndicators = this.checkDocumentMetadata(fileMetadata);
      indicators.push(...metadataIndicators);
    }

    return indicators;
  }

  private async checkPriceAnomaly(
    item: any,
    supplier: SupplierProfile | null,
  ): Promise<FraudIndicator | null> {
    // Get historical prices for this component
    const historicalPrices = await this.ds
      .createQueryBuilder()
      .select('AVG(qli.unit_price)', 'avg_price')
      .addSelect('STDDEV(qli.unit_price)', 'stddev_price')
      .addSelect('COUNT(*)', 'sample_size')
      .from('quote_line_items', 'qli')
      .innerJoin('quotes', 'q', 'q.id = qli.quote_id')
      .where('qli.component_name ILIKE :name', { name: `%${item.component_name}%` })
      .andWhere('q.status IN (:...statuses)', { statuses: ['accepted', 'converted'] })
      .andWhere('qli.quantity BETWEEN :min_qty AND :max_qty', {
        min_qty: Number(item.quantity) * 0.5,
        max_qty: Number(item.quantity) * 2,
      })
      .getRawOne();

    if (!historicalPrices || Number(historicalPrices.sample_size) < 3) return null;

    const avgPrice = Number(historicalPrices.avg_price);
    const stddev = Number(historicalPrices.stddev_price || 0);
    const itemPrice = Number(item.unit_price);
    const zScore = stddev > 0 ? Math.abs(itemPrice - avgPrice) / stddev : 0;

    if (zScore > 3) {
      // More than 3 standard deviations
      return {
        type: 'price_outlier',
        category: 'pricing',
        severity: zScore > 5 ? 'critical' : 'high',
        score: Math.min(100, 50 + zScore * 10),
        description: `Price ₹${itemPrice} is ${zScore.toFixed(1)}σ from historical average ₹${avgPrice.toFixed(2)} for ${item.component_name}`,
        evidence: {
          item_price: itemPrice,
          historical_avg: avgPrice,
          historical_stddev: stddev,
          z_score: zScore,
          sample_size: Number(historicalPrices.sample_size),
          component: item.component_name,
        },
        confidence: Math.min(0.95, 0.5 + Number(historicalPrices.sample_size) / 50),
      };
    }

    return null;
  }

  private async checkDuplicateQuote(
    data: any,
    supplier: SupplierProfile | null,
  ): Promise<FraudIndicator | null> {
    if (!supplier) return null;

    // Check for quotes with same line items from same supplier in recent period
    const recentQuotes = await this.quoteRepo
      .createQueryBuilder('q')
      .where('q.supplier_profile_id = :supplierId', { supplierId: supplier.id })
      .andWhere('q.created_at > :since', { since: new Date(Date.now() - 30 * 86400000) }) // 30 days
      .andWhere('q.id != :currentId', { currentId: data.id || 'new' })
      .getMany();

    if (recentQuotes.length === 0) return null;

    // Compare line items similarity
    const currentItems = (data.line_items || []).map((i: any) => ({
      name: i.component_name?.toLowerCase().trim(),
      qty: Number(i.quantity),
      price: Number(i.unit_price),
    }));

    for (const recentQuote of recentQuotes) {
      const recentItems = (recentQuote.line_items || []).map((i: any) => ({
        name: i.component_name?.toLowerCase().trim(),
        qty: Number(i.quantity),
        price: Number(i.unit_price),
      }));

      const similarity = this.calculateItemSimilarity(currentItems, recentItems);
      if (similarity > 0.8) {
        return {
          type: 'duplicate_quote',
          category: 'behavioral',
          severity: similarity > 0.95 ? 'critical' : 'high',
          score: Math.round(similarity * 100),
          description: `Quote ${similarity > 0.95 ? 'nearly identical to' : 'highly similar to'} quote ${recentQuote.id} from same supplier (${Math.round(similarity * 100)}% similar)`,
          evidence: {
            current_quote_id: data.id,
            duplicate_quote_id: recentQuote.id,
            similarity_score: similarity,
            supplier_id: supplier.id,
            supplier_name: supplier.company_name,
          },
          confidence: 0.9,
        };
      }
    }

    return null;
  }

  private calculateItemSimilarity(items1: any[], items2: any[]): number {
    if (items1.length === 0 || items2.length === 0) return 0;

    let matches = 0;
    for (const i1 of items1) {
      for (const i2 of items2) {
        if (i1.name === i2.name && Math.abs(i1.qty - i2.qty) / Math.max(i1.qty, i2.qty) < 0.1) {
          matches++;
          break;
        }
      }
    }

    return matches / Math.max(items1.length, items2.length);
  }

  private checkRoundNumberPricing(data: any): FraudIndicator | null {
    if (!data.line_items) return null;

    let roundCount = 0;
    let totalCount = 0;

    for (const item of data.line_items) {
      const price = Number(item.unit_price);
      if (price > 0) {
        totalCount++;
        // Check if price is a round number (ends in 00, 50, etc.)
        if (price % 100 === 0 || price % 50 === 0) {
          roundCount++;
        }
      }
    }

    if (totalCount > 0 && roundCount / totalCount > 0.7) {
      return {
        type: 'round_number_pricing',
        category: 'pricing',
        severity: 'medium',
        score: Math.round((roundCount / totalCount) * 80),
        description: `${roundCount} of ${totalCount} line items have round-number pricing (suggests estimated/fabricated quotes)`,
        evidence: {
          round_items: roundCount,
          total_items: totalCount,
          ratio: roundCount / totalCount,
        },
        confidence: 0.7,
      };
    }

    return null;
  }

  private checkUnusualPaymentTerms(data: any): FraudIndicator | null {
    const terms = (data.payment_terms || '').toLowerCase();
    const unusualPatterns = [
      { pattern: '100% advance', risk: 'critical', desc: 'Full advance payment requested' },
      { pattern: 'advance', risk: 'high', desc: 'Advance payment required' },
      { pattern: 'cash only', risk: 'high', desc: 'Cash-only payment terms' },
      { pattern: 'western union', risk: 'critical', desc: 'Western Union / money transfer requested' },
      { pattern: 'crypto', risk: 'critical', desc: 'Cryptocurrency payment requested' },
      { pattern: 'personal account', risk: 'critical', desc: 'Payment to personal account requested' },
    ];

    for (const { pattern, risk, desc } of unusualPatterns) {
      if (terms.includes(pattern)) {
        return {
          type: 'unusual_payment_terms',
          category: 'transaction',
          severity: risk as any,
          score: risk === 'critical' ? 95 : 80,
          description: desc,
          evidence: { payment_terms: data.payment_terms, matched_pattern: pattern },
          confidence: 0.85,
        };
      }
    }

    return null;
  }

  private checkValidityAnomaly(data: any): FraudIndicator | null {
    if (!data.valid_until) return null;

    const validUntil = new Date(data.valid_until);
    const now = new Date();
    const daysUntilExpiry = (validUntil.getTime() - now.getTime()) / 86400000;

    if (daysUntilExpiry < 0) {
      return {
        type: 'expired_quote',
        category: 'document',
        severity: 'high',
        score: 85,
        description: 'Quote validity date has already passed',
        evidence: { valid_until: data.valid_until, days_expired: Math.abs(Math.round(daysUntilExpiry)) },
        confidence: 0.95,
      };
    }

    if (daysUntilExpiry < 1) {
      return {
        type: 'expiring_very_soon',
        category: 'behavioral',
        severity: 'medium',
        score: 60,
        description: 'Quote expires in less than 24 hours - pressure tactic',
        evidence: { valid_until: data.valid_until, hours_remaining: Math.round(daysUntilExpiry * 24) },
        confidence: 0.8,
      };
    }

    if (daysUntilExpiry > 180) {
      return {
        type: 'unusually_long_validity',
        category: 'behavioral',
        severity: 'low',
        score: 30,
        description: `Unusually long validity period (${Math.round(daysUntilExpiry)} days)`,
        evidence: { valid_until: data.valid_until, days_valid: Math.round(daysUntilExpiry) },
        confidence: 0.5,
      };
    }

    return null;
  }

  private async checkSupplierBehavior(
    supplier: SupplierProfile,
    data: any,
  ): Promise<FraudIndicator[]> {
    const indicators: FraudIndicator[] = [];

    // Check supplier's quote history
    const quoteCount = await this.quoteRepo.count({
      where: { supplier_profile_id: supplier.id },
    });

    // New supplier with high-value quote
    if (quoteCount < 5 && data.total_amount > 100000) {
      indicators.push({
        type: 'new_supplier_high_value',
        category: 'supplier',
        severity: 'medium',
        score: 65,
        description: `New supplier (${quoteCount} previous quotes) submitting high-value quote`,
        evidence: { supplier_id: supplier.id, previous_quotes: quoteCount, quote_value: data.total_amount },
        confidence: 0.7,
      });
    }

    // Check rejection rate
    const rejectedQuotes = await this.quoteRepo.count({
      where: { supplier_profile_id: supplier.id, status: 'rejected' },
    });

    if (quoteCount > 10 && rejectedQuotes / quoteCount > 0.5) {
      indicators.push({
        type: 'high_rejection_rate',
        category: 'supplier',
        severity: 'medium',
        score: 60,
        description: `Supplier has ${Math.round((rejectedQuotes / quoteCount) * 100)}% quote rejection rate`,
        evidence: { total_quotes: quoteCount, rejected_quotes: rejectedQuotes, rejection_rate: rejectedQuotes / quoteCount },
        confidence: 0.75,
      });
    }

    // Check for verification status
    if (supplier.verification_status !== 'verified') {
      indicators.push({
        type: 'unverified_supplier',
        category: 'supplier',
        severity: 'medium',
        score: 50,
        description: `Supplier verification status: ${supplier.verification_status}`,
        evidence: { supplier_id: supplier.id, verification_status: supplier.verification_status },
        confidence: 0.8,
      });
    }

    return indicators;
  }

  private checkDocumentMetadata(metadata: any): FraudIndicator[] {
    const indicators: FraudIndicator[] = [];

    // Check for PDF metadata anomalies
    if (metadata.creator_tool) {
      const suspiciousTools = ['pdfkit', 'itext', 'reportlab', 'fpdf', 'tcpdf', 'jspdf'];
      if (suspiciousTools.some((t) => metadata.creator_tool.toLowerCase().includes(t))) {
        indicators.push({
          type: 'programmatic_pdf_generation',
          category: 'document',
          severity: 'medium',
          score: 60,
          description: `PDF appears to be programmatically generated (${metadata.creator_tool})`,
          evidence: { creator_tool: metadata.creator_tool },
          confidence: 0.7,
        });
      }
    }

    // Check creation/modification dates
    if (metadata.creation_date && metadata.modification_date) {
      const created = new Date(metadata.creation_date);
      const modified = new Date(metadata.modification_date);
      if (modified < created) {
        indicators.push({
          type: 'date_inconsistency',
          category: 'document',
          severity: 'high',
          score: 80,
          description: 'Document modification date precedes creation date',
          evidence: { creation_date: metadata.creation_date, modification_date: metadata.modification_date },
          confidence: 0.9,
        });
      }
    }

    return indicators;
  }

  private async analyzeInvoice(
    invoiceId: string,
    documentData?: Record<string, any>,
    organizationId?: string,
  ): Promise<FraudIndicator[]> {
    const indicators: FraudIndicator[] = [];

    const invoice = await this.invoiceRepo.findOne({
      where: { id: invoiceId, ...(organizationId ? { organization_id: organizationId } : {}) },
    });

    if (!invoice && !documentData) return indicators;

    const data: Record<string, any> = documentData ?? (invoice as unknown as Record<string, any>);

    // 1. Invoice-PO matching
    if (data.purchase_order_id) {
      const poMatch = await this.checkInvoicePOMatch(data);
      if (poMatch) indicators.push(poMatch);
    }

    // 2. Duplicate invoice
    const duplicateInv = await this.checkDuplicateInvoice(data, organizationId);
    if (duplicateInv) indicators.push(duplicateInv);

    // 3. Amount anomalies
    const amountAnomaly = await this.checkInvoiceAmountAnomaly(data);
    if (amountAnomaly) indicators.push(amountAnomaly);

    // 4. Sequential invoice numbers (potential fabrication)
    const sequentialCheck = await this.checkSequentialInvoices(data);
    if (sequentialCheck) indicators.push(sequentialCheck);

    return indicators;
  }

  private async checkInvoicePOMatch(data: any): Promise<FraudIndicator | null> {
    // Would compare invoice line items with PO line items
    // Simplified implementation
    return null;
  }

  private async checkDuplicateInvoice(data: any, organizationId?: string): Promise<FraudIndicator | null> {
    const supplierId = data.supplier_id || data.vendor_id;
    if (!supplierId || !data.invoice_number) return null;

    const existing = await this.invoiceRepo.findOne({
      where: {
        vendor_id: supplierId,
        invoice_number: data.invoice_number,
        ...(organizationId ? { organization_id: organizationId } : {}),
      },
    });

    if (existing && existing.id !== data.id) {
      return {
        type: 'duplicate_invoice_number',
        category: 'document',
        severity: 'critical',
        score: 95,
        description: `Duplicate invoice number ${data.invoice_number} from same supplier`,
        evidence: {
          invoice_id: data.id,
          duplicate_invoice_id: existing.id,
          invoice_number: data.invoice_number,
          supplier_id: supplierId,
        },
        confidence: 0.99,
      };
    }

    return null;
  }

  private async checkInvoiceAmountAnomaly(data: any): Promise<FraudIndicator | null> {
    // Check if invoice amount matches PO amount
    if (data.purchase_order_id && data.total_amount) {
      const po = await this.poRepo.findOne({ where: { id: data.purchase_order_id } });
      if (po) {
        const poAmount = Number(po.total_amount || 0);
        const invAmount = Number(data.total_amount);
        const variance = Math.abs(invAmount - poAmount) / poAmount;

        if (variance > 0.1) {
          // More than 10% variance
          return {
            type: 'invoice_po_amount_mismatch',
            category: 'pricing',
            severity: variance > 0.25 ? 'high' : 'medium',
            score: Math.min(90, 50 + variance * 100),
            description: `Invoice amount (₹${invAmount}) differs from PO amount (₹${poAmount}) by ${Math.round(variance * 100)}%`,
            evidence: { invoice_amount: invAmount, po_amount: poAmount, variance_pct: Math.round(variance * 100) },
            confidence: 0.9,
          };
        }
      }
    }

    return null;
  }

  private async checkSequentialInvoices(data: any): Promise<FraudIndicator | null> {
    // Check for sequential invoice numbers from same supplier in short timeframe
    // Simplified
    return null;
  }

  private async analyzePO(
    poId: string,
    documentData?: Record<string, any>,
  ): Promise<FraudIndicator[]> {
    const indicators: FraudIndicator[] = [];
    // PO fraud analysis - simplified
    return indicators;
  }

  private async analyzePayment(
    paymentId: string,
    documentData?: Record<string, any>,
  ): Promise<FraudIndicator[]> {
    const indicators: FraudIndicator[] = [];
    // Payment fraud analysis - simplified
    return indicators;
  }

  private async analyzeSupplierProfile(
    supplierId: string,
    documentData?: Record<string, any>,
  ): Promise<FraudIndicator[]> {
    const indicators: FraudIndicator[] = [];

    const supplier = await this.supplierRepo.findOne({ where: { id: supplierId } });
    if (!supplier && !documentData) return indicators;

    const data: Record<string, any> = documentData ?? {
      address: [supplier?.city, supplier?.state, supplier?.country].filter(Boolean).join(', '),
      incorporation_date: supplier?.verification_details?.incorporation_date,
      phone: supplier?.verification_details?.phone,
      email: supplier?.verification_details?.email,
      website: supplier?.company_website,
    };

    // Check for shell company indicators
    const addressText = typeof data.address === 'string'
      ? data.address
      : data.address && typeof data.address === 'object'
        ? Object.values(data.address).filter(Boolean).join(', ')
        : '';
    if (addressText && this.isHighRiskAddress(addressText)) {
      indicators.push({
        type: 'high_risk_address',
        category: 'supplier',
        severity: 'high',
        score: 80,
        description: 'Supplier registered at high-risk address (virtual office, mail drop, etc.)',
        evidence: { address: addressText },
        confidence: 0.75,
      });
    }

    // Check for recently created company
    if (data.incorporation_date) {
      const ageDays = (Date.now() - new Date(data.incorporation_date).getTime()) / 86400000;
      if (ageDays < 90) {
        indicators.push({
          type: 'newly_incorporated',
          category: 'supplier',
          severity: 'medium',
          score: 50,
          description: `Company incorporated only ${Math.round(ageDays)} days ago`,
          evidence: { incorporation_date: data.incorporation_date, age_days: Math.round(ageDays) },
          confidence: 0.8,
        });
      }
    }

    // Check for missing contact information
    if (!data.phone && !data.email && !data.website) {
      indicators.push({
        type: 'missing_contact_info',
        category: 'supplier',
        severity: 'medium',
        score: 60,
        description: 'Supplier profile missing all contact information',
        evidence: { has_phone: !!data.phone, has_email: !!data.email, has_website: !!data.website },
        confidence: 0.85,
      });
    }

    return indicators;
  }

  private isHighRiskAddress(address: string): boolean {
    const highRiskKeywords = [
      'virtual office',
      'mail drop',
      'po box',
      'p.o. box',
      'c/o',
      'care of',
      'registered agent',
      'incorporation service',
    ];

    const lower = address.toLowerCase();
    return highRiskKeywords.some((kw) => lower.includes(kw));
  }

  private async crossDocumentAnalysis(request: FraudAnalysisRequest): Promise<FraudIndicator[]> {
    const indicators: FraudIndicator[] = [];

    // Check for same bank account across multiple suppliers
    if (request.document_data?.bank_account) {
      const sameAccount = await this.ds
        .createQueryBuilder()
        .from('supplier_profiles', 'sp')
        .where('sp.bank_account = :account', { account: request.document_data.bank_account })
        .andWhere('sp.id != :currentId', { currentId: request.document_id })
        .getCount();

      if (sameAccount > 0) {
        indicators.push({
          type: 'shared_bank_account',
          category: 'network',
          severity: 'critical',
          score: 95,
          description: `Bank account used by ${sameAccount} other supplier(s)`,
          evidence: { bank_account: request.document_data.bank_account, other_suppliers_count: sameAccount },
          confidence: 0.9,
        });
      }
    }

    // Check for same contact person across suppliers
    if (request.document_data?.contact_person) {
      const sameContact = await this.ds
        .createQueryBuilder()
        .from('supplier_profiles', 'sp')
        .where('sp.contact_person = :contact', { contact: request.document_data.contact_person })
        .andWhere('sp.id != :currentId', { currentId: request.document_id })
        .getCount();

      if (sameContact > 0) {
        indicators.push({
          type: 'shared_contact_person',
          category: 'network',
          severity: 'high',
          score: 80,
          description: `Contact person "${request.document_data.contact_person}" associated with ${sameContact} other supplier(s)`,
          evidence: { contact_person: request.document_data.contact_person, other_suppliers_count: sameContact },
          confidence: 0.85,
        });
      }
    }

    return indicators;
  }

  private async networkAnalysis(request: FraudAnalysisRequest): Promise<FraudIndicator[]> {
    const indicators: FraudIndicator[] = [];

    // Analyze supplier network for circular relationships
    // This would be more complex in production
    // Simplified for now

    return indicators;
  }

  private calculateRiskScore(indicators: FraudIndicator[]): number {
    if (indicators.length === 0) return 0;

    // Weighted scoring based on severity
    const severityWeights = {
      low: 1,
      medium: 2,
      high: 4,
      critical: 8,
    };

    const totalWeight = indicators.reduce((sum, i) => sum + severityWeights[i.severity], 0);
    const maxPossibleWeight = indicators.length * 8; // All critical

    // Also consider confidence
    const confidenceWeightedScore = indicators.reduce((sum, i) => {
      return sum + severityWeights[i.severity] * i.confidence;
    }, 0);

    const maxConfidenceWeight = indicators.reduce((sum, i) => sum + severityWeights[i.severity], 0);

    return Math.round((confidenceWeightedScore / maxConfidenceWeight) * 100);
  }

  private getRiskLevel(score: number): 'low' | 'medium' | 'high' | 'critical' {
    if (score >= 80) return 'critical';
    if (score >= 60) return 'high';
    if (score >= 30) return 'medium';
    return 'low';
  }

  private generateSummary(indicators: FraudIndicator[], riskLevel: string): string {
    if (indicators.length === 0) {
      return 'No fraud indicators detected. Document appears legitimate.';
    }

    const criticalCount = indicators.filter((i) => i.severity === 'critical').length;
    const highCount = indicators.filter((i) => i.severity === 'high').length;
    const mediumCount = indicators.filter((i) => i.severity === 'medium').length;
    const lowCount = indicators.filter((i) => i.severity === 'low').length;

    const parts = [];
    if (criticalCount) parts.push(`${criticalCount} critical`);
    if (highCount) parts.push(`${highCount} high`);
    if (mediumCount) parts.push(`${mediumCount} medium`);
    if (lowCount) parts.push(`${lowCount} low`);

    return `Fraud analysis: ${riskLevel.toUpperCase()} risk (${parts.join(', ')} indicators). ${indicators[0].description}.`;
  }

  private generateRecommendations(indicators: FraudIndicator[], riskLevel: string): string[] {
    const recommendations: string[] = [];

    if (riskLevel === 'critical') {
      recommendations.push('🚨 IMMEDIATE ACTION REQUIRED: Do not process this document. Escalate to security/compliance team immediately.');
      recommendations.push('Freeze any associated transactions and initiate investigation.');
    } else if (riskLevel === 'high') {
      recommendations.push('⚠️ HIGH RISK: Require manual review by procurement manager and finance before processing.');
      recommendations.push('Request additional verification from supplier (certifications, references, financials).');
    } else if (riskLevel === 'medium') {
      recommendations.push('🔍 MEDIUM RISK: Additional verification recommended. Cross-check with historical data and references.');
    } else {
      recommendations.push('✅ LOW RISK: Standard processing with routine checks.');
    }

    // Specific recommendations based on indicators
    const types = new Set(indicators.map((i) => i.type));

    if (types.has('duplicate_quote') || types.has('duplicate_invoice_number')) {
      recommendations.push('Check for duplicate submissions and confirm with supplier which is correct.');
    }

    if (types.has('price_outlier')) {
      recommendations.push('Request detailed price breakdown and benchmark against market rates.');
    }

    if (types.has('unusual_payment_terms')) {
      recommendations.push('Reject unusual payment terms. Insist on standard company payment terms.');
    }

    if (types.has('shared_bank_account') || types.has('shared_contact_person')) {
      recommendations.push('Investigate potential shell company or related-party relationships.');
    }

    if (types.has('unverified_supplier')) {
      recommendations.push('Complete supplier verification before proceeding.');
    }

    return recommendations;
  }

  async getSupplierRiskProfile(supplierId: string): Promise<SupplierRiskProfile> {
    const supplier = await this.supplierRepo.findOne({ where: { id: supplierId } });
    if (!supplier) throw new Error('Supplier not found');

    // Run fraud analysis on supplier profile
    const analysis = await this.analyzeDocument({
      document_type: 'supplier_profile',
      document_id: supplierId,
      organization_id: '', // Would be passed in
    });

    const riskFactors = analysis.indicators.map((i) => i.description);

    let recommendation: 'approve' | 'review' | 'reject' = 'approve';
    if (analysis.risk_level === 'critical' || analysis.risk_level === 'high') {
      recommendation = 'reject';
    } else if (analysis.risk_level === 'medium') {
      recommendation = 'review';
    }

    return {
      supplier_id: supplierId,
      overall_risk: analysis.risk_level === 'critical' ? 'high' : analysis.risk_level,
      risk_factors: riskFactors,
      historical_flags: analysis.indicators,
      recommendation,
    };
  }

  async batchAnalyzeDocuments(
    requests: FraudAnalysisRequest[],
  ): Promise<FraudAnalysisResult[]> {
    const results: FraudAnalysisResult[] = [];

    for (const request of requests) {
      try {
        const result = await this.analyzeDocument(request);
        results.push(result);
      } catch (error) {
        this.logger.error(`Batch analysis failed for ${request.document_type} ${request.document_id}:`, error);
        results.push({
          document_type: request.document_type,
          document_id: request.document_id,
          risk_score: 0,
          risk_level: 'low',
          indicators: [],
          summary: `Analysis failed: ${error.message}`,
          recommended_actions: ['Manual review required due to analysis error'],
          requires_manual_review: true,
        });
      }
    }

    return results;
  }
}
