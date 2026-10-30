import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Product } from '../catalog/entities/product.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { NotificationService } from '../notifications/services/notification.service';
import { PaymentGatewayService } from '../payment/payment-gateway.service';
import {
  MarketplaceOrder,
  MarketplaceOrderStatus,
} from './entities/marketplace-order.entity';

const MANAGER_ROLES = new Set([
  'owner',
  'super_admin',
  'workspace_owner',
  'org_admin',
  'procurement_manager',
]);

const SELLER_TRANSITIONS: Record<string, MarketplaceOrderStatus[]> = {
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
  ): Promise<{ order: any; payment?: any }> {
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
      shipping_amount: 0,
      tax_amount: 0,
      total_amount: subtotal,
      currency: (product.currency || 'INR').toUpperCase(),
      status: paymentMethod === 'cod' ? 'confirmed' : 'pending_payment',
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
        total_amount: subtotal,
        currency: saved.currency,
        payment_method: paymentMethod,
      },
    });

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
      payment = await this.paymentGateway.captureRazorpayPayment(
        paymentId,
        expectedSubunits,
        order.currency,
      );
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
      const action = `/workspace/purchases?order=${encodeURIComponent(order.id)}`;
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
