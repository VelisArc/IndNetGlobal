import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { Quote, QuoteStatus, QuoteType } from '../entities/quote.entity';
import { QuoteLine, QuoteLineType } from '../entities/quote-line.entity';
import { QuoteTemplate } from '../entities/quote-template.entity';
import { CpqApproval, ApprovalStatus, ApprovalType } from '../entities/cpq-approval.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { PricingEngineService } from './pricing-engine.service';
import { ConfigurationEngineService } from './configuration-engine.service';
import { ApprovalWorkflowService } from './approval-workflow.service';
import { DocumentModule } from '../../document/document.module';
import { NotificationsModule } from '../../notifications/notifications.module';

export interface CreateQuoteInput {
  organizationId: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  billingAddress?: Record<string, any>;
  shippingAddress?: Record<string, any>;
  contactPersonId?: string;
  validFrom: Date;
  validUntil: Date;
  currency?: string;
  exchangeRate?: number;
  type?: QuoteType;
  templateId?: string;
  opportunityId?: string;
  salesRepId?: string;
  lines: Array<{
    productId?: string;
    productSku?: string;
    productName: string;
    description?: string;
    quantity: number;
    unitOfMeasure: string;
    listPrice: number;
    costPrice?: number;
    discountPercentage?: number;
    discountAmount?: number;
    taxRate?: number;
    configurationId?: string;
    configurationData?: Record<string, any>;
    isOptional?: boolean;
    isRecurring?: boolean;
    recurrenceInterval?: string;
    recurrenceCount?: number;
    startDate?: Date;
    endDate?: Date;
  }>;
  termsAndConditions?: string;
  notes?: string;
  internalNotes?: string;
  tags?: string[];
}

export interface QuoteGenerationResult {
  quote: Quote;
  pricingResult: any;
  approvalsRequired: CpqApproval[];
  warnings: string[];
}

export interface QuoteDocumentData {
  quote: Quote;
  lines: QuoteLine[];
  organization: Organization;
  salesRep?: User;
  template?: QuoteTemplate;
}

@Injectable()
export class QuoteGenerationService {
  private readonly logger = new Logger(QuoteGenerationService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(QuoteLine)
    private readonly quoteLineRepo: Repository<QuoteLine>,
    @InjectRepository(QuoteTemplate)
    private readonly templateRepo: Repository<QuoteTemplate>,
    @InjectRepository(CpqApproval)
    private readonly approvalRepo: Repository<CpqApproval>,
    private readonly pricingEngine: PricingEngineService,
    private readonly configEngine: ConfigurationEngineService,
    private readonly approvalWorkflow: ApprovalWorkflowService,
  ) {}

  async createQuote(input: CreateQuoteInput, userId: string): Promise<QuoteGenerationResult> {
    return this.ds.transaction(async (manager) => {
      const quoteRepo = manager.getRepository(Quote);
      const lineRepo = manager.getRepository(QuoteLine);
      const approvalRepo = manager.getRepository(CpqApproval);

      // Generate quote number
      const quoteNumber = await this.generateQuoteNumber(input.organizationId, manager);

      // Prepare line inputs for pricing
      const lineInputs = input.lines.map((line, index) => ({
        productId: line.productId,
        productSku: line.productSku,
        productName: line.productName,
        productCategory: undefined, // Would fetch from product
        quantity: line.quantity,
        unitOfMeasure: line.unitOfMeasure,
        listPrice: line.listPrice,
        costPrice: line.costPrice,
        configurationId: line.configurationId,
        configurationData: line.configurationData,
      }));

      // Calculate pricing
      const pricingContext = {
        organizationId: input.organizationId,
        customerId: input.customerId,
        currency: input.currency || 'INR',
        exchangeRate: input.exchangeRate || 1,
        date: new Date(),
      };

      const pricingResult = await this.pricingEngine.calculateQuotePrice(lineInputs, pricingContext);

      // Create quote
      const quote = quoteRepo.create({
        organization_id: input.organizationId,
        quote_number: quoteNumber,
        revision_number: 1,
        type: input.type || QuoteType.STANDARD,
        status: QuoteStatus.DRAFT,
        customer_id: input.customerId,
        customer_name: input.customerName,
        customer_email: input.customerEmail,
        customer_phone: input.customerPhone,
        billing_address: input.billingAddress,
        shipping_address: input.shippingAddress,
        contact_person_id: input.contactPersonId,
        valid_from: input.validFrom,
        valid_until: input.validUntil,
        currency: input.currency || 'INR',
        exchange_rate: input.exchangeRate || 1,
        subtotal: pricingResult.subtotal,
        discount_amount: pricingResult.totalDiscount,
        tax_amount: pricingResult.totalTax,
        shipping_amount: pricingResult.totalShipping,
        total_amount: pricingResult.totalAmount,
        margin_amount: pricingResult.totalMargin,
        margin_percentage: pricingResult.totalMarginPercentage,
        terms_and_conditions: input.termsAndConditions,
        notes: input.notes,
        internal_notes: input.internalNotes,
        template_id: input.templateId,
        opportunity_id: input.opportunityId,
        sales_rep_id: input.salesRepId || userId,
        tags: input.tags,
        metadata: {
          pricing_result: pricingResult,
          created_by: userId,
        },
      });

      const savedQuote = await quoteRepo.save(quote);

      // Create quote lines
      const savedLines: QuoteLine[] = [];
      for (let i = 0; i < input.lines.length; i++) {
        const lineInput = input.lines[i];
        const linePricing = pricingResult.lineResults.get(lineInput.productId || lineInput.productSku || `line_${i}`);

        const line = lineRepo.create({
          quote_id: savedQuote.id,
          line_number: i + 1,
          type: lineInput.configurationId ? QuoteLineType.BUNDLE : QuoteLineType.PRODUCT,
          product_id: lineInput.productId,
          product_sku: lineInput.productSku,
          product_name: lineInput.productName,
          description: lineInput.description,
          quantity: lineInput.quantity,
          unit_of_measure: lineInput.unitOfMeasure,
          list_price: lineInput.listPrice,
          unit_price: linePricing?.netUnitPrice || lineInput.listPrice,
          discount_type: lineInput.discountPercentage ? 'percentage' : 'fixed',
          discount_value: lineInput.discountPercentage || lineInput.discountAmount || 0,
          discount_amount: linePricing?.discountAmount * lineInput.quantity || 0,
          net_unit_price: linePricing?.netUnitPrice || lineInput.listPrice,
          line_subtotal: linePricing?.lineSubtotal || lineInput.listPrice * lineInput.quantity,
          tax_rate: lineInput.taxRate || linePricing?.taxRate || 0,
          tax_amount: linePricing?.taxAmount || 0,
          line_total: linePricing?.lineTotal || lineInput.listPrice * lineInput.quantity,
          cost_price: lineInput.costPrice,
          margin_amount: linePricing?.marginAmount || 0,
          margin_percentage: linePricing?.marginPercentage || 0,
          configuration_id: lineInput.configurationId,
          configuration_data: lineInput.configurationData,
          is_optional: lineInput.isOptional || false,
          is_recurring: lineInput.isRecurring || false,
          recurrence_interval: lineInput.recurrenceInterval,
          recurrence_count: lineInput.recurrenceCount,
          start_date: lineInput.startDate,
          end_date: lineInput.endDate,
          metadata: {
            pricing_details: linePricing,
          },
        });

        savedLines.push(await lineRepo.save(line));
      }

      // Check for required approvals
      const approvalsRequired = await this.checkAndCreateApprovals(savedQuote, savedLines, pricingResult, manager);

      // Update template usage count
      if (input.templateId) {
        await manager.getRepository(QuoteTemplate).increment({ id: input.templateId }, 'usage_count', 1);
      }

      return {
        quote: savedQuote,
        pricingResult,
        approvalsRequired,
        warnings: pricingResult.appliedRules.length > 0 ? ['Pricing rules applied'] : [],
      };
    });
  }

  async createQuoteFromTemplate(templateId: string, input: Partial<CreateQuoteInput>, userId: string): Promise<QuoteGenerationResult> {
    const template = await this.templateRepo.findOne({ where: { id: templateId } });
    if (!template) {
      throw new Error('Template not found');
    }

    const templateData = template.template_data as any;
    const mergedInput: CreateQuoteInput = {
      organizationId: input.organizationId!,
      customerId: input.customerId!,
      customerName: input.customerName!,
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone,
      billingAddress: input.billingAddress,
      shippingAddress: input.shippingAddress,
      contactPersonId: input.contactPersonId,
      validFrom: input.validFrom || new Date(),
      validUntil: input.validUntil || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      currency: input.currency || 'INR',
      exchangeRate: input.exchangeRate || 1,
      type: input.type || QuoteType.STANDARD,
      templateId,
      opportunityId: input.opportunityId,
      salesRepId: input.salesRepId,
      lines: input.lines || templateData.default_line_items || [],
      termsAndConditions: input.termsAndConditions || templateData.terms_and_conditions,
      notes: input.notes,
      internalNotes: input.internalNotes,
      tags: input.tags,
    };

    return this.createQuote(mergedInput, userId);
  }

  async reviseQuote(quoteId: string, input: Partial<CreateQuoteInput>, userId: string): Promise<QuoteGenerationResult> {
    const originalQuote = await this.quoteRepo.findOne({
      where: { id: quoteId },
      relations: ['lines'],
    });

    if (!originalQuote) {
      throw new Error('Quote not found');
    }

    if (originalQuote.status === QuoteStatus.ACCEPTED || originalQuote.status === QuoteStatus.CONVERTED) {
      throw new Error('Cannot revise accepted or converted quote');
    }

    // Create new revision
    const revisionInput: CreateQuoteInput = {
      organizationId: originalQuote.organization_id,
      customerId: originalQuote.customer_id,
      customerName: originalQuote.customer_name,
      customerEmail: originalQuote.customer_email,
      customerPhone: originalQuote.customer_phone,
      billingAddress: originalQuote.billing_address as any,
      shippingAddress: originalQuote.shipping_address as any,
      contactPersonId: originalQuote.contact_person_id,
      validFrom: input.validFrom || originalQuote.valid_from,
      validUntil: input.validUntil || originalQuote.valid_until,
      currency: input.currency || originalQuote.currency,
      exchangeRate: input.exchangeRate || originalQuote.exchange_rate,
      type: originalQuote.type,
      templateId: originalQuote.template_id,
      opportunityId: originalQuote.opportunity_id,
      salesRepId: input.salesRepId || originalQuote.sales_rep_id,
      lines: input.lines || originalQuote.lines.map((l) => ({
        productId: l.product_id,
        productSku: l.product_sku,
        productName: l.product_name,
        description: l.description,
        quantity: l.quantity,
        unitOfMeasure: l.unit_of_measure,
        listPrice: l.list_price,
        costPrice: l.cost_price,
        discountPercentage: l.discount_type === 'percentage' ? l.discount_value : undefined,
        discountAmount: l.discount_type === 'fixed' ? l.discount_value : undefined,
        taxRate: l.tax_rate,
        configurationId: l.configuration_id,
        configurationData: l.configuration_data as any,
        isOptional: l.is_optional,
        isRecurring: l.is_recurring,
        recurrenceInterval: l.recurrence_interval,
        recurrenceCount: l.recurrence_count,
        startDate: l.start_date,
        endDate: l.end_date,
      })),
      termsAndConditions: input.termsAndConditions || originalQuote.terms_and_conditions,
      notes: input.notes || originalQuote.notes,
      internalNotes: input.internalNotes || originalQuote.internal_notes,
      tags: input.tags || originalQuote.tags,
    };

    const result = await this.createQuote(revisionInput, userId);

    // Link to parent quote
    result.quote.parent_quote_id = originalQuote.id;
    result.quote.revision_number = originalQuote.revision_number + 1;
    await this.quoteRepo.save(result.quote);

    // Mark original as superseded
    originalQuote.status = QuoteStatus.ARCHIVED;
    await this.quoteRepo.save(originalQuote);

    return result;
  }

  async sendQuote(quoteId: string, userId: string): Promise<Quote> {
    const quote = await this.quoteRepo.findOne({
      where: { id: quoteId },
      relations: ['lines', 'approvals'],
    });

    if (!quote) {
      throw new Error('Quote not found');
    }

    // Check if all required approvals are obtained
    const pendingApprovals = quote.approvals?.filter((a) => a.status === ApprovalStatus.PENDING) || [];
    if (pendingApprovals.length > 0) {
      throw new Error('Cannot send quote with pending approvals');
    }

    // Generate document
    await this.generateQuoteDocument(quote);

    // Update status
    quote.status = QuoteStatus.SENT;
    quote.sent_at = new Date();
    await this.quoteRepo.save(quote);

    // Send notifications
    await this.sendQuoteNotification(quote, 'sent');

    return quote;
  }

  async acceptQuote(quoteId: string, acceptedBy: string, acceptanceData?: { notes?: string; purchaseOrderNumber?: string }): Promise<Quote> {
    const quote = await this.quoteRepo.findOne({ where: { id: quoteId } });
    if (!quote) {
      throw new Error('Quote not found');
    }

    if (quote.status !== QuoteStatus.SENT && quote.status !== QuoteStatus.APPROVED) {
      throw new Error('Quote cannot be accepted in current status');
    }

    if (new Date() > quote.valid_until) {
      throw new Error('Quote has expired');
    }

    quote.status = QuoteStatus.ACCEPTED;
    quote.accepted_at = new Date();
    quote.metadata = {
      ...quote.metadata,
      accepted_by: acceptedBy,
      acceptance_notes: acceptanceData?.notes,
      purchase_order_number: acceptanceData?.purchaseOrderNumber,
    };
    await this.quoteRepo.save(quote);

    await this.sendQuoteNotification(quote, 'accepted');

    return quote;
  }

  async rejectQuote(quoteId: string, rejectedBy: string, reason: string): Promise<Quote> {
    const quote = await this.quoteRepo.findOne({ where: { id: quoteId } });
    if (!quote) {
      throw new Error('Quote not found');
    }

    quote.status = QuoteStatus.REJECTED;
    quote.rejected_at = new Date();
    quote.rejection_reason = reason;
    quote.metadata = {
      ...quote.metadata,
      rejected_by: rejectedBy,
      rejection_reason: reason,
    };
    await this.quoteRepo.save(quote);

    await this.sendQuoteNotification(quote, 'rejected');

    return quote;
  }

  async convertToOrder(quoteId: string, orderData: any): Promise<{ quote: Quote; orderId: string }> {
    const quote = await this.quoteRepo.findOne({ where: { id: quoteId } });
    if (!quote) {
      throw new Error('Quote not found');
    }

    if (quote.status !== QuoteStatus.ACCEPTED) {
      throw new Error('Only accepted quotes can be converted to orders');
    }

    // Create order (would integrate with procurement/order module)
    // const order = await this.orderService.createFromQuote(quote, orderData);

    quote.status = QuoteStatus.CONVERTED;
    quote.converted_to_order_id = orderData.orderId || `order_${Date.now()}`;
    quote.conversion_date = new Date();
    await this.quoteRepo.save(quote);

    return { quote, orderId: quote.converted_to_order_id };
  }

  async getQuote(quoteId: string): Promise<Quote | null> {
    return this.quoteRepo.findOne({
      where: { id: quoteId },
      relations: ['lines', 'approvals', 'organization', 'sales_rep'],
    });
  }

  async listQuotes(organizationId: string, filters: {
    status?: QuoteStatus;
    customerId?: string;
    salesRepId?: string;
    dateFrom?: Date;
    dateTo?: Date;
    page?: number;
    limit?: number;
  }): Promise<{ quotes: Quote[]; total: number }> {
    const query = this.quoteRepo.createQueryBuilder('quote')
      .where('quote.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('quote.lines', 'lines')
      .leftJoinAndSelect('quote.approvals', 'approvals')
      .orderBy('quote.created_at', 'DESC');

    if (filters.status) query.andWhere('quote.status = :status', { status: filters.status });
    if (filters.customerId) query.andWhere('quote.customer_id = :customerId', { customerId: filters.customerId });
    if (filters.salesRepId) query.andWhere('quote.sales_rep_id = :salesRepId', { salesRepId: filters.salesRepId });
    if (filters.dateFrom) query.andWhere('quote.created_at >= :dateFrom', { dateFrom: filters.dateFrom });
    if (filters.dateTo) query.andWhere('quote.created_at <= :dateTo', { dateTo: filters.dateTo });

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [quotes, total] = await query.getManyAndCount();
    return { quotes, total };
  }

  async generateQuoteDocument(quote: Quote): Promise<string> {
    // Generate PDF/document for quote
    // This would integrate with the document module
    const documentId = `quote_doc_${quote.id}_${Date.now()}`;
    this.logger.log(`Generated document ${documentId} for quote ${quote.quote_number}`);
    return documentId;
  }

  private async generateQuoteNumber(organizationId: string, manager: any): Promise<string> {
    const prefix = 'QT';
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');

    const lastQuote = await manager.getRepository(Quote)
      .createQueryBuilder('quote')
      .where('quote.organization_id = :orgId', { orgId: organizationId })
      .andWhere('quote.quote_number LIKE :pattern', { pattern: `${prefix}-${year}${month}%` })
      .orderBy('quote.quote_number', 'DESC')
      .getOne();

    let sequence = 1;
    if (lastQuote) {
      const lastSeq = parseInt(lastQuote.quote_number.split('-').pop() || '0', 10);
      sequence = lastSeq + 1;
    }

    return `${prefix}-${year}${month}-${String(sequence).padStart(4, '0')}`;
  }

  private async checkAndCreateApprovals(
    quote: Quote,
    lines: QuoteLine[],
    pricingResult: any,
    manager: any,
  ): Promise<CpqApproval[]> {
    const approvals: CpqApproval[] = [];
    const approvalRepo = manager.getRepository(CpqApproval);

    // Check discount approvals
    const maxDiscountPct = Math.max(...lines.map((l) => l.discount_type === 'percentage' ? l.discount_value : 0));
    if (maxDiscountPct > 20) { // Threshold - would be configurable
      const approval = approvalRepo.create({
        organization_id: quote.organization_id,
        quote_id: quote.id,
        approval_number: `APR-${quote.quote_number}-${approvals.length + 1}`,
        type: ApprovalType.DISCOUNT,
        status: ApprovalStatus.PENDING,
        title: `Discount approval required (${maxDiscountPct}%)`,
        description: `Quote contains discount of ${maxDiscountPct}% which exceeds the 20% threshold`,
        requested_by_id: quote.sales_rep_id,
        approval_level: 1,
        max_approval_level: 2,
        request_data: {
          current_value: 0,
          proposed_value: maxDiscountPct,
          difference: maxDiscountPct,
          impact_analysis: {
            margin_impact: -pricingResult.totalMargin,
            revenue_impact: -pricingResult.totalDiscount,
            compliance_risk: maxDiscountPct > 30 ? 'high' : 'medium',
          },
        },
        due_date: new Date(Date.now() + 48 * 60 * 60 * 1000), // 48 hours
      });
      approvals.push(await approvalRepo.save(approval));
    }

    // Check margin approvals
    if (pricingResult.totalMarginPercentage < 10) { // Below 10% margin
      const approval = approvalRepo.create({
        organization_id: quote.organization_id,
        quote_id: quote.id,
        approval_number: `APR-${quote.quote_number}-${approvals.length + 1}`,
        type: ApprovalType.PRICING,
        status: ApprovalStatus.PENDING,
        title: `Low margin approval required (${pricingResult.totalMarginPercentage.toFixed(1)}%)`,
        description: `Quote margin is below the 10% threshold`,
        requested_by_id: quote.sales_rep_id,
        approval_level: 1,
        max_approval_level: 2,
        request_data: {
          current_value: 10,
          proposed_value: pricingResult.totalMarginPercentage,
          difference: 10 - pricingResult.totalMarginPercentage,
          impact_analysis: {
            margin_impact: pricingResult.totalMargin,
            revenue_impact: pricingResult.totalAmount,
            compliance_risk: 'medium',
          },
        },
        due_date: new Date(Date.now() + 48 * 60 * 60 * 1000),
      });
      approvals.push(await approvalRepo.save(approval));
    }

    // Check terms approvals
    if (quote.terms_and_conditions && quote.terms_and_conditions.length > 5000) {
      const approval = approvalRepo.create({
        organization_id: quote.organization_id,
        quote_id: quote.id,
        approval_number: `APR-${quote.quote_number}-${approvals.length + 1}`,
        type: ApprovalType.TERMS,
        status: ApprovalStatus.PENDING,
        title: 'Custom terms and conditions review required',
        description: 'Quote contains extensive custom terms that require legal review',
        requested_by_id: quote.sales_rep_id,
        approval_level: 1,
        max_approval_level: 1,
        request_data: {
          justification: 'Custom terms exceed standard template',
        },
        due_date: new Date(Date.now() + 72 * 60 * 60 * 1000),
      });
      approvals.push(await approvalRepo.save(approval));
    }

    // Create approval workflow if needed
    if (approvals.length > 0) {
      await this.approvalWorkflow.initiateWorkflow(quote.id, approvals.map((a) => a.id));
    }

    return approvals;
  }

  private async sendQuoteNotification(quote: Quote, event: 'sent' | 'accepted' | 'rejected'): Promise<void> {
    // Integrate with notifications module
    this.logger.log(`Quote ${quote.quote_number} ${event} notification sent`);
  }
}