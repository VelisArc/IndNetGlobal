import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { CpqDiscount, DiscountType, DiscountStatus, DiscountScope } from '../entities/cpq-discount.entity';
import { Quote } from '../entities/quote.entity';
import { QuoteLine } from '../entities/quote-line.entity';
import { PricingEngineService } from './pricing-engine.service';
import { ApprovalWorkflowService } from './approval-workflow.service';

export interface DiscountApplicationResult {
  applied: boolean;
  discountId?: string;
  discountCode?: string;
  amount: number;
  message: string;
}

export interface BulkDiscountApplicationResult {
  totalDiscount: number;
  appliedDiscounts: Array<{
    discountId: string;
    discountCode: string;
    lineId: string;
    amount: number;
  }>;
  failedApplications: Array<{
    discountId: string;
    lineId: string;
    reason: string;
  }>;
}

@Injectable()
export class DiscountManagementService {
  private readonly logger = new Logger(DiscountManagementService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(CpqDiscount)
    private readonly discountRepo: Repository<CpqDiscount>,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(QuoteLine)
    private readonly quoteLineRepo: Repository<QuoteLine>,
    private readonly pricingEngine: PricingEngineService,
    private readonly approvalWorkflow: ApprovalWorkflowService,
  ) {}

  async createDiscount(data: Partial<CpqDiscount>, userId: string): Promise<CpqDiscount> {
    const discount = this.discountRepo.create({
      ...data,
      created_by_id: userId,
      status: data.requires_approval ? DiscountStatus.PENDING_APPROVAL : DiscountStatus.ACTIVE,
    });

    const saved = await this.discountRepo.save(discount);

    if (data.requires_approval) {
      // Create approval workflow
      await this.createDiscountApproval(saved, userId);
    }

    return saved;
  }

  async updateDiscount(id: string, data: Partial<CpqDiscount>, userId: string): Promise<CpqDiscount | null> {
    const discount = await this.discountRepo.findOne({ where: { id } });
    if (!discount) return null;

    // If status is being changed to active and requires approval, create approval
    if (data.status === DiscountStatus.ACTIVE && discount.status === DiscountStatus.PENDING_APPROVAL) {
      await this.createDiscountApproval(discount, userId);
    }

    Object.assign(discount, data);
    return this.discountRepo.save(discount);
  }

  async approveDiscount(discountId: string, approverId: string, comments?: string): Promise<CpqDiscount> {
    const discount = await this.discountRepo.findOne({ where: { id: discountId } });
    if (!discount) throw new Error('Discount not found');

    discount.status = DiscountStatus.APPROVED;
    discount.approved_by_id = approverId;
    discount.approved_at = new Date();
    discount.metadata = {
      ...discount.metadata,
      approval_comments: comments,
    };
    return this.discountRepo.save(discount);
  }

  async rejectDiscount(discountId: string, approverId: string, reason: string): Promise<CpqDiscount> {
    const discount = await this.discountRepo.findOne({ where: { id: discountId } });
    if (!discount) throw new Error('Discount not found');

    discount.status = DiscountStatus.REJECTED;
    discount.metadata = {
      ...discount.metadata,
      rejection_reason: reason,
      rejected_by: approverId,
      rejected_at: new Date(),
    };
    return this.discountRepo.save(discount);
  }

  async applyDiscountToQuote(quoteId: string, discountCode: string, userId: string): Promise<DiscountApplicationResult> {
    const quote = await this.quoteRepo.findOne({
      where: { id: quoteId },
      relations: ['lines'],
    });
    if (!quote) throw new Error('Quote not found');

    const discount = await this.discountRepo.findOne({
      where: { discount_code: discountCode, organization_id: quote.organization_id },
    });
    if (!discount) {
      return { applied: false, amount: 0, message: 'Invalid discount code' };
    }

    // Validate discount
    const validation = await this.validateDiscountForQuote(discount, quote);
    if (!validation.valid) {
      return { applied: false, amount: 0, message: validation.message };
    }

    // Check if requires approval
    if (discount.requires_approval && discount.status !== DiscountStatus.APPROVED) {
      return { applied: false, amount: 0, message: 'Discount requires approval before use' };
    }

    return this.ds.transaction(async (manager) => {
      const quoteRepo = manager.getRepository(Quote);
      const quoteLineRepo = manager.getRepository(QuoteLine);
      const discountRepo = manager.getRepository(CpqDiscount);

      let totalDiscount = 0;

      for (const line of quote.lines) {
        const result = await this.applyDiscountToLine(line, discount, quote, manager);
        totalDiscount += result.amount;
      }

      // Update quote totals
      quote.discount_amount = Number(quote.discount_amount) + totalDiscount;
      quote.total_amount = Number(quote.subtotal) - Number(quote.discount_amount) + Number(quote.tax_amount) + Number(quote.shipping_amount);
      quote.margin_amount = Number(quote.margin_amount) - totalDiscount;
      quote.margin_percentage = quote.subtotal > 0 ? (Number(quote.margin_amount) / Number(quote.subtotal)) * 100 : 0;
      quote.metadata = {
        ...quote.metadata,
        applied_discounts: [
          ...(quote.metadata?.applied_discounts || []),
          { discountId: discount.id, discountCode: discount.discount_code, amount: totalDiscount, appliedBy: userId, appliedAt: new Date() },
        ],
      };
      await quoteRepo.save(quote);

      // Update discount usage
      discount.usage_count += 1;
      await discountRepo.save(discount);

      return {
        applied: true,
        discountId: discount.id,
        discountCode: discount.discount_code,
        amount: totalDiscount,
        message: `Discount ${discount.discount_code} applied successfully`,
      };
    });
  }

  async applyDiscountToLine(line: QuoteLine, discount: CpqDiscount, quote: Quote, manager: any): Promise<{ amount: number }> {
    const quoteLineRepo = manager.getRepository(QuoteLine);

    // Check if discount applies to this line
    if (!this.discountAppliesToLine(discount, line)) {
      return { amount: 0 };
    }

    // Check stackable rules
    const existingDiscounts = line.metadata?.applied_discounts || [];
    if (!discount.stackable_with?.length && existingDiscounts.length > 0) {
      return { amount: 0 };
    }
    if (discount.stackable_with?.length && existingDiscounts.some((d: any) => !discount.stackable_with.includes(d.discountId))) {
      return { amount: 0 };
    }

    // Calculate discount
    const unitPrice = line.net_unit_price || line.unit_price;
    let discountAmount = 0;
    let newUnitPrice = unitPrice;

    if (discount.discount_type === 'percentage' && discount.discount_percentage) {
      discountAmount = unitPrice * (discount.discount_percentage / 100) * line.quantity;
      newUnitPrice = unitPrice * (1 - discount.discount_percentage / 100);
    } else if (discount.discount_type === 'fixed' && discount.discount_amount) {
      discountAmount = Math.min(discount.discount_amount, unitPrice * line.quantity);
      newUnitPrice = Math.max(0, unitPrice - discount.discount_amount / line.quantity);
    }

    // Apply maximum limits
    if (discount.maximum_discount_amount && discountAmount > discount.maximum_discount_amount) {
      discountAmount = discount.maximum_discount_amount;
      newUnitPrice = Math.max(0, unitPrice - discount.maximum_discount_amount / line.quantity);
    }
    if (discount.maximum_discount_percentage && discount.discount_percentage && discount.discount_percentage > discount.maximum_discount_percentage) {
      discountAmount = unitPrice * (discount.maximum_discount_percentage / 100) * line.quantity;
      newUnitPrice = unitPrice * (1 - discount.maximum_discount_percentage / 100);
    }

    // Update line
    line.discount_amount = Number(line.discount_amount) + discountAmount;
    line.net_unit_price = newUnitPrice;
    line.line_subtotal = newUnitPrice * line.quantity;
    line.line_total = line.line_subtotal + line.tax_amount;
    line.margin_amount = line.cost_price ? (newUnitPrice - line.cost_price) * line.quantity : 0;
    line.margin_percentage = newUnitPrice > 0 && line.cost_price ? ((newUnitPrice - line.cost_price) / newUnitPrice) * 100 : 0;
    line.metadata = {
      ...line.metadata,
      applied_discounts: [
        ...(line.metadata?.applied_discounts || []),
        { discountId: discount.id, discountCode: discount.discount_code, amount: discountAmount },
      ],
    };
    await quoteLineRepo.save(line);

    return { amount: discountAmount };
  }

  async applyBestDiscounts(quoteId: string, userId: string): Promise<BulkDiscountApplicationResult> {
    const quote = await this.quoteRepo.findOne({
      where: { id: quoteId },
      relations: ['lines'],
    });
    if (!quote) throw new Error('Quote not found');

    const discounts = await this.discountRepo.find({
      where: {
        organization_id: quote.organization_id,
        status: In([DiscountStatus.ACTIVE, DiscountStatus.APPROVED]),
      },
      order: { priority: 'ASC' },
    });

    const result: BulkDiscountApplicationResult = {
      totalDiscount: 0,
      appliedDiscounts: [],
      failedApplications: [],
    };

    for (const line of quote.lines) {
      const applicableDiscounts = discounts.filter((d) => this.discountAppliesToLine(d, line));

      for (const discount of applicableDiscounts) {
        // Check if already applied
        const alreadyApplied = line.metadata?.applied_discounts?.some((d: any) => d.discountId === discount.id);
        if (alreadyApplied) continue;

        // Check stackable
        const existingDiscounts = line.metadata?.applied_discounts || [];
        if (!discount.stackable_with?.length && existingDiscounts.length > 0) continue;
        if (discount.stackable_with?.length && existingDiscounts.some((d: any) => !discount.stackable_with.includes(d.discountId))) continue;

        // Apply
        const application = await this.ds.transaction(async (manager) => {
          return this.applyDiscountToLine(line, discount, quote, manager);
        });

        if (application.amount > 0) {
          result.totalDiscount += application.amount;
          result.appliedDiscounts.push({
            discountId: discount.id,
            discountCode: discount.discount_code,
            lineId: line.id,
            amount: application.amount,
          });
        } else {
          result.failedApplications.push({
            discountId: discount.id,
            lineId: line.id,
            reason: 'Discount not applicable or stackable rules violated',
          });
        }
      }
    }

    // Update quote totals
    quote.discount_amount = Number(quote.discount_amount) + result.totalDiscount;
    quote.total_amount = Number(quote.subtotal) - Number(quote.discount_amount) + Number(quote.tax_amount) + Number(quote.shipping_amount);
    await this.quoteRepo.save(quote);

    return result;
  }

  async removeDiscountFromQuote(quoteId: string, discountId: string): Promise<void> {
    const quote = await this.quoteRepo.findOne({
      where: { id: quoteId },
      relations: ['lines'],
    });
    if (!quote) throw new Error('Quote not found');

    let totalRemoved = 0;

    for (const line of quote.lines) {
      const appliedDiscounts = line.metadata?.applied_discounts || [];
      const discountIndex = appliedDiscounts.findIndex((d: any) => d.discountId === discountId);

      if (discountIndex >= 0) {
        const removed = appliedDiscounts[discountIndex];
        totalRemoved += removed.amount;

        // Recalculate line without this discount
        appliedDiscounts.splice(discountIndex, 1);
        line.discount_amount = Math.max(0, Number(line.discount_amount) - removed.amount);
        line.net_unit_price = line.unit_price - line.discount_amount / line.quantity;
        line.line_subtotal = line.net_unit_price * line.quantity;
        line.line_total = line.line_subtotal + line.tax_amount;
        line.margin_amount = line.cost_price ? (line.net_unit_price - line.cost_price) * line.quantity : 0;
        line.margin_percentage = line.net_unit_price > 0 && line.cost_price ? ((line.net_unit_price - line.cost_price) / line.net_unit_price) * 100 : 0;
        line.metadata = { ...line.metadata, applied_discounts: appliedDiscounts };
        await this.quoteLineRepo.save(line);
      }
    }

    quote.discount_amount = Math.max(0, Number(quote.discount_amount) - totalRemoved);
    quote.total_amount = Number(quote.subtotal) - Number(quote.discount_amount) + Number(quote.tax_amount) + Number(quote.shipping_amount);
    quote.margin_amount = Number(quote.margin_amount) + totalRemoved;
    quote.margin_percentage = quote.subtotal > 0 ? (Number(quote.margin_amount) / Number(quote.subtotal)) * 100 : 0;
    quote.metadata = {
      ...quote.metadata,
      applied_discounts: (quote.metadata?.applied_discounts || []).filter((d: any) => d.discountId !== discountId),
    };
    await this.quoteRepo.save(quote);

    // Decrement discount usage
    await this.discountRepo.decrement({ id: discountId }, 'usage_count', 1);
  }

  async getActiveDiscounts(organizationId: string, context?: {
    customerId?: string;
    productId?: string;
    categoryId?: string;
    region?: string;
  }): Promise<CpqDiscount[]> {
    const query = this.discountRepo
      .createQueryBuilder('discount')
      .where('discount.organization_id = :orgId', { orgId: organizationId })
      .andWhere('discount.status IN (:...statuses)', { statuses: [DiscountStatus.ACTIVE, DiscountStatus.APPROVED] })
      .andWhere('discount.valid_from <= NOW()')
      .andWhere('(discount.valid_until IS NULL OR discount.valid_until >= NOW())')
      .andWhere('(discount.usage_limit IS NULL OR discount.usage_count < discount.usage_limit)')
      .orderBy('discount.priority', 'ASC');

    if (context?.customerId) {
      query.andWhere(
        `(discount.scope = '${DiscountScope.GLOBAL}' OR (discount.scope = '${DiscountScope.CUSTOMER}' AND discount.scope_value = :customerId))`,
        { customerId: context.customerId },
      );
    }
    if (context?.productId) {
      query.andWhere(
        `(discount.scope = '${DiscountScope.GLOBAL}' OR (discount.scope = '${DiscountScope.PRODUCT}' AND discount.scope_value = :productId))`,
        { productId: context.productId },
      );
    }
    if (context?.categoryId) {
      query.andWhere(
        `(discount.scope = '${DiscountScope.GLOBAL}' OR (discount.scope = '${DiscountScope.PRODUCT_CATEGORY}' AND discount.scope_value = :categoryId))`,
        { categoryId: context.categoryId },
      );
    }
    if (context?.region) {
      query.andWhere(
        `(discount.scope = '${DiscountScope.GLOBAL}' OR (discount.scope = '${DiscountScope.REGION}' AND discount.scope_value = :region))`,
        { region: context.region },
      );
    }

    return query.getMany();
  }

  async getDiscountAnalytics(organizationId: string, dateFrom: Date, dateTo: Date): Promise<any> {
    const discounts = await this.discountRepo.find({
      where: {
        organization_id: organizationId,
        created_at: In([dateFrom, dateTo]), // This needs fixing - using Between
      },
    });

    const totalDiscounts = discounts.length;
    const activeDiscounts = discounts.filter((d) => d.status === DiscountStatus.ACTIVE).length;
    const totalUsage = discounts.reduce((sum, d) => sum + d.usage_count, 0);
    const totalDiscountGiven = discounts.reduce((sum, d) => sum + Number(d.metadata?.total_discount_given || 0), 0);

    const byType = discounts.reduce((acc, d) => {
      acc[d.type] = (acc[d.type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byStatus = discounts.reduce((acc, d) => {
      acc[d.status] = (acc[d.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const topDiscounts = discounts
      .sort((a, b) => b.usage_count - a.usage_count)
      .slice(0, 10)
      .map((d) => ({
        id: d.id,
        code: d.discount_code,
        name: d.name,
        type: d.type,
        usageCount: d.usage_count,
        totalDiscount: d.metadata?.total_discount_given || 0,
      }));

    return {
      summary: {
        totalDiscounts,
        activeDiscounts,
        totalUsage,
        totalDiscountGiven,
      },
      byType,
      byStatus,
      topDiscounts,
      period: { from: dateFrom, to: dateTo },
    };
  }

  private async validateDiscountForQuote(discount: CpqDiscount, quote: Quote): Promise<{ valid: boolean; message: string }> {
    if (discount.status !== DiscountStatus.ACTIVE && discount.status !== DiscountStatus.APPROVED) {
      return { valid: false, message: 'Discount is not active' };
    }

    if (discount.valid_until && new Date() > discount.valid_until) {
      return { valid: false, message: 'Discount has expired' };
    }

    if (discount.usage_limit && discount.usage_count >= discount.usage_limit) {
      return { valid: false, message: 'Discount usage limit reached' };
    }

    if (discount.minimum_order_value && Number(quote.subtotal) < discount.minimum_order_value) {
      return { valid: false, message: `Minimum order value of ${discount.minimum_order_value} not met` };
    }

    if (discount.per_customer_limit) {
      // Check customer usage - would need customer-specific tracking
    }

    // Check scope
    if (discount.scope === DiscountScope.CUSTOMER && discount.scope_value !== quote.customer_id) {
      return { valid: false, message: 'Discount not applicable to this customer' };
    }

    return { valid: true, message: 'Valid' };
  }

  private discountAppliesToLine(discount: CpqDiscount, line: QuoteLine): boolean {
    if (discount.product_categories?.length && line.metadata?.product_category && !discount.product_categories.includes(line.metadata.product_category)) {
      return false;
    }
    if (discount.product_ids?.length && line.product_id && !discount.product_ids.includes(line.product_id)) {
      return false;
    }
    if (discount.excluded_product_ids?.length && line.product_id && discount.excluded_product_ids.includes(line.product_id)) {
      return false;
    }
    return true;
  }

  private async createDiscountApproval(discount: CpqDiscount, userId: string): Promise<void> {
    // Create approval request for discount
    this.logger.log(`Approval required for discount ${discount.discount_code}`);
    // Would integrate with approval workflow
  }
}