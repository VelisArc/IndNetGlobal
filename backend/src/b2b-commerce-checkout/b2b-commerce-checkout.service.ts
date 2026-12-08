import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  ShoppingCart,
  CartStatus,
  CartLine,
} from './entities/cart.entity';
import {
  Checkout,
  CheckoutStatus,
  PaymentMethod,
  CheckoutLine,
} from './entities/checkout.entity';
import { Organization } from '../iam/entities/organization.entity';

export interface AddCartItemDto {
  product_id?: string;
  sku?: string;
  name: string;
  quantity: number;
  unit_price: number;
  supplier_org_id?: string;
  attributes?: Record<string, any>;
}

export interface CreateCheckoutDto {
  cart_id: string;
  payment_method?: PaymentMethod;
  shipping_address?: Record<string, any>;
}

export interface ConfirmPaymentDto {
  checkout_id: string;
  payment_reference?: string;
}

@Injectable()
export class B2bCommerceCheckoutService {
  private readonly logger = new Logger(B2bCommerceCheckoutService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(ShoppingCart)
    private readonly cartRepo: Repository<ShoppingCart>,
    @InjectRepository(CartLine)
    private readonly cartLineRepo: Repository<CartLine>,
    @InjectRepository(Checkout)
    private readonly checkoutRepo: Repository<Checkout>,
    @InjectRepository(CheckoutLine)
    private readonly checkoutLineRepo: Repository<CheckoutLine>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly auditService: AuditService,
    private readonly webhooks?: WebhooksService,
  ) {}

  // ============================================================
  // CART OPERATIONS
  // ============================================================

  async getOrCreateCart(orgId: string, userId?: string): Promise<ShoppingCart> {
    let cart = await this.cartRepo.findOne({
      where: {
        organization_id: orgId,
        status: CartStatus.ACTIVE,
        buyer_user_id: userId || null,
      },
      relations: ['lines'],
    });

    if (!cart) {
      cart = this.cartRepo.create({
        organization_id: orgId,
        buyer_user_id: userId || null,
        status: CartStatus.ACTIVE,
        currency: 'INR',
        subtotal: 0,
        grand_total: 0,
      });
      cart = await this.cartRepo.save(cart);

      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: userId,
        action: 'cart.create',
        resource_type: 'shopping_cart',
        resource_id: cart.id,
      });
    }

    return cart;
  }

  async getCart(orgId: string, cartId: string): Promise<ShoppingCart> {
    const cart = await this.cartRepo.findOne({
      where: { id: cartId, organization_id: orgId },
      relations: ['lines'],
    });
    if (!cart) throw new NotFoundException('Cart not found');
    return cart;
  }

  async listCarts(orgId: string): Promise<ShoppingCart[]> {
    return this.cartRepo.find({
      where: { organization_id: orgId },
      order: { updated_at: 'DESC' },
    });
  }

  async addCartItem(
    orgId: string,
    cartId: string,
    dto: AddCartItemDto,
    userId?: string,
  ): Promise<CartLine> {
    const cart = await this.cartRepo.findOne({
      where: { id: cartId, organization_id: orgId, status: CartStatus.ACTIVE },
    });
    if (!cart) throw new NotFoundException('Active cart not found');

    const quantity = Number(dto.quantity);
    const unitPrice = Number(dto.unit_price);
    const lineTotal = Math.round(quantity * unitPrice * 100) / 100;

    const line = this.cartLineRepo.create({
      cart_id: cartId,
      organization_id: orgId,
      product_id: dto.product_id || null,
      sku: dto.sku || null,
      name: dto.name,
      quantity,
      unit_price: unitPrice,
      line_total: lineTotal,
      supplier_org_id: dto.supplier_org_id || null,
      attributes: dto.attributes || {},
    });

    const saved = await this.cartLineRepo.save(line);

    // Recompute cart totals
    await this.recomputeCartTotals(cartId, orgId);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'cart.line.add',
      resource_type: 'cart_line',
      resource_id: saved.id,
      metadata: { cart_id: cartId, product_id: dto.product_id },
    });

    return saved;
  }

  async updateCartItem(
    orgId: string,
    lineId: string,
    quantity?: number,
    userId?: string,
  ): Promise<CartLine> {
    const line = await this.cartLineRepo.findOne({
      where: { id: lineId, organization_id: orgId },
      relations: ['cart'],
    });
    if (!line) throw new NotFoundException('Cart line not found');
    if (line.cart.status !== CartStatus.ACTIVE) {
      throw new BadRequestException('Cannot modify a converted cart');
    }

    if (quantity !== undefined) {
      line.quantity = quantity;
      line.line_total = Math.round(quantity * line.unit_price * 100) / 100;
    }

    const saved = await this.cartLineRepo.save(line);
    await this.recomputeCartTotals(line.cart_id, orgId);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'cart.line.update',
      resource_type: 'cart_line',
      resource_id: lineId,
    });

    return saved;
  }

  async removeCartItem(orgId: string, lineId: string, userId?: string): Promise<void> {
    const line = await this.cartLineRepo.findOne({
      where: { id: lineId, organization_id: orgId },
      relations: ['cart'],
    });
    if (!line) throw new NotFoundException('Cart line not found');

    const cartId = line.cart_id;
    await this.cartLineRepo.remove(line);
    await this.recomputeCartTotals(cartId, orgId);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'cart.line.remove',
      resource_type: 'cart_line',
      resource_id: lineId,
    });
  }

  private async recomputeCartTotals(cartId: string, orgId: string): Promise<void> {
    const lines = await this.cartLineRepo.find({
      where: { cart_id: cartId, organization_id: orgId },
    });
    const subtotal = lines.reduce(
      (sum, l) => sum + Number(l.line_total),
      0,
    );
    const cart = await this.cartRepo.findOne({
      where: { id: cartId, organization_id: orgId },
    });
    if (cart) {
      cart.subtotal = Math.round(subtotal * 100) / 100;
      cart.grand_total = cart.subtotal - (cart.discount_total || 0);
      await this.cartRepo.save(cart);
    }
  }

  // ============================================================
  // CHECKOUT OPERATIONS
  // ============================================================

  async createCheckout(
    orgId: string,
    dto: CreateCheckoutDto,
    userId?: string,
  ): Promise<Checkout> {
    const cart = await this.cartRepo.findOne({
      where: { id: dto.cart_id, organization_id: orgId, status: CartStatus.ACTIVE },
      relations: ['lines'],
    });
    if (!cart) throw new NotFoundException('Active cart not found');
    if ((cart.lines || []).length === 0) {
      throw new BadRequestException('Cannot checkout an empty cart');
    }

    await this.dataSource.transaction(async (manager) => {
      const checkout = manager.create(Checkout, {
        organization_id: orgId,
        cart_id: dto.cart_id,
        status: CheckoutStatus.INITIATED,
        currency: cart.currency,
        subtotal: cart.subtotal,
        grand_total: cart.grand_total,
        payment_method: dto.payment_method || null,
        payment_status: 'pending',
        shipping_address: dto.shipping_address || null,
        expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000),
      });
      const savedCheckout = await manager.save(checkout);

      const checkoutLines = cart.lines.map((line) =>
        manager.create(CheckoutLine, {
          checkout_id: savedCheckout.id,
          organization_id: orgId,
          product_id: line.product_id,
          name: line.name,
          quantity: line.quantity,
          unit_price: line.unit_price,
          line_total: line.line_total,
          supplier_org_id: line.supplier_org_id,
        }),
      );
      await manager.save(checkoutLines);

      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: userId,
        action: 'checkout.create',
        resource_type: 'checkout',
        resource_id: savedCheckout.id,
        metadata: { cart_id: dto.cart_id, grand_total: savedCheckout.grand_total },
      });

      return savedCheckout;
    });

    return this.checkoutRepo.findOne({
      where: { cart_id: dto.cart_id, organization_id: orgId },
      relations: ['lines'],
    }).then((c) => {
      if (!c) throw new NotFoundException('Checkout was not created');
      return c;
    });
  }

  async getCheckout(orgId: string, checkoutId: string): Promise<Checkout> {
    const checkout = await this.checkoutRepo.findOne({
      where: { id: checkoutId, organization_id: orgId },
      relations: ['lines'],
    });
    if (!checkout) throw new NotFoundException('Checkout not found');
    return checkout;
  }

  async listCheckouts(orgId: string): Promise<Checkout[]> {
    return this.checkoutRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async selectPaymentMethod(
    orgId: string,
    checkoutId: string,
    paymentMethod: PaymentMethod,
    userId?: string,
  ): Promise<Checkout> {
    const checkout = await this.checkoutRepo.findOne({
      where: { id: checkoutId, organization_id: orgId },
    });
    if (!checkout) throw new NotFoundException('Checkout not found');
    if (checkout.status === CheckoutStatus.PAID) {
      throw new BadRequestException('Checkout already paid');
    }

    checkout.payment_method = paymentMethod;
    checkout.status = CheckoutStatus.PAYMENT_PENDING;
    const saved = await this.checkoutRepo.save(checkout);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'checkout.payment_method.select',
      resource_type: 'checkout',
      resource_id: checkoutId,
      metadata: { payment_method: paymentMethod },
    });

    return saved;
  }

  async confirmPayment(
    orgId: string,
    dto: ConfirmPaymentDto,
    userId?: string,
  ): Promise<Checkout> {
    const checkout = await this.checkoutRepo.findOne({
      where: { id: dto.checkout_id, organization_id: orgId },
    });
    if (!checkout) throw new NotFoundException('Checkout not found');
    if (checkout.payment_status === 'paid') {
      return checkout;
    }

    checkout.payment_status = 'paid';
    checkout.status = CheckoutStatus.PAID;
    checkout.paid_at = new Date();
    const saved = await this.checkoutRepo.save(checkout);

    if (this.webhooks) {
      try {
        await this.webhooks.dispatchEvent(orgId, 'checkout.paid', {
          organization_id: orgId,
          checkout_id: checkout.id,
          cart_id: checkout.cart_id,
          grand_total: checkout.grand_total,
          currency: checkout.currency,
        });
      } catch (e) {
        this.logger.warn(`Webhook emit failed: ${e.message}`);
      }
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'checkout.payment.confirm',
      resource_type: 'checkout',
      resource_id: dto.checkout_id,
      metadata: { payment_reference: dto.payment_reference },
    });

    return saved;
  }
}