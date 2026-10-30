import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Product } from '../catalog/entities/product.entity';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { NotificationService } from '../notifications/services/notification.service';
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
      quantity?: number | string;
      payment_method?: 'online' | 'cod';
      shipping_address?: Partial<ShippingAddress>;
      notes?: string;
    },
  ): Promise<{ order: any; payment?: any; shipping_quote_required?: boolean }> {
    const buyerOrgId = user?.organization_id;
    if (!buyerOrgId) throw new ForbiddenException('Workspace required');

    const productId = String(dto?.product_id || '').trim();
    if (!this.isUuid(productId)) {
      throw new BadRequestException('A valid product_id is required');
    }
    const quantity = Math.floor(Number(dto?.quantity));
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) {
      throw new BadRequestException(
        'Quantity must be a whole number between 1 and 100000',
      );
    }
    const paymentMethod: 'online' | 'cod' =
      dto?.payment_method === 'cod' ? 'cod' : 'online';
    const address = this.normalizeAddress(dto?.shipping_address);

    const product = await this.productRepo.findOne({
      where: { id: productId },
      relations: ['price_tiers', 'organization'],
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
    if (
      !seller ||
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

    const unitPrice = this.resolveUnitPrice(product, quantity);
    if (!(unitPrice > 0)) {
      throw new BadRequestException(
        'This listing has no purchase price yet. Request a quote instead.',
      );
    }

    const buyer = await this.userRepo.findOne({ where: { id: user.id } });
    if (!buyer) throw new ForbiddenException('Buyer account not found');

    const subtotal = this.roundMoney(unitPrice * quantity);
    // Fulfilment model is snapshotted from the listing. A self-shipping seller
    // can charge a flat fee; a third-party listing is priced only after the
    // logistics company quotes the pickup→delivery distance.
    const shippingMode =
      product.shipping_mode === 'third_party' ? 'third_party' : 'self';
    const shippingAmount =
      shippingMode === 'self' ? this.roundMoney(Number(product.shipping_fee || 0)) : 0;
    const totalAmount = this.roundMoney(subtotal + shippingAmount);
    const awaitingShippingQuote = shippingMode === 'third_party';
    const initialStatus: MarketplaceOrderStatus = awaitingShippingQuote
      ? 'awaiting_shipping_quote'
      : paymentMethod === 'cod'
        ? 'confirmed'
        : 'pending_payment';
    const order = this.orderRepo.create({
      order_number: this.buildOrderNumber(),
      buyer_org_id: buyerOrgId,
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
      unit_price: unitPrice,
      subtotal,
      shipping_amount: shippingAmount,
      tax_amount: 0,
      total_amount: totalAmount,
      currency: (product.currency || 'INR').toUpperCase(),
      status: initialStatus,
      shipping_mode: shippingMode,
      payment_method: paymentMethod,
      payment_status: 'unpaid',
      payment_provider: paymentMethod === 'cod' ? 'cod' : null,
      shipping_address: address,
      notes: typeof dto?.notes === 'string' ? dto.notes.slice(0, 2000) : null,
    });
    let saved = await this.orderRepo.save(order);

    await this.auditService.log({
      organization_id: buyerOrgId,
      actor_user_id: buyer.id,
      action: 'marketplace.order_created',
      resource_type: 'marketplace_order',
      resource_id: saved.id,
      metadata: {
        seller_org_id: seller.id,
        product_id: product.id,
        quantity,
        total_amount: totalAmount,
        currency: saved.currency,
        payment_method: paymentMethod,
        shipping_mode: shippingMode,
        shipping_amount: shippingAmount,
      },
    });

    if (awaitingShippingQuote) {
      await this.notifyOrderEvent(
        saved,
        'seller',
        'Order received — shipping quote needed',
        `${saved.buyer_name} ordered ${saved.product_name}. Request a logistics partner for pickup and delivery before dispatch.`,
      );
      await this.notifyOrderEvent(
        saved,
        'buyer',
        'Order placed — shipping quote pending',
        `Your order for ${saved.product_name} is reserved. ${saved.seller_name} will arrange a logistics partner and share the distance-based shipping quote before payment.`,
      );
      return { order: this.toDto(saved), shipping_quote_required: true };
    }

    if (paymentMethod === 'online') {
      const payment = await this.createCheckout(saved);
      saved.payment_order_id = payment.order_id;
      saved.payment_provider = 'razorpay';
      saved.payment_status = 'created';
      saved = await this.orderRepo.save(saved);
      await this.notifyOrderEvent(
        saved,
        'seller',
        'New order awaiting payment',
        `${saved.buyer_name} placed an order for ${saved.product_name}.`,
      );
      return { order: this.toDto(saved), payment };
    }

    await this.notifyOrderEvent(
      saved,
      'seller',
      'New order placed',
      `${saved.buyer_name} placed a pay-on-delivery order for ${saved.product_name}.`,
    );
    await this.notifyOrderEvent(
      saved,
      'buyer',
      'Order placed',
      `Your order for ${saved.product_name} is confirmed. The seller will process it.`,
    );
    return { order: this.toDto(saved) };
  }

  async payOrder(user: any, id: string): Promise<any> {
    const order = await this.findBuyerOrder(user, id);
    if (order.payment_status === 'paid') {
      throw new BadRequestException('This order is already paid');
    }
    if (order.status === 'awaiting_shipping_quote') {
      throw new BadRequestException(
        'Wait for the seller to confirm a shipping quote. The courier charge is added to the order total before payment.',
      );
    }
    if (order.status !== 'pending_payment') {
      throw new BadRequestException(
        `This order can no longer be paid online (status: ${order.status})`,
      );
    }
    const payment = await this.createCheckout(order);
    order.payment_order_id = payment.order_id;
    order.payment_provider = 'razorpay';
    order.payment_status = 'created';
    await this.orderRepo.save(order);
    return payment;
  }

  async verifyPayment(
    user: any,
    id: string,
    data: {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    },
  ): Promise<any> {
    const order = await this.findBuyerOrder(user, id);
    if (order.payment_status === 'paid') return this.toDto(order);

    const razorpayOrderId = String(data?.razorpay_order_id || '');
    const paymentId = String(data?.razorpay_payment_id || '');
    const signature = String(data?.razorpay_signature || '');
    if (!razorpayOrderId || !paymentId || !signature) {
      throw new BadRequestException('Razorpay payment response is incomplete');
    }
    if (
      order.status !== 'pending_payment' ||
      !order.payment_order_id ||
      order.payment_order_id !== razorpayOrderId
    ) {
      throw new BadRequestException('No matching pending payment for this order');
    }

    const valid = this.paymentGateway.verifyRazorpayPaymentSignature(
      razorpayOrderId,
      paymentId,
      signature,
    );
    if (!valid) {
      order.payment_status = 'failed';
      await this.orderRepo.save(order);
      throw new BadRequestException('Razorpay payment verification failed');
    }

    let payment = await this.paymentGateway.fetchRazorpayPayment(paymentId);
    if (payment.order_id && payment.order_id !== razorpayOrderId) {
      throw new BadRequestException(
        'Razorpay payment does not match the order',
      );
    }
    const expectedSubunits = Math.round(Number(order.total_amount) * 100);
    if (Number(payment.amount) !== expectedSubunits) {
      throw new BadRequestException('Razorpay payment amount mismatch');
    }
    if (
      String(payment.currency || '').toUpperCase() !==
      String(order.currency || '').toUpperCase()
    ) {
      throw new BadRequestException('Razorpay payment currency mismatch');
    }
    if (payment.status === 'authorized') {
      // Capture through the gateway ledger (not the raw Razorpay call) so the
      // order is marked captured with its payment id. Without that bookkeeping
      // the payment can never be refunded or reconciled later.
      await this.paymentGateway.captureOrder(
        order.buyer_org_id,
        razorpayOrderId,
        paymentId,
        user.id,
      );
      payment = { ...payment, status: 'captured' };
    }
    if (payment.status !== 'captured') {
      throw new BadRequestException('Razorpay payment has not been captured');
    }

    order.payment_status = 'paid';
    order.payment_id = paymentId;
    order.paid_at = new Date();
    order.status = 'confirmed';
    const saved = await this.orderRepo.save(order);

    await this.auditService.log({
      organization_id: saved.buyer_org_id,
      actor_user_id: user.id,
      action: 'marketplace.order_paid',
      resource_type: 'marketplace_order',
      resource_id: saved.id,
      metadata: {
        seller_org_id: saved.seller_org_id,
        payment_id: paymentId,
        amount: Number(saved.total_amount),
        currency: saved.currency,
      },
    });
    await this.notifyOrderEvent(
      saved,
      'seller',
      'Order paid',
      `${saved.buyer_name} paid ${saved.currency} ${Number(saved.total_amount).toFixed(2)} for ${saved.product_name}.`,
    );
    await this.notifyOrderEvent(
      saved,
      'buyer',
      'Payment received',
      `Payment for ${saved.product_name} was received. The seller will process your order.`,
    );
    return this.toDto(saved);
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
    if (['shipped', 'delivered', 'cancelled', 'refunded'].includes(order.status)) {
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
    const saved = await this.orderRepo.save(order);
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
    const saved = await this.orderRepo.save(order);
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
   * Seller-initiated refund. Online payments are reversed through the gateway
   * ledger; a pay-on-delivery order records the refund the seller settled in
   * cash. Either way the order is closed, live courier requests are withdrawn
   * and both sides are notified.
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
      // An online payment without a gateway handle cannot be reversed here;
      // do not mark it refunded and pretend the money moved.
      throw new BadRequestException(
        'This online payment has no gateway record. Ask platform support to process the refund.',
      );
    } else {
      // Cash was collected at delivery, so the money moves outside the
      // platform; record the seller's confirmation as a manual refund.
      manual = true;
    }

    order.status = 'refunded';
    order.payment_status = 'refunded';
    const saved = await this.orderRepo.save(order);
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
        ? `${saved.seller_name} recorded a refund of ${saved.currency} ${amount.toFixed(2)} for ${saved.product_name}. Cash collected on delivery is returned directly by the seller.`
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
          wasAccepted ? 'Order cancelled after quote acceptance' : 'Shipping request withdrawn',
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
    const term = String(query?.q || '').trim().toLowerCase();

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

  async requestShipping(
    user: any,
    orderId: string,
    dto: any,
  ): Promise<any> {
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
  async quoteShipping(
    user: any,
    requestId: string,
    dto: any,
  ): Promise<any> {
    const request = await this.shippingRepo.findOne({
      where: { id: requestId },
    });
    if (
      !request ||
      request.provider_org_id !== user?.organization_id
    ) {
      throw new NotFoundException('Shipping request not found');
    }
    if (!['requested', 'quoted'].includes(request.status)) {
      throw new BadRequestException(
        `This shipping request is already ${request.status}.`,
      );
    }
    const amount = this.roundMoney(Number(dto?.quote_amount));
    if (!(amount > 0) || amount > 10000000) {
      throw new BadRequestException(
        'Quote amount must be greater than zero.',
      );
    }
    const order = await this.orderRepo.findOne({
      where: { id: request.order_id },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (['cancelled', 'refunded', 'delivered', 'shipped'].includes(order.status)) {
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
    const request = await this.shippingRepo.findOne({
      where: { id: requestId },
    });
    if (!request) throw new NotFoundException('Shipping request not found');
    const order = await this.orderRepo.findOne({
      where: { id: request.order_id },
    });
    if (!order || order.seller_org_id !== user?.organization_id) {
      throw new NotFoundException('Shipping request not found');
    }
    if (request.status !== 'quoted') {
      throw new BadRequestException(
        'Only a quoted shipping request can be accepted.',
      );
    }
    if (
      !['awaiting_shipping_quote', 'pending_payment', 'confirmed', 'processing'].includes(
        order.status,
      )
    ) {
      throw new BadRequestException(
        `A shipping charge can no longer be added to an order that is ${order.status}.`,
      );
    }
    if (order.payment_status === 'paid') {
      throw new BadRequestException(
        'This order is already paid. Cancel it and place a new order to include shipping.',
      );
    }
    const amount = this.roundMoney(Number(request.quote_amount));
    if (!(amount > 0)) {
      throw new BadRequestException('The shipping quote has no amount.');
    }

    order.shipping_amount = amount;
    order.total_amount = this.roundMoney(
      Number(order.subtotal) + Number(order.tax_amount || 0) + amount,
    );
    order.shipping_provider_name =
      request.provider_name || order.shipping_provider_name;
    order.shipping_tracking_number =
      request.tracking_number || order.shipping_tracking_number;
    if (order.status === 'awaiting_shipping_quote') {
      // Online buyers pay after the quote; COD buyers can proceed to
      // fulfilment immediately with the freight included in the COD total.
      order.status =
        order.payment_method === 'online' ? 'pending_payment' : 'confirmed';
    }
    const savedOrder = await this.orderRepo.save(order);

    request.status = 'accepted';
    request.accepted_at = new Date();
    const savedRequest = await this.shippingRepo.save(request);

    await this.auditService.log({
      organization_id: order.seller_org_id,
      actor_user_id: user.id,
      action: 'marketplace.shipping_accepted',
      resource_type: 'marketplace_order',
      resource_id: order.id,
      metadata: {
        request_id: request.id,
        quote_amount: amount,
        total_amount: Number(savedOrder.total_amount),
      },
    });
    await this.notifyOrderEvent(
      savedOrder,
      'buyer',
      'Shipping charge added',
      `${savedOrder.seller_name} confirmed ${savedOrder.shipping_provider_name || 'a logistics partner'} for ${savedOrder.product_name}. Shipping is ${savedOrder.currency} ${amount.toFixed(2)}; the order total is now ${savedOrder.currency} ${Number(savedOrder.total_amount).toFixed(2)}.`,
    );
    await this.notifyOrgManagers(
      savedRequest.provider_org_id,
      'Shipping quote accepted',
      `${savedOrder.seller_name} accepted your quote for ${savedOrder.product_name}. Pick up from ${request.pickup_address?.city || 'the seller'} and deliver to ${savedOrder.shipping_address?.city || 'the buyer'}.`,
      `/workspace/purchases?tab=shipping&request=${encodeURIComponent(savedRequest.id)}`,
    );
    return {
      request: this.shippingToDto(savedRequest, savedOrder),
      order: this.toDto(savedOrder),
    };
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
      metadata: { request_id: request.id, provider_org_id: request.provider_org_id },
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
      distance_km: request.distance_km != null ? Number(request.distance_km) : null,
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

  private async createCheckout(order: MarketplaceOrder): Promise<any> {
    const total = Number(order.total_amount);
    const gatewayOrder = await this.paymentGateway.createOrder(
      order.buyer_org_id,
      {
        provider: 'razorpay',
        amount: total,
        currency: order.currency,
        customer_email: order.buyer_email,
        customer_phone: order.buyer_phone || undefined,
        metadata: {
          purpose: 'marketplace_order',
          marketplace_order_id: order.id,
          product_id: order.product_id,
          seller_org_id: order.seller_org_id,
        },
      },
      order.buyer_user_id,
    );
    return {
      provider: 'razorpay',
      key_id: this.paymentGateway.getRazorpayCheckoutKey(),
      order_id: gatewayOrder.order_id,
      amount: Number(
        gatewayOrder.metadata?.amount_subunits || Math.round(total * 100),
      ),
      display_amount: total,
      currency: order.currency,
      name: 'IndNetGlobal',
      description: order.product_name,
      prefill: {
        name: order.buyer_name,
        email: order.buyer_email,
        contact: order.buyer_phone || undefined,
      },
    };
  }

  private resolveUnitPrice(product: Product, quantity: number): number {
    const tiers = (product.price_tiers || [])
      .filter(
        (tier) =>
          tier.is_active !== false && Number(tier.unit_price) > 0,
      )
      .sort(
        (a, b) => Number(a.min_quantity) - Number(b.min_quantity),
      );
    const matching = tiers.find(
      (tier) =>
        quantity >= Number(tier.min_quantity) &&
        (!tier.max_quantity || quantity <= Number(tier.max_quantity)),
    );
    if (matching) return Number(matching.unit_price);
    const highestBelow = [...tiers]
      .reverse()
      .find((tier) => quantity >= Number(tier.min_quantity));
    if (highestBelow) return Number(highestBelow.unit_price);
    return Number(product.base_price || 0);
  }

  private normalizeAddress(
    input?: Partial<ShippingAddress>,
  ): ShippingAddress {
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

  private toDto(order: MarketplaceOrder): any {
    return {
      ...order,
      quantity: Number(order.quantity),
      unit_price: Number(order.unit_price),
      subtotal: Number(order.subtotal),
      shipping_amount: Number(order.shipping_amount),
      tax_amount: Number(order.tax_amount),
      total_amount: Number(order.total_amount),
    };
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
