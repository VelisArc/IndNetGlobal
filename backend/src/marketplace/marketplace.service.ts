import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { EntityManager, In, QueryFailedError, Repository } from 'typeorm';
import { requireUuid } from '../utils/validation.util';
import { coordinatedTransaction } from '../utils/database-transaction';
import { AuditService } from '../audit/audit.service';
import { Product } from '../catalog/entities/product.entity';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { recordVariantStockEvent } from '../catalog/variant-stock-history';
import { PriceTier } from '../catalog/entities/price-tier.entity';
import { resolveCatalogPrice } from '../catalog/catalog-pricing';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { isCompanyProfileComplete } from '../public-profile/company-profile-completeness';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { NotificationService, StagedNotifications } from '../notifications/services/notification.service';
import { PaymentGatewayService } from '../payment/payment-gateway.service';
import {
  MarketplaceOrder,
  MarketplaceOrderStatus,
} from './entities/marketplace-order.entity';
import {
  MarketplaceShippingRequest,
  ShippingPlace,
} from './entities/marketplace-shipping-request.entity';

const MANAGER_ROLES = new Set([
  'owner',
  'super_admin',
  'workspace_owner',
  'org_admin',
  'procurement_manager',
]);

const SELLER_TRANSITIONS: Record<string, MarketplaceOrderStatus[]> = {
  awaiting_shipping_quote: ['cancelled'],
  pending_payment: ['cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  refunded: [],
};

interface ShippingAddress {
  name: string;
  phone: string;
  address_line_1: string;
  address_line_2?: string;
  city: string;
  state?: string;
  country: string;
  pin_code?: string;
}

@Injectable()
export class MarketplaceService {
  constructor(
    @InjectRepository(MarketplaceOrder)
    private readonly orderRepo: Repository<MarketplaceOrder>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(CompanyProfile)
    private readonly profileRepo: Repository<CompanyProfile>,
    @InjectRepository(MarketplaceShippingRequest)
    private readonly shippingRepo: Repository<MarketplaceShippingRequest>,
    private readonly paymentGateway: PaymentGatewayService,
    private readonly notifications: NotificationService,
    private readonly auditService: AuditService,
  ) {}

  async createOrder(
    user: any,
    dto: {
      product_id?: string;
      variant_id?: string;
      client_request_id?: string;
      quantity?: number | string;
      payment_method?: 'online' | 'cod';
      shipping_address?: Partial<ShippingAddress>;
      notes?: string;
    },
  ): Promise<{ order: any; payment?: any; shipping_quote_required?: boolean }> {
    const buyerOrgId = user?.organization_id;
    if (!buyerOrgId) throw new ForbiddenException('Workspace required');

    const productId = String(dto?.product_id || '').trim().toLowerCase();
    if (!this.isUuid(productId)) {
      throw new BadRequestException('A valid product_id is required');
    }
    const quantity = Number(dto?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) {
      throw new BadRequestException(
        'Quantity must be a whole number between 1 and 100000',
      );
    }
    const paymentMethod: 'online' | 'cod' =
      dto?.payment_method === 'online' ? 'online' : 'cod';
    const address = this.normalizeAddress(dto?.shipping_address);
    let requestId: string | null = null;
    if (dto?.client_request_id != null) {
      requireUuid(dto.client_request_id, 'client_request_id');
      requestId = dto.client_request_id.toLowerCase();
    }
    const variantId = String(dto?.variant_id || '').trim().toLowerCase();
    const notes = typeof dto?.notes === 'string' ? dto.notes.slice(0, 2000) : null;
    const fingerprint = requestId ? createHash('sha256').update(JSON.stringify({
      actor: user.id, productId, variantId, quantity, paymentMethod, address, notes,
    })).digest('hex') : null;
    if (requestId) {
      const existing = await this.findOrderRequest(this.orderRepo, buyerOrgId, requestId, fingerprint!);
      if (existing) return this.orderRequestResponse(existing);
    }

    const product = await this.productRepo.findOne({
      where: { id: productId },
      relations: ['organization'],
    });
    if (
      !product ||
      product.is_active === false ||
      product.status !== 'active' ||
      product.visibility !== 'public'
    ) {
      throw new NotFoundException('Product is not available for purchase');
    }
    const seller = product.organization;
    // Same rule as the public identity and connection gates: an account only
    // sells as a company once its Business Identity is complete.
    const sellerProfile = seller
      ? await this.profileRepo.findOne({ where: { org_id: seller.id } })
      : null;
    if (
      !seller ||
      !sellerProfile ||
      !isCompanyProfileComplete(sellerProfile) ||
      seller.is_active === false ||
      this.isPersonalOrganization(seller) ||
      ['suspended', 'blocked', 'deactivated', 'deleted'].includes(
        String(seller.status || '').toLowerCase(),
      )
    ) {
      throw new NotFoundException('Product is not available for purchase');
    }
    if (seller.id === buyerOrgId) {
      throw new BadRequestException('You cannot buy your own listing');
    }

    const moq = Math.max(1, Number(product.moq || 1));
    if (quantity < moq) {
      throw new BadRequestException(
        `Minimum order quantity for this listing is ${moq}`,
      );
    }

    const buyer = await this.userRepo.findOne({ where: { id: user.id } });
    if (!buyer) throw new ForbiddenException('Buyer account not found');

    // Online product payments are collected by the seller, not the platform.
    // Snapshot the seller's own UPI id / payment link on the order so later
    // profile edits cannot rewrite what the buyer was asked to pay.
    const sellerPayment =
      paymentMethod === 'online'
        ? await this.resolveSellerPaymentDetails(seller.id)
        : null;
    if (paymentMethod === 'online' && !sellerPayment) {
      throw new BadRequestException(
        'This seller has not provided online payment details. Choose cash on delivery.',
      );
    }

    // Fulfilment model is snapshotted from the listing. A self-shipping seller
    // can charge a flat fee; a third-party listing is priced only after the
    // logistics company quotes the pickup→delivery distance.
    const shippingMode =
      product.shipping_mode === 'third_party' ? 'third_party' : 'self';
    const shippingAmount =
      shippingMode === 'self'
        ? this.roundMoney(Number(product.shipping_fee || 0))
        : 0;
    const awaitingShippingQuote = shippingMode === 'third_party';
    const initialStatus: MarketplaceOrderStatus = awaitingShippingQuote
      ? 'awaiting_shipping_quote'
      : paymentMethod === 'cod'
        ? 'confirmed'
        : 'pending_payment';
    const order = this.orderRepo.create({
      order_number: this.buildOrderNumber(),
      buyer_org_id: buyerOrgId,
      client_request_id: requestId,
      request_fingerprint: fingerprint,
      buyer_user_id: buyer.id,
      buyer_name:
        `${buyer.first_name || ''} ${buyer.last_name || ''}`.trim() ||
        address.name,
      buyer_email: buyer.email,
      buyer_phone: address.phone || buyer.phone || null,
      seller_org_id: seller.id,
      seller_name: seller.name,
      product_id: product.id,
      product_name: product.name,
      product_sku: product.sku || null,
      quantity,
      unit_price: 0,
      subtotal: 0,
      shipping_amount: shippingAmount,
      tax_amount: 0,
      total_amount: 0,
      currency: (product.currency || 'INR').toUpperCase(),
      status: initialStatus,
      shipping_mode: shippingMode,
      payment_method: paymentMethod,
      payment_status: 'unpaid',
      payment_provider: paymentMethod === 'cod' ? 'cod' : 'seller',
      seller_payment_details: sellerPayment,
      shipping_address: address,
      notes,
    });
    // Variant edits and purchases acquire the same product lock. Stock is
    // deducted in the transaction that creates the order.
    let result: { order: MarketplaceOrder; replay: boolean; staged?: StagedNotifications[] };
    try {
      result = await coordinatedTransaction(this.orderRepo.manager, async manager => {
        const locked = await manager.getRepository(Product).findOne({
          where: { id: product.id },
          ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}),
        });
        if (!locked || !locked.is_active || locked.status !== 'active' || locked.visibility !== 'public')
          throw new NotFoundException('Product is not available for purchase');
        if (requestId) {
          const existing = await this.findOrderRequest(manager.getRepository(MarketplaceOrder), buyerOrgId, requestId, fingerprint!);
          if (existing) return { order: existing, replay: true };
        }
        if (locked.organization_id !== product.organization_id || locked.shipping_mode !== product.shipping_mode ||
          Number(locked.shipping_fee || 0) !== Number(product.shipping_fee || 0))
          throw new ConflictException('Listing fulfilment changed. Reload before ordering.');
        if (quantity < Math.max(1, Number(locked.moq || 1)))
          throw new BadRequestException('Quantity is below the minimum for this listing');
        const variants = await manager.getRepository(ProductVariant).find({ where: { product_id: product.id } });
        const variant = variantId ? variants.find(v => v.id === variantId && v.is_active) : undefined;
        if ((variants.length && !variant) || (variantId && !variant))
          throw new BadRequestException('Select an available variant for this listing');
        if (variant && Number(variant.stock_quantity) < quantity)
          throw new ConflictException('The selected variant has insufficient stock');
        const tiers = variant ? [] : await manager.getRepository(PriceTier).find({ where: { product_id: product.id } });
        const unitPrice = variant ? Number(variant.price) : resolveCatalogPrice({ ...locked, price_tiers: tiers }, quantity);
        if (!(unitPrice > 0)) throw new BadRequestException('This listing has no purchase price yet. Request a quote instead.');
        order.variant_id = variant?.id || null;
        order.variant_name = variant?.name || null;
        order.product_name = locked.name;
        order.currency = (locked.currency || 'INR').toUpperCase();
        order.product_sku = variant?.sku || locked.sku || null;
        order.unit_price = unitPrice;
        order.subtotal = this.roundMoney(unitPrice * quantity);
        order.total_amount = this.roundMoney(order.subtotal + shippingAmount);
        const previousStock = variant ? Number(variant.stock_quantity) : null;
        if (variant) {
          variant.stock_quantity = previousStock! - quantity;
          await manager.getRepository(ProductVariant).save(variant);
        }
        const created = await manager.getRepository(MarketplaceOrder).save(order);
        if (variant) await recordVariantStockEvent(manager, {
          organization_id: locked.organization_id, product_id: locked.id, variant_id: variant.id,
          type: 'reservation', quantity_before: previousStock!, quantity_after: Number(variant.stock_quantity),
          order_id: created.id, actor_user_id: buyer.id,
        });
        await this.auditService.log({
          organization_id: buyerOrgId,
          actor_user_id: buyer.id,
          action: 'marketplace.order_created',
          resource_type: 'marketplace_order',
          resource_id: created.id,
          metadata: {
            seller_org_id: seller.id, product_id: product.id, quantity,
            variant_id: created.variant_id, total_amount: created.total_amount,
            currency: created.currency, payment_method: paymentMethod,
            shipping_mode: shippingMode, shipping_amount: shippingAmount,
          },
        }, manager);
        const staged = await this.stageNewOrderNotifications(manager, created);
        return { order: created, replay: false, staged };
      });
    } catch (error) {
      // Requests using the same key for different products can race on
      // different product locks. The unique index arbitrates that case.
      if (requestId && error instanceof QueryFailedError) {
        const existing = await this.findOrderRequest(this.orderRepo, buyerOrgId, requestId, fingerprint!);
        if (existing) return this.orderRequestResponse(existing);
      }
      throw error;
    }
    if (result.replay) return this.orderRequestResponse(result.order);
    const saved = result.order;
    await this.notifications.publishStaged(result.staged || []);
    return this.orderRequestResponse(saved);
  }

  async listOrders(
    user: any,
    query: {
      role?: 'buyer' | 'seller';
      status?: string;
      page?: string | number;
      limit?: string | number;
    },
  ): Promise<{
    items: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const orgId = user?.organization_id;
    if (!orgId) throw new ForbiddenException('Workspace required');
    const role = query?.role === 'seller' ? 'seller' : 'buyer';
    const page = Math.max(1, Math.floor(Number(query?.page) || 1));
    const limit = Math.min(
      50,
      Math.max(1, Math.floor(Number(query?.limit) || 20)),
    );
    const qb = this.orderRepo
      .createQueryBuilder('order')
      .where(
        role === 'seller'
          ? 'order.seller_org_id = :orgId'
          : 'order.buyer_org_id = :orgId',
        { orgId },
      );
    if (
      query?.status &&
      [
        'awaiting_shipping_quote',
        'pending_payment',
        'confirmed',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
        'refunded',
      ].includes(String(query.status))
    ) {
      qb.andWhere('order.status = :status', { status: query.status });
    }
    const [rows, total] = await qb
      .orderBy('order.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return {
      items: rows.map((row) => this.toDto(row)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getOrder(user: any, id: string): Promise<any> {
    const order = await this.orderRepo.findOne({ where: { id } });
    if (!order) throw new NotFoundException('Order not found');
    if (
      order.buyer_org_id !== user?.organization_id &&
      order.seller_org_id !== user?.organization_id
    ) {
      throw new NotFoundException('Order not found');
    }
    return this.toDto(order);
  }

  async cancelOrder(user: any, id: string): Promise<any> {
    const order = await this.findBuyerOrder(user, id);
    const expected = { ...order };
    if (
      ['shipped', 'delivered', 'cancelled', 'refunded'].includes(order.status)
    ) {
      throw new BadRequestException(
        `This order can no longer be cancelled (status: ${order.status})`,
      );
    }
    if (order.payment_status === 'paid') {
      throw new BadRequestException(
        'This order is already paid. Contact the seller for a refund.',
      );
    }
    order.status = 'cancelled';
    order.cancelled_at = new Date();
    order.cancelled_by = user.id;
    const saved = await this.saveOrderTransition(order, expected, user.id);
    if (order.payment_order_id && order.payment_provider === 'razorpay') {
      try {
        await this.paymentGateway.cancelOrder(
          order.buyer_org_id,
          order.payment_order_id,
          'Buyer cancelled the marketplace order',
          user.id,
        );
      } catch {
        // The gateway record may already be captured/expired; the marketplace
        // order remains the source of truth for the buyer.
      }
    }
    // A cancelled order cannot be shipped: withdraw any live request so the
    // logistics partner is not left quoting freight that can never be used.
    await this.closeOpenShippingRequests(saved.id, 'cancelled');
    await this.auditService.log({
      organization_id: saved.buyer_org_id,
      actor_user_id: user.id,
      action: 'marketplace.order_cancelled',
      resource_type: 'marketplace_order',
      resource_id: saved.id,
      metadata: { seller_org_id: saved.seller_org_id },
    });
    await this.notifyOrderEvent(
      saved,
      'seller',
      'Order cancelled',
      `${saved.buyer_name} cancelled the order for ${saved.product_name}.`,
    );
    return this.toDto(saved);
  }

  async updateSellerStatus(
    user: any,
    id: string,
    dto: { status?: MarketplaceOrderStatus; note?: string },
  ): Promise<any> {
    const order = await this.orderRepo.findOne({ where: { id } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.seller_org_id !== user?.organization_id) {
      throw new NotFoundException('Order not found');
    }
    const expected = { ...order };
    const target = String(dto?.status || '') as MarketplaceOrderStatus;
    const allowed = SELLER_TRANSITIONS[order.status] || [];
    if (!allowed.includes(target)) {
      throw new BadRequestException(
        `Cannot move this order from ${order.status} to ${target || 'that status'}`,
      );
    }
    order.status = target;
    if (typeof dto?.note === 'string') {
      order.seller_note = dto.note.slice(0, 2000);
    }
    if (target === 'delivered') {
      order.delivered_at = new Date();
      if (order.payment_method === 'cod' && order.payment_status !== 'paid') {
        order.payment_status = 'paid';
        order.paid_at = new Date();
      }
    }
    if (target === 'cancelled') {
      order.cancelled_at = new Date();
      order.cancelled_by = user.id;
    }
    const saved = await this.saveOrderTransition(order, expected, user.id);
    if (target === 'cancelled') {
      await this.closeOpenShippingRequests(saved.id, 'cancelled');
    }

    await this.auditService.log({
      organization_id: saved.seller_org_id,
      actor_user_id: user.id,
      action: 'marketplace.order_status_changed',
      resource_type: 'marketplace_order',
      resource_id: saved.id,
      metadata: { status: target, buyer_org_id: saved.buyer_org_id },
    });
    await this.notifyOrderEvent(
      saved,
      'buyer',
      `Order ${target.replace(/_/g, ' ')}`,
      `${saved.seller_name} updated your order for ${saved.product_name}.`,
    );
    return this.toDto(saved);
  }

  /**
   * The seller confirms that a direct online payment (UPI / payment link)
   * arrived. The platform does not verify these payments; the seller is the
   * merchant of record and this action unlocks fulfilment.
   */
  async markOrderPaid(user: any, id: string): Promise<any> {
    const order = await this.orderRepo.findOne({ where: { id } });
    if (!order || order.seller_org_id !== user?.organization_id) {
      throw new NotFoundException('Order not found');
    }
    const expected = { ...order };
    if (order.payment_method !== 'online') {
      throw new BadRequestException(
        'Cash-on-delivery orders are marked paid when they are delivered.',
      );
    }
    if (order.payment_status === 'paid') {
      return this.toDto(order);
    }
    if (order.status !== 'pending_payment') {
      throw new BadRequestException(
        `Payment cannot be confirmed for an order that is ${order.status}.`,
      );
    }
    order.payment_status = 'paid';
    order.paid_at = new Date();
    order.payment_provider = order.payment_provider || 'seller';
    order.status = 'confirmed';
    const saved = await this.saveOrderTransition(order, expected, user.id);

    await this.auditService.log({
      organization_id: saved.seller_org_id,
      actor_user_id: user.id,
      action: 'marketplace.order_payment_received',
      resource_type: 'marketplace_order',
      resource_id: saved.id,
      metadata: {
        buyer_org_id: saved.buyer_org_id,
        amount: Number(saved.total_amount),
        currency: saved.currency,
        provider: saved.payment_provider,
      },
    });
    await this.notifyOrderEvent(
      saved,
      'buyer',
      'Payment confirmed',
      `${saved.seller_name} confirmed your payment for ${saved.product_name}. The order will be processed now.`,
    );
    return this.toDto(saved);
  }

  /**
   * Seller-initiated refund. Legacy gateway payments are reversed through the
   * gateway ledger; cash-on-delivery and seller-collected online payments are
   * settled directly by the seller and recorded here. Either way the order is
   * closed, live courier requests are withdrawn and both sides are notified.
   */
  async refundOrder(
    user: any,
    id: string,
    dto: { reason?: string },
  ): Promise<any> {
    const order = await this.orderRepo.findOne({ where: { id } });
    if (!order || order.seller_org_id !== user?.organization_id) {
      throw new NotFoundException('Order not found');
    }
    const expected = { ...order };
    if (order.status === 'refunded' || order.payment_status === 'refunded') {
      throw new BadRequestException('This order has already been refunded.');
    }
    if (order.payment_status !== 'paid') {
      throw new BadRequestException(
        'Only a paid order can be refunded. Cancel an unpaid order instead.',
      );
    }
    const reason =
      typeof dto?.reason === 'string'
        ? dto.reason.trim().slice(0, 500)
        : 'Seller initiated refund';
    const amount = this.roundMoney(Number(order.total_amount) || 0);

    let refundId: string | null = null;
    let manual = false;
    if (
      order.payment_method === 'online' &&
      order.payment_provider === 'razorpay' &&
      order.payment_order_id
    ) {
      try {
        const refund = await this.paymentGateway.refundViaGateway(
          order.buyer_org_id,
          {
            original_transaction_id: order.payment_order_id,
            amount,
            reason: reason || 'Marketplace refund',
          },
          user.id,
        );
        refundId = refund?.refund_id || null;
      } catch (error: any) {
        throw new BadRequestException(
          `The refund could not be processed by the payment gateway: ${
            error?.message || 'unknown error'
          }`,
        );
      }
    } else if (order.payment_method === 'online') {
      // New online orders settle directly with the seller, so the seller
      // returns the money outside the platform and records it here.
      manual = true;
    } else {
      // Cash was collected at delivery, so the money moves outside the
      // platform; record the seller's confirmation as a manual refund.
      manual = true;
    }

    order.status = 'refunded';
    order.payment_status = 'refunded';
    const saved = await this.saveOrderTransition(order, expected, user.id);
    await this.closeOpenShippingRequests(saved.id, 'refunded');

    await this.auditService.log({
      organization_id: saved.seller_org_id,
      actor_user_id: user.id,
      action: 'marketplace.order_refunded',
      resource_type: 'marketplace_order',
      resource_id: saved.id,
      metadata: {
        buyer_org_id: saved.buyer_org_id,
        amount,
        currency: saved.currency,
        payment_method: saved.payment_method,
        refund_id: refundId,
        manual,
        reason,
      },
    });
    await this.notifyOrderEvent(
      saved,
      'buyer',
      'Order refunded',
      manual
        ? `${saved.seller_name} recorded a refund of ${saved.currency} ${amount.toFixed(2)} for ${saved.product_name}. ${
            saved.payment_method === 'online'
              ? 'The amount is returned directly by the seller.'
              : 'Cash collected on delivery is returned directly by the seller.'
          }`
        : `${saved.seller_name} refunded ${saved.currency} ${amount.toFixed(2)} for ${saved.product_name}. The amount will return to your original payment method.`,
    );
    return this.toDto(saved);
  }

  /**
   * Withdraw courier requests that are still open for an order that just got
   * cancelled or refunded. Accepted quotes keep their history but the partner
   * is told to stop, since a pickup may already be scheduled.
   */
  private async closeOpenShippingRequests(
    orderId: string,
    outcome: 'cancelled' | 'refunded',
  ): Promise<void> {
    try {
      const rows = await this.shippingRepo.find({
        where: {
          order_id: orderId,
          status: In(['requested', 'quoted', 'accepted']),
        },
      });
      for (const request of rows) {
        const wasAccepted = request.status === 'accepted';
        if (!wasAccepted) {
          request.status = 'cancelled';
          await this.shippingRepo.save(request);
        }
        await this.notifyOrgManagers(
          request.provider_org_id,
          wasAccepted
            ? 'Order cancelled after quote acceptance'
            : 'Shipping request withdrawn',
          wasAccepted
            ? `The order was ${outcome} after you accepted the quote. Do not dispatch; the seller will confirm any pickup cost separately.`
            : `The order was ${outcome}, so the shipping request was withdrawn.`,
          `/workspace/purchases?tab=shipping&request=${encodeURIComponent(request.id)}`,
        );
      }
    } catch {
      // Cleanup must never block the order state change that already saved.
    }
  }

  // ------------------------------------------------------------
  // Third-party shipping marketplace
  // ------------------------------------------------------------

  /** Logistics companies a seller can ask to ship an order. */
  async listShippingPartners(user: any, query: any): Promise<any[]> {
    const orgId = user?.organization_id;
    if (!orgId) throw new ForbiddenException('Workspace required');
    const term = String(query?.q || '')
      .trim()
      .toLowerCase();

    const qb = this.profileRepo
      .createQueryBuilder('profile')
      .innerJoin(Organization, 'org', 'org.id = profile.org_id')
      .where('profile.offers_logistics = :flag', { flag: true })
      .andWhere('profile.is_active = :active', { active: true })
      .andWhere('org.is_active = :active', { active: true })
      .andWhere(
        `LOWER(COALESCE(org.status, 'active')) NOT IN ('personal', 'suspended', 'blocked', 'deactivated', 'deleted')`,
      )
      .andWhere('org.id != :orgId', { orgId });
    if (term) {
      qb.andWhere(
        `(LOWER(profile.company_name) LIKE :term
          OR LOWER(COALESCE(org.city, '')) LIKE :term
          OR LOWER(COALESCE(org.country, '')) LIKE :term)`,
        { term: `%${term}%` },
      );
    }
    const profiles = await qb
      .orderBy('profile.company_name', 'ASC')
      .take(50)
      .getMany();
    if (!profiles.length) return [];

    const orgs = await this.orgRepo.find({
      where: { id: In(profiles.map((profile) => profile.org_id)) },
    });
    const orgMap = new Map(orgs.map((org) => [org.id, org]));
    return profiles.map((profile) => {
      const org = orgMap.get(profile.org_id);
      return {
        org_id: profile.org_id,
        name: profile.company_name || org?.name || 'Logistics partner',
        logo_url: profile.logo_url || org?.logo_url || null,
        city: org?.city || null,
        country: org?.country || null,
        email: profile.email || org?.email || null,
        phone: profile.phone || org?.phone || null,
        website: profile.website || org?.website || null,
      };
    });
  }

  async requestShipping(user: any, orderId: string, dto: any): Promise<any> {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order || order.seller_org_id !== user?.organization_id) {
      throw new NotFoundException('Order not found');
    }
    if (order.shipping_mode !== 'third_party') {
      throw new BadRequestException(
        'This order is shipped by the seller directly.',
      );
    }
    if (
      ![
        'awaiting_shipping_quote',
        'pending_payment',
        'confirmed',
        'processing',
      ].includes(order.status)
    ) {
      throw new BadRequestException(
        `A shipping request cannot be added to an order that is ${order.status}.`,
      );
    }
    if (order.payment_status === 'paid') {
      // A paid order can no longer grow by a freight charge; asking a courier
      // for a quote would only produce a quote that cannot be accepted.
      throw new BadRequestException(
        'This order is already paid. A shipping charge can no longer be added.',
      );
    }

    const providerOrgId = String(dto?.provider_org_id || '').trim();
    if (!this.isUuid(providerOrgId)) {
      throw new BadRequestException('Choose a logistics partner');
    }
    if (providerOrgId === order.seller_org_id) {
      throw new BadRequestException(
        'A seller cannot ship its own order through itself.',
      );
    }
    const providerProfile = await this.profileRepo.findOne({
      where: { org_id: providerOrgId, offers_logistics: true },
    });
    if (!providerProfile) {
      throw new NotFoundException(
        'This company does not offer logistics services.',
      );
    }
    const provider = await this.orgRepo.findOne({
      where: { id: providerOrgId },
    });
    if (
      !provider ||
      provider.is_active === false ||
      this.isPersonalOrganization(provider)
    ) {
      throw new NotFoundException(
        'This company does not offer logistics services.',
      );
    }

    const active = await this.shippingRepo.findOne({
      where: {
        order_id: order.id,
        status: In(['requested', 'quoted', 'accepted']),
      },
    });
    if (active) {
      throw new ConflictException(
        'A shipping request is already active for this order.',
      );
    }

    const pickup =
      this.normalizePlace(dto?.pickup_address) ||
      (await this.resolvePickupAddress(order.seller_org_id));
    const request = this.shippingRepo.create({
      order_id: order.id,
      seller_org_id: order.seller_org_id,
      requested_by_user_id: user.id,
      provider_org_id: provider.id,
      provider_name:
        providerProfile.company_name || provider.name || 'Logistics partner',
      pickup_address: pickup,
      delivery_address: order.shipping_address,
      distance_km: this.parseDistance(dto?.distance_km),
      status: 'requested',
      currency: order.currency,
      seller_note:
        typeof dto?.note === 'string' ? dto.note.trim().slice(0, 2000) : null,
    });
    const saved = await this.shippingRepo.save(request);

    await this.auditService.log({
      organization_id: order.seller_org_id,
      actor_user_id: user.id,
      action: 'marketplace.shipping_requested',
      resource_type: 'marketplace_order',
      resource_id: order.id,
      metadata: {
        request_id: saved.id,
        provider_org_id: provider.id,
        distance_km: saved.distance_km,
      },
    });
    await this.notifyOrgManagers(
      provider.id,
      'New shipping request',
      `${order.seller_name} asked you to ship ${order.product_name}. Quote the distance-based freight charge.`,
      `/workspace/purchases?tab=shipping&request=${encodeURIComponent(saved.id)}`,
    );
    return this.shippingToDto(saved, order);
  }

  async listShippingRequests(user: any, query: any): Promise<any> {
    const orgId = user?.organization_id;
    if (!orgId) throw new ForbiddenException('Workspace required');
    const role = query?.role === 'provider' ? 'provider' : 'requester';
    const qb = this.shippingRepo
      .createQueryBuilder('request')
      .where(
        role === 'provider'
          ? 'request.provider_org_id = :orgId'
          : 'request.seller_org_id = :orgId',
        { orgId },
      );
    if (
      query?.status &&
      ['requested', 'quoted', 'accepted', 'rejected', 'cancelled'].includes(
        String(query.status),
      )
    ) {
      qb.andWhere('request.status = :status', { status: query.status });
    }
    const rows = await qb
      .orderBy('request.created_at', 'DESC')
      .take(100)
      .getMany();
    if (!rows.length) return { items: [], role };

    const orders = await this.orderRepo.find({
      where: { id: In(rows.map((row) => row.order_id)) },
    });
    const orderMap = new Map(orders.map((order) => [order.id, order]));
    return {
      role,
      items: rows.map((row) =>
        this.shippingToDto(row, orderMap.get(row.order_id)),
      ),
    };
  }

  /** Provider sets a distance-aware quote for a shipping request. */
  async quoteShipping(user: any, requestId: string, dto: any): Promise<any> {
    const request = await this.shippingRepo.findOne({
      where: { id: requestId },
    });
    if (!request || request.provider_org_id !== user?.organization_id) {
      throw new NotFoundException('Shipping request not found');
    }
    if (!['requested', 'quoted'].includes(request.status)) {
      throw new BadRequestException(
        `This shipping request is already ${request.status}.`,
      );
    }
    const amount = this.roundMoney(Number(dto?.quote_amount));
    if (!(amount > 0) || amount > 10000000) {
      throw new BadRequestException('Quote amount must be greater than zero.');
    }
    const order = await this.orderRepo.findOne({
      where: { id: request.order_id },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (
      ['cancelled', 'refunded', 'delivered', 'shipped'].includes(order.status)
    ) {
      throw new BadRequestException(
        `This order is ${order.status}; it no longer needs a shipping quote.`,
      );
    }

    const eta = Number(dto?.eta_days);
    request.quote_amount = amount;
    request.currency = order.currency || request.currency || 'INR';
    request.eta_days =
      Number.isFinite(eta) && eta >= 0 && eta <= 365
        ? Math.floor(eta)
        : request.eta_days;
    request.distance_km =
      this.parseDistance(dto?.distance_km) ?? request.distance_km;
    request.tracking_number =
      typeof dto?.tracking_number === 'string'
        ? dto.tracking_number.trim().slice(0, 120) || null
        : request.tracking_number;
    request.quote_note =
      typeof dto?.note === 'string'
        ? dto.note.trim().slice(0, 2000) || null
        : request.quote_note;
    request.provider_user_id = user.id;
    request.quoted_at = new Date();
    request.status = 'quoted';
    const saved = await this.shippingRepo.save(request);

    await this.auditService.log({
      organization_id: order.seller_org_id,
      actor_user_id: user.id,
      action: 'marketplace.shipping_quoted',
      resource_type: 'marketplace_order',
      resource_id: order.id,
      metadata: {
        request_id: saved.id,
        provider_org_id: request.provider_org_id,
        quote_amount: amount,
        distance_km: saved.distance_km,
      },
    });
    await this.notifyOrgManagers(
      order.seller_org_id,
      'Shipping quote received',
      `${request.provider_name} quoted ${saved.currency} ${amount.toFixed(2)} to ship ${order.product_name}. Review and accept it to add the charge to the order.`,
      `/workspace/purchases?tab=shipping&request=${encodeURIComponent(saved.id)}`,
    );
    return this.shippingToDto(saved, order);
  }

  /** Seller accepts the courier quote; the order total now includes freight. */
  async acceptShippingQuote(user: any, requestId: string): Promise<any> {
    const { savedOrder, savedRequest, amount, replay } = await coordinatedTransaction(
      this.orderRepo.manager, async manager => {
        const requests = manager.getRepository(MarketplaceShippingRequest);
        const initial = await requests.findOne({ where: { id: requestId } });
        if (!initial) throw new NotFoundException('Shipping request not found');
        const lock = manager.connection.options.type === 'postgres'
          ? { lock: { mode: 'pessimistic_write' as const } } : {};
        // Serialize quote acceptance on the order before locking the request.
        const orders = manager.getRepository(MarketplaceOrder);
        const order = await orders.findOne({ where: { id: initial.order_id }, ...lock });
        const request = await requests.findOne({ where: { id: requestId }, ...lock });
        if (!order || !request || request.order_id !== order.id || order.seller_org_id !== user?.organization_id)
          throw new NotFoundException('Shipping request not found');
        if (request.status === 'accepted')
          return { savedOrder: order, savedRequest: request, amount: Number(request.quote_amount), replay: true };
        if (request.status !== 'quoted') throw new BadRequestException('Only a quoted shipping request can be accepted.');
        if (!['awaiting_shipping_quote', 'pending_payment', 'confirmed', 'processing'].includes(order.status))
          throw new BadRequestException(`A shipping charge can no longer be added to an order that is ${order.status}.`);
        if (order.payment_status === 'paid') throw new BadRequestException('This order is already paid.');
        if (await requests.findOne({ where: { order_id: order.id, status: 'accepted' } }))
          throw new ConflictException('A shipping quote has already been accepted for this order.');
        const amount = this.roundMoney(Number(request.quote_amount));
        if (!(amount > 0) || !Number.isFinite(amount)) throw new BadRequestException('The shipping quote has no valid amount.');
        if (request.currency && request.currency.toUpperCase() !== order.currency.toUpperCase())
          throw new ConflictException('The shipping quote currency differs from the order currency.');
        order.shipping_amount = amount;
        order.total_amount = this.roundMoney(Number(order.subtotal) + Number(order.tax_amount || 0) + amount);
        order.shipping_provider_name = request.provider_name || order.shipping_provider_name;
        order.shipping_tracking_number = request.tracking_number || order.shipping_tracking_number;
        if (order.status === 'awaiting_shipping_quote')
          order.status = order.payment_method === 'online' ? 'pending_payment' : 'confirmed';
        request.status = 'accepted';
        request.accepted_at = new Date();
        const savedOrder = await orders.save(order);
        const savedRequest = await requests.save(request);
        await this.auditService.log({
          organization_id: order.seller_org_id, actor_user_id: user.id,
          action: 'marketplace.shipping_accepted', resource_type: 'marketplace_order',
          resource_id: order.id,
          metadata: { request_id: request.id, quote_amount: amount, total_amount: Number(savedOrder.total_amount) },
        }, manager);
        return { savedOrder, savedRequest, amount, replay: false };
      },
    );
    if (replay) return { request: this.shippingToDto(savedRequest, savedOrder), order: this.toDto(savedOrder) };
    await this.notifyOrderEvent(
      savedOrder, 'buyer', 'Shipping charge added',
      `${savedOrder.seller_name} confirmed ${savedOrder.shipping_provider_name || 'a logistics partner'} for ${savedOrder.product_name}. Shipping is ${savedOrder.currency} ${amount.toFixed(2)}; the order total is now ${savedOrder.currency} ${Number(savedOrder.total_amount).toFixed(2)}.`,
    );
    await this.notifyOrgManagers(
      savedRequest.provider_org_id, 'Shipping quote accepted',
      `${savedOrder.seller_name} accepted your quote for ${savedOrder.product_name}. Pick up from ${savedRequest.pickup_address?.city || 'the seller'} and deliver to ${savedOrder.shipping_address?.city || 'the buyer'}.`,
      `/workspace/purchases?tab=shipping&request=${encodeURIComponent(savedRequest.id)}`,
    );
    return { request: this.shippingToDto(savedRequest, savedOrder), order: this.toDto(savedOrder) };
  }

  /**
   * A logistics partner turning down a pickup it cannot serve. The seller
   * sees the refusal and can ask another partner; the request stops blocking
   * the order.
   */
  async declineShippingRequest(
    user: any,
    requestId: string,
    dto: { note?: string },
  ): Promise<any> {
    const request = await this.shippingRepo.findOne({
      where: { id: requestId },
    });
    if (!request || request.provider_org_id !== user?.organization_id) {
      throw new NotFoundException('Shipping request not found');
    }
    if (!['requested', 'quoted'].includes(request.status)) {
      throw new BadRequestException(
        `This shipping request is already ${request.status}.`,
      );
    }
    request.status = 'rejected';
    request.rejected_at = new Date();
    if (typeof dto?.note === 'string') {
      request.quote_note = dto.note.trim().slice(0, 2000) || null;
    }
    const saved = await this.shippingRepo.save(request);
    await this.auditService.log({
      organization_id: request.seller_org_id,
      actor_user_id: user.id,
      action: 'marketplace.shipping_declined',
      resource_type: 'marketplace_order',
      resource_id: request.order_id,
      metadata: {
        request_id: request.id,
        provider_org_id: request.provider_org_id,
      },
    });
    await this.notifyOrgManagers(
      request.seller_org_id,
      'Logistics partner declined',
      `${request.provider_name || 'The logistics partner'} cannot ship this order${dto?.note ? `: ${dto.note.trim().slice(0, 200)}` : '.'} Ask another partner from the shipping desk.`,
      `/workspace/purchases?tab=shipping&request=${encodeURIComponent(request.id)}`,
    );
    return this.shippingToDto(saved);
  }

  async rejectShippingQuote(user: any, requestId: string): Promise<any> {
    const request = await this.shippingRepo.findOne({
      where: { id: requestId },
    });
    if (!request || request.seller_org_id !== user?.organization_id) {
      throw new NotFoundException('Shipping request not found');
    }
    if (!['requested', 'quoted'].includes(request.status)) {
      throw new BadRequestException(
        `This shipping request is already ${request.status}.`,
      );
    }
    request.status = 'rejected';
    request.rejected_at = new Date();
    const saved = await this.shippingRepo.save(request);
    await this.notifyOrgManagers(
      request.provider_org_id,
      'Shipping quote declined',
      `Your quote for shipping request ${request.id.slice(0, 8)} was declined. You can receive a new request for this order.`,
      `/workspace/purchases?tab=shipping&request=${encodeURIComponent(request.id)}`,
    );
    return this.shippingToDto(saved);
  }

  async cancelShippingRequest(user: any, requestId: string): Promise<any> {
    const request = await this.shippingRepo.findOne({
      where: { id: requestId },
    });
    if (!request || request.seller_org_id !== user?.organization_id) {
      throw new NotFoundException('Shipping request not found');
    }
    if (!['requested', 'quoted'].includes(request.status)) {
      throw new BadRequestException(
        `This shipping request is already ${request.status}.`,
      );
    }
    request.status = 'cancelled';
    const saved = await this.shippingRepo.save(request);
    await this.notifyOrgManagers(
      request.provider_org_id,
      'Shipping request withdrawn',
      'The seller withdrew a shipping request.',
      `/workspace/purchases?tab=shipping&request=${encodeURIComponent(request.id)}`,
    );
    return this.shippingToDto(saved);
  }

  private async resolvePickupAddress(orgId: string): Promise<ShippingPlace> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
      relations: ['addresses'],
    });
    const org = await this.orgRepo.findOne({ where: { id: orgId } });
    const address =
      profile?.addresses?.find((item: any) => item.is_primary) ||
      profile?.addresses?.[0];
    return {
      name: profile?.company_name || org?.name || undefined,
      phone: profile?.phone || org?.phone || undefined,
      address_line_1: address?.address_line_1 || org?.address || undefined,
      address_line_2: address?.address_line_2 || undefined,
      city: address?.city || org?.city || undefined,
      state: address?.state || org?.state || undefined,
      country: address?.country || org?.country || undefined,
      pin_code: address?.pin_code || undefined,
    };
  }

  private normalizePlace(input?: Partial<ShippingPlace>): ShippingPlace | null {
    if (!input || typeof input !== 'object') return null;
    const text = (value: unknown, max: number) =>
      typeof value === 'string' ? value.trim().slice(0, max) : undefined;
    const place: ShippingPlace = {
      name: text(input.name, 200),
      phone: text(input.phone, 30),
      address_line_1: text(input.address_line_1, 300),
      address_line_2: text(input.address_line_2, 300),
      city: text(input.city, 120),
      state: text(input.state, 120),
      country: text(input.country, 120),
      pin_code: text(input.pin_code, 20),
    };
    return place.address_line_1 || place.city ? place : null;
  }

  private parseDistance(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const distance = Number(value);
    if (!Number.isFinite(distance) || distance < 0 || distance > 50000) {
      throw new BadRequestException(
        'Distance must be a number between 0 and 50000 km',
      );
    }
    return Math.round(distance * 100) / 100;
  }

  private shippingToDto(
    request: MarketplaceShippingRequest,
    order?: MarketplaceOrder | null,
  ): any {
    return {
      ...request,
      distance_km:
        request.distance_km != null ? Number(request.distance_km) : null,
      quote_amount:
        request.quote_amount != null ? Number(request.quote_amount) : null,
      order: order
        ? {
            id: order.id,
            order_number: order.order_number,
            product_name: order.product_name,
            quantity: Number(order.quantity),
            currency: order.currency,
            subtotal: Number(order.subtotal),
            shipping_amount: Number(order.shipping_amount),
            total_amount: Number(order.total_amount),
            status: order.status,
            payment_method: order.payment_method,
            payment_status: order.payment_status,
            buyer_name: order.buyer_name,
            seller_name: order.seller_name,
            shipping_address: order.shipping_address,
          }
        : null,
    };
  }

  private async notifyOrgManagers(
    orgId: string,
    title: string,
    body: string,
    action: string,
  ): Promise<void> {
    try {
      if (!orgId) return;
      const members = await this.userRepo.find({
        where: { organization_id: orgId, status: 'active' },
        select: ['id', 'role'],
      });
      for (const member of members) {
        if (!MANAGER_ROLES.has(String(member.role || ''))) continue;
        await this.notifications.createNotification({
          user_id: member.id,
          type: 'marketplace_shipping',
          title,
          body,
          priority: 'normal',
          action_data: { action },
        });
      }
    } catch {
      // Notification delivery must never fail the commercial transaction.
    }
  }

  private async findBuyerOrder(user: any, id: string) {
    const order = await this.orderRepo.findOne({ where: { id } });
    if (!order || order.buyer_org_id !== user?.organization_id) {
      throw new NotFoundException('Order not found');
    }
    return order;
  }

  private async resolveSellerPaymentDetails(orgId: string): Promise<{
    upi_id: string | null;
    link: string | null;
    notes: string | null;
  } | null> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
      select: ['payment_upi_id', 'payment_link', 'payment_notes'],
    });
    const upi_id = profile?.payment_upi_id?.trim() || null;
    const rawLink = profile?.payment_link?.trim() || '';
    // Never surface a non-web URL to a buyer's browser.
    const link = /^https?:\/\//i.test(rawLink) ? rawLink : null;
    if (!upi_id && !link) return null;
    return { upi_id, link, notes: profile?.payment_notes?.trim() || null };
  }

  private normalizeAddress(input?: Partial<ShippingAddress>): ShippingAddress {
    const text = (value: unknown, max: number) =>
      typeof value === 'string' ? value.trim().slice(0, max) : '';
    const address: ShippingAddress = {
      name: text(input?.name, 200),
      phone: text(input?.phone, 30),
      address_line_1: text(input?.address_line_1, 300),
      address_line_2: text(input?.address_line_2, 300) || undefined,
      city: text(input?.city, 120),
      state: text(input?.state, 120) || undefined,
      country: text(input?.country, 120),
      pin_code: text(input?.pin_code, 20) || undefined,
    };
    if (
      !address.name ||
      !address.phone ||
      !address.address_line_1 ||
      !address.city ||
      !address.country
    ) {
      throw new BadRequestException(
        'Shipping name, phone, address, city and country are required',
      );
    }
    return address;
  }

  private buildOrderNumber(): string {
    const date = new Date();
    const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
    return `MP-${stamp}-${randomBytes(4).toString('hex').toUpperCase()}`;
  }

  private roundMoney(value: number): number {
    return Math.round(Number(value) * 100) / 100;
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    );
  }

  private isPersonalOrganization(org: Organization): boolean {
    const type = String(org.type || '').toLowerCase();
    const status = String(org.status || '').toLowerCase();
    return type === 'personal' || status === 'personal';
  }

  private async findOrderRequest(repo: Repository<MarketplaceOrder>, org: string, requestId: string, fingerprint: string) {
    const existing = await repo.createQueryBuilder('orders').addSelect('orders.request_fingerprint')
      .where('orders.buyer_org_id = :org AND orders.client_request_id = :requestId', { org, requestId }).getOne();
    if (existing && existing.request_fingerprint !== fingerprint)
      throw new ConflictException('This order request ID was already used with different details. Check your purchases before starting another order.');
    return existing;
  }

  private orderRequestResponse(order: MarketplaceOrder) {
    return { order: this.toDto(order), ...(order.status === 'awaiting_shipping_quote' ? { shipping_quote_required: true } : {}) };
  }

  private async saveOrderTransition(order: MarketplaceOrder, expected: MarketplaceOrder, actorId?: string) {
    return coordinatedTransaction(this.orderRepo.manager, async manager => {
      const repo = manager.getRepository(MarketplaceOrder);
      const current = await repo.findOne({ where: { id: order.id },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
      if (!current || current.status !== expected.status || current.payment_status !== expected.payment_status ||
        new Date(current.updated_at).getTime() !== new Date(expected.updated_at).getTime())
        throw new ConflictException('Order changed. Reload before continuing.');
      const releasesStock = (order.status === 'cancelled' || order.status === 'refunded') &&
        ['awaiting_shipping_quote', 'pending_payment', 'confirmed', 'processing'].includes(current.status);
      if (releasesStock && current.variant_id) {
        const product = await manager.getRepository(Product).findOne({ where: { id: current.product_id },
          ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
        const variants = manager.getRepository(ProductVariant);
        const variant = await variants.findOne({ where: { id: current.variant_id, product_id: current.product_id } });
        if (!product || !variant) throw new ConflictException('Reserved variant is unavailable for stock restoration');
        const before = Number(variant.stock_quantity);
        variant.stock_quantity = before + Number(current.quantity);
        await variants.save(variant);
        await recordVariantStockEvent(manager, {
          organization_id: product.organization_id, product_id: product.id, variant_id: variant.id,
          type: 'release', quantity_before: before, quantity_after: variant.stock_quantity,
          order_id: current.id, actor_user_id: actorId,
        });
      }
      return repo.save(order);
    });
  }

  private toDto(order: MarketplaceOrder): any {
    const { request_fingerprint: _fingerprint, ...visible } = order;
    return {
      ...visible,
      quantity: Number(order.quantity),
      unit_price: Number(order.unit_price),
      subtotal: Number(order.subtotal),
      shipping_amount: Number(order.shipping_amount),
      tax_amount: Number(order.tax_amount),
      total_amount: Number(order.total_amount),
    };
  }

  private async stageNewOrderNotifications(manager: EntityManager, order: MarketplaceOrder): Promise<StagedNotifications[]> {
    const quote = order.status === 'awaiting_shipping_quote';
    const online = order.payment_method === 'online';
    const seller = quote
      ? { title: 'Order received — shipping quote needed', body: `${order.buyer_name} ordered ${order.product_name}. Request a logistics partner for pickup and delivery before dispatch.` }
      : online
        ? { title: 'New order — direct payment pending', body: `${order.buyer_name} placed an order for ${order.product_name}. The buyer will pay you directly using your published payment details; mark the order paid once the amount arrives.` }
        : { title: 'New order placed', body: `${order.buyer_name} placed a pay-on-delivery order for ${order.product_name}.` };
    const buyer = quote
      ? { title: 'Order placed — shipping quote pending', body: `Your order for ${order.product_name} is reserved. ${order.seller_name} will arrange a logistics partner and share the distance-based shipping quote before payment.` }
      : online
        ? { title: 'Order placed — pay the seller', body: `Pay ${order.seller_name} directly using the UPI id or payment link shown on this order. The seller will confirm receipt before dispatch.` }
        : { title: 'Order placed', body: `Your order for ${order.product_name} is confirmed. The seller will process it.` };
    const sellerNotification = await this.notifications.stageWorkspaceNotification(manager, order.seller_org_id, {
      ...seller, type: 'marketplace_order', priority: 'normal',
      metadata: { action: `/workspace/purchases?tab=seller&order=${encodeURIComponent(order.id)}`, order_id: order.id },
    }, { roles: [...MANAGER_ROLES] });
    const buyerNotification = await this.notifications.stageWorkspaceNotification(manager, order.buyer_org_id, {
      ...buyer, type: 'marketplace_order', priority: 'normal',
      metadata: { action: `/workspace/purchases?order=${encodeURIComponent(order.id)}`, order_id: order.id },
    }, { userId: order.buyer_user_id });
    return [sellerNotification, buyerNotification];
  }

  private async notifyOrderEvent(
    order: MarketplaceOrder,
    audience: 'buyer' | 'seller',
    title: string,
    body: string,
  ): Promise<void> {
    try {
      // The seller sees the same order under "Orders received"; without the tab
      // parameter the notification opened an empty "My purchases" list.
      const action =
        audience === 'seller'
          ? `/workspace/purchases?tab=seller&order=${encodeURIComponent(order.id)}`
          : `/workspace/purchases?order=${encodeURIComponent(order.id)}`;
      if (audience === 'buyer') {
        await this.notifications.createNotification({
          user_id: order.buyer_user_id,
          type: 'marketplace_order',
          title,
          body,
          priority: 'normal',
          action_data: { action, order_id: order.id },
        });
        return;
      }
      const members = await this.userRepo.find({
        where: { organization_id: order.seller_org_id, status: 'active' },
        select: ['id', 'role'],
      });
      for (const member of members) {
        if (!MANAGER_ROLES.has(String(member.role || ''))) continue;
        await this.notifications.createNotification({
          user_id: member.id,
          type: 'marketplace_order',
          title,
          body,
          priority: 'normal',
          action_data: { action, order_id: order.id },
        });
      }
    } catch {
      // Notification delivery must never fail the commercial transaction.
    }
  }
}
