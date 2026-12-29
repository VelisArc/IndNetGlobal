import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, Repository } from 'typeorm';
import * as crypto from 'crypto';
import Razorpay from 'razorpay';
import { AuditService } from '../audit/audit.service';
import { GatewayOrderEntity } from './entities';
import { GatewayRefund } from './entities/gateway-refund.entity';
import { GatewayRefundLedger } from './gateway-refund-ledger';
import { GatewayRefundReviewStore, VerifiedRefundEvent } from './gateway-refund-review-store';
import { resolvePayUCallbackUrl } from '../utils/frontend-url.util';
import { subscriptionPayUCallback } from '../utils/subscription-checkout-policy';
import { matchesPayUAmount } from './payu-amount';

export interface PaymentProvider {
  id: string;
  name: string;
  type:
    | 'razorpay'
    | 'payu'
    | 'stripe'
    | 'paypal'
    | 'bank_transfer'
    | 'upi'
    | 'manual';
  enabled: boolean;
  config: Record<string, any>;
  supported_currencies: string[];
  supported_countries: string[];
  fees: { percentage: number; fixed: number; currency: string };
}

export interface GatewayOrder {
  order_id: string;
  provider: string;
  amount: number;
  currency: string;
  status:
    | 'created'
    | 'pending'
    | 'authorized'
    | 'captured'
    | 'failed'
    | 'cancelled'
    | 'expired';
  redirect_url?: string;
  payment_url?: string;
  expires_at?: string;
  metadata?: Record<string, any>;
}

export interface RefundRequest {
  original_transaction_id: string;
  amount: number;
  reason: string;
  request_id?: string;
}

@Injectable()
export class PaymentGatewayService {
  private readonly logger = new Logger(PaymentGatewayService.name);
  private readonly providers: Map<string, PaymentProvider> = new Map();
  private razorpayClient?: Razorpay;
  private readonly refundLedger: GatewayRefundLedger;
  private readonly refundReviews: GatewayRefundReviewStore;

  constructor(
    @InjectRepository(GatewayOrderEntity)
    private readonly gatewayOrderRepo: Repository<GatewayOrderEntity>,
    private readonly auditService: AuditService,
  ) {
    this.refundLedger = new GatewayRefundLedger(this.gatewayOrderRepo.manager);
    this.refundReviews = new GatewayRefundReviewStore(this.gatewayOrderRepo.manager);
    if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
      this.razorpayClient = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      });
    }
    this.registerDefaultProviders();
  }

  private registerDefaultProviders(): void {
    const razorpayConfigured = Boolean(
      process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET,
    );
    const payuConfigured = Boolean(
      process.env.PAYU_MERCHANT_KEY && process.env.PAYU_MERCHANT_SALT,
    );
    const stripeConfigured = Boolean(
      process.env.STRIPE_PUBLIC_KEY && process.env.STRIPE_SECRET_KEY,
    );
    const paypalConfigured = Boolean(process.env.PAYPAL_CLIENT_ID);
    const upiConfigured = Boolean(process.env.UPI_VPA);
    const bankConfigured = Boolean(
      process.env.BANK_ACCOUNT_NAME &&
      process.env.BANK_ACCOUNT_NUMBER &&
      process.env.BANK_IFSC &&
      process.env.BANK_NAME,
    );
    const manualPaymentsEnabled =
      process.env.MANUAL_PAYMENTS_ENABLED !== 'false';

    this.providers.set('razorpay', {
      id: 'razorpay',
      name: 'Razorpay',
      type: 'razorpay',
      enabled: razorpayConfigured,
      config: {
        key_id: process.env.RAZORPAY_KEY_ID || '',
        key_secret: process.env.RAZORPAY_KEY_SECRET ? '[configured]' : '',
      },
      supported_currencies: ['INR', 'USD', 'EUR', 'GBP'],
      supported_countries: ['IN', 'US', 'GB'],
      fees: { percentage: 2, fixed: 0, currency: 'INR' },
    });
    this.providers.set('payu', {
      id: 'payu',
      name: 'PayU',
      type: 'payu',
      enabled: payuConfigured,
      config: {
        key: process.env.PAYU_MERCHANT_KEY || '',
        salt: process.env.PAYU_MERCHANT_SALT ? '[configured]' : '',
        env: process.env.PAYU_ENV || 'prod',
      },
      supported_currencies: ['INR'],
      supported_countries: ['IN'],
      fees: { percentage: 2, fixed: 0, currency: 'INR' },
    });
    this.providers.set('stripe', {
      id: 'stripe',
      name: 'Stripe',
      type: 'stripe',
      enabled: false,
      config: {
        configured: stripeConfigured,
        public_key: process.env.STRIPE_PUBLIC_KEY || '',
        secret_key: process.env.STRIPE_SECRET_KEY ? '[configured]' : '',
      },
      supported_currencies: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'],
      supported_countries: ['US', 'GB', 'CA', 'AU', 'DE'],
      fees: { percentage: 2.9, fixed: 0.3, currency: 'USD' },
    });
    this.providers.set('paypal', {
      id: 'paypal',
      name: 'PayPal',
      type: 'paypal',
      enabled: false,
      config: {
        configured: paypalConfigured,
        client_id: process.env.PAYPAL_CLIENT_ID || '',
        sandbox: process.env.PAYPAL_SANDBOX === 'true',
      },
      supported_currencies: ['USD', 'EUR', 'GBP'],
      supported_countries: ['US', 'GB', 'DE'],
      fees: { percentage: 3.4, fixed: 0.3, currency: 'USD' },
    });
    this.providers.set('upi', {
      id: 'upi',
      name: 'UPI Direct',
      type: 'upi',
      enabled: upiConfigured,
      config: { vpa: process.env.UPI_VPA || '' },
      supported_currencies: ['INR'],
      supported_countries: ['IN'],
      fees: { percentage: 0, fixed: 0, currency: 'INR' },
    });
    this.providers.set('bank_transfer', {
      id: 'bank_transfer',
      name: 'Bank Transfer (NEFT/RTGS/IMPS)',
      type: 'bank_transfer',
      enabled: bankConfigured,
      config: {
        account_name: process.env.BANK_ACCOUNT_NAME || '',
        account_number: process.env.BANK_ACCOUNT_NUMBER ? '[configured]' : '',
        ifsc: process.env.BANK_IFSC || '',
        bank: process.env.BANK_NAME || '',
      },
      supported_currencies: ['INR', 'USD'],
      supported_countries: ['IN', 'US'],
      fees: { percentage: 0, fixed: 0, currency: 'INR' },
    });
    this.providers.set('manual', {
      id: 'manual',
      name: 'Manual Offline Payment',
      type: 'manual',
      enabled: manualPaymentsEnabled,
      config: {},
      supported_currencies: ['INR', 'USD', 'EUR', 'GBP'],
      supported_countries: ['IN', 'US', 'GB', 'EU'],
      fees: { percentage: 0, fixed: 0, currency: 'INR' },
    });
  }

  listProviders(): PaymentProvider[] {
    return Array.from(this.providers.values()).map((provider) =>
      this.sanitizeProvider(provider),
    );
  }

  getProvider(id: string): PaymentProvider | undefined {
    const provider = this.providers.get(id);
    return provider ? this.sanitizeProvider(provider) : undefined;
  }

  /**
   * Provider metadata is served to the admin console only, but configuration
   * still must not echo credentials. Even the masked "[configured]" markers
   * told callers which secrets exist, so strip secret-bearing keys entirely
   * and leave the boolean `enabled`/`configured` flags for status displays.
   */
  private sanitizeProvider(provider: PaymentProvider): PaymentProvider {
    const config: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(provider.config || {})) {
      if (/secret|password|private[_-]?key|account[_-]?number/i.test(key)) {
        continue;
      }
      config[key] = value;
    }
    return { ...provider, config: config as any };
  }

  /**
   * Metadata returned to a tenant must not include the signed checkout hash,
   * the merchant key, or the raw provider callback (which can contain payer
   * details and card metadata). These fields stay server-side.
   */
  private safeGatewayMetadata(
    metadata: Record<string, any> | null | undefined,
  ): Record<string, any> {
    const safe: Record<string, any> = { ...(metadata || {}) };
    for (const field of [
      'hash',
      'key',
      'salt',
      'payu_response',
      'razorpay_signature',
    ]) {
      delete safe[field];
    }
    return safe;
  }

  async createOrder(
    orgId: string,
    data: {
      provider: string;
      amount: number;
      currency: string;
      customer_email?: string;
      customer_phone?: string;
      metadata?: Record<string, any>;
    },
    actorId?: string,
    manager?: EntityManager,
  ): Promise<GatewayOrder> {
    const provider = this.providers.get(data.provider);
    if (!provider)
      throw new BadRequestException(
        `Unknown payment provider: ${data.provider}`,
      );
    if (!provider.enabled)
      throw new BadRequestException(
        `Provider ${provider.name} is currently disabled`,
      );
    if (!provider.supported_currencies.includes(data.currency)) {
      throw new BadRequestException(
        `Currency ${data.currency} is not supported by ${provider.name}`,
      );
    }
    if (!Number.isFinite(Number(data.amount)) || Number(data.amount) <= 0) {
      throw new BadRequestException('Payment amount must be greater than zero');
    }
    switch (provider.type) {
      case 'razorpay':
        return this.createRazorpayOrder(orgId, data, actorId, manager);
      case 'payu':
        return this.createPayUOrder(orgId, data, actorId, manager);
      case 'bank_transfer':
      case 'upi':
      case 'manual':
        return this.createOfflineOrder(orgId, provider, data, actorId);
      default:
        throw new BadRequestException(
          `${provider.name} gateway is not available in this deployment`,
        );
    }
  }

  private async createOfflineOrder(
    orgId: string,
    provider: PaymentProvider,
    data: {
      provider: string;
      amount: number;
      currency: string;
      customer_email?: string;
      customer_phone?: string;
      metadata?: Record<string, any>;
    },
    actorId?: string,
  ): Promise<GatewayOrder> {
    const orderId = this.buildOfflineOrderId(provider.id);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const paymentUrl =
      provider.type === 'upi'
        ? this.buildUpiPaymentUrl(orderId, data)
        : undefined;
    const order = this.gatewayOrderRepo.create({
      organization_id: orgId,
      order_id: orderId,
      provider: data.provider,
      amount: data.amount,
      currency: data.currency,
      status: 'pending',
      payment_url: paymentUrl,
      expires_at: expiresAt,
      metadata: {
        ...(data.metadata || {}),
        provider_type: provider.type,
        payment_instructions: this.buildOfflinePaymentInstructions(provider),
      },
    });
    const saved = await this.gatewayOrderRepo.save(order);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'payment.gateway.offline_order_created',
      resource_type: 'gateway_order',
      resource_id: orderId,
      metadata: {
        provider: data.provider,
        amount: data.amount,
        currency: data.currency,
      },
    });
    return {
      order_id: saved.order_id,
      provider: saved.provider,
      amount: Number(saved.amount),
      currency: saved.currency,
      status: saved.status as any,
      payment_url: saved.payment_url,
      expires_at: saved.expires_at?.toISOString(),
      metadata: saved.metadata,
    };
  }

  private async createRazorpayOrder(
    orgId: string,
    data: {
      provider: string;
      amount: number;
      currency: string;
      customer_email?: string;
      customer_phone?: string;
      metadata?: Record<string, any>;
    },
    actorId?: string,
    manager?: EntityManager,
  ): Promise<GatewayOrder> {
    const orders = manager?.getRepository(GatewayOrderEntity) ?? this.gatewayOrderRepo;
    const client = this.getRazorpayClient();
    const amountSubunits = this.toCurrencySubunits(data.amount);
    const receipt = this.buildRazorpayReceipt(orgId);
    const notes = this.buildRazorpayNotes({
      ...(data.metadata || {}),
      org_id: orgId,
      actor_user_id: actorId,
    });

    try {
      const razorpayOrder = await client.orders.create({
        amount: amountSubunits,
        currency: data.currency,
        receipt,
        notes,
        partial_payment: false,
      });
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      const order = orders.create({
        organization_id: orgId,
        order_id: razorpayOrder.id,
        provider: 'razorpay',
        amount: data.amount,
        currency: data.currency,
        status: 'created',
        expires_at: expiresAt,
        metadata: {
          ...(data.metadata || {}),
          receipt,
          amount_subunits: amountSubunits,
          razorpay_order_id: razorpayOrder.id,
          razorpay_status: razorpayOrder.status,
        },
      });
      const saved = await orders.save(order);
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'payment.razorpay.order_created',
        resource_type: 'gateway_order',
        resource_id: order.order_id,
        metadata: {
          amount: data.amount,
          amount_subunits: amountSubunits,
          currency: data.currency,
          receipt,
        },
      }, manager);
      return {
        order_id: saved.order_id,
        provider: saved.provider,
        amount: Number(saved.amount),
        currency: saved.currency,
        status: saved.status as any,
        expires_at: saved.expires_at?.toISOString(),
        metadata: saved.metadata,
      };
    } catch (error) {
      const gatewayMessage = this.getGatewayErrorMessage(error);
      this.logger.error(
        `Razorpay order creation failed for org ${orgId}: ${gatewayMessage}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new BadRequestException(
        `Razorpay order creation failed: ${gatewayMessage}`,
      );
    }
  }

  private async createPayUOrder(
    orgId: string,
    data: {
      provider: string;
      amount: number;
      currency: string;
      customer_email?: string;
      customer_phone?: string;
      metadata?: Record<string, any>;
    },
    actorId?: string,
    manager?: EntityManager,
  ): Promise<GatewayOrder> {
    const orders = manager?.getRepository(GatewayOrderEntity) ?? this.gatewayOrderRepo;
    const key = process.env.PAYU_MERCHANT_KEY;
    const salt = process.env.PAYU_MERCHANT_SALT;
    if (!key || !salt) {
      throw new BadRequestException(
        'PayU merchant credentials are not configured',
      );
    }

    const cleanPayUField = (val: unknown, maxLen: number) =>
      String(val ?? '')
        .replace(/[|\r\n\0]+/g, ' ')
        .trim()
        .slice(0, maxLen);

    const txnid = `tx_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const amountStr = Number(data.amount).toFixed(2);
    const productinfo = cleanPayUField(
      data.metadata?.productinfo ||
        data.metadata?.plan_name ||
        'IndNet B2B Service',
      100,
    ) || 'IndNet B2B Service';
    const firstname = cleanPayUField(data.metadata?.firstname || 'Customer', 60) || 'Customer';
    const email = cleanPayUField(
      data.customer_email || data.metadata?.email || 'customer@indnet.in',
      100,
    );
    const phone = cleanPayUField(
      data.customer_phone || data.metadata?.phone || '9999999999',
      30,
    );

    // PayU hash sequence: sha512(key|txnid|amount|productinfo|firstname|email|udf1|udf2|udf3|udf4|udf5||||||SALT)
    const udf1 = cleanPayUField(orgId, 128);
    const udf2 = cleanPayUField(actorId || '', 128);
    const udf3 = cleanPayUField(data.metadata?.plan_id || '', 128);
    const udf4 = '';
    const udf5 = '';

    const hashString = `${key}|${txnid}|${amountStr}|${productinfo}|${firstname}|${email}|${udf1}|${udf2}|${udf3}|${udf4}|${udf5}||||||${salt}`;
    const hash = crypto.createHash('sha512').update(hashString).digest('hex');

    const isProd =
      String(
        process.env.PAYU_ENV ||
          (process.env.NODE_ENV === 'production' ? 'prod' : 'test'),
      ).toLowerCase() === 'prod';
    const actionUrl = isProd
      ? 'https://secure.payu.in/_payment'
      : 'https://test.payu.in/_payment';

    // Only allow return URLs on a configured public site. The previous
    // default (`APP_BASE_URL` or a hard-coded domain) could send payers to a
    // domain this deployment does not serve, and a request-supplied URL was
    // trusted verbatim.
    const subscription = data.metadata?.purpose === 'subscription';
    const surl = subscription ? subscriptionPayUCallback(data.metadata?.surl) : resolvePayUCallbackUrl(data.metadata?.surl);
    const furl = subscription ? surl : resolvePayUCallbackUrl(
      data.metadata?.furl || data.metadata?.surl,
    );

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const order = orders.create({
      organization_id: orgId,
      order_id: txnid,
      provider: 'payu',
      amount: data.amount,
      currency: data.currency,
      status: 'created',
      expires_at: expiresAt,
      metadata: {
        ...(data.metadata || {}),
        txnid,
        key,
        hash,
        productinfo,
        firstname,
        email,
        phone,
        surl,
        furl,
        action_url: actionUrl,
        udf1,
        udf2,
        udf3,
      },
    });

    const saved = await orders.save(order);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'payment.payu.order_created',
      resource_type: 'gateway_order',
      resource_id: saved.order_id,
      metadata: {
        amount: data.amount,
        currency: data.currency,
        txnid,
      },
    }, manager);

    return {
      order_id: saved.order_id,
      provider: 'payu',
      amount: Number(saved.amount),
      currency: saved.currency,
      status: saved.status as any,
      payment_url: actionUrl,
      expires_at: saved.expires_at?.toISOString(),
      metadata: this.safeGatewayMetadata(saved.metadata),
    };
  }

  private getGatewayErrorMessage(error: unknown): string {
    const candidate =
      (error as any)?.error?.description ||
      (error as any)?.error?.reason ||
      (error as any)?.description ||
      (error as any)?.message;
    return typeof candidate === 'string' && candidate.trim()
      ? candidate.trim()
      : 'gateway rejected the order request';
  }

  getRazorpayCheckoutKey(): string {
    if (!process.env.RAZORPAY_KEY_ID) {
      throw new BadRequestException(
        'Razorpay is not configured. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET environment variables.',
      );
    }
    return process.env.RAZORPAY_KEY_ID;
  }

  async fetchRazorpayPayment(paymentId: string): Promise<any> {
    return this.getRazorpayClient().payments.fetch(paymentId);
  }

  async captureRazorpayPayment(
    paymentId: string,
    amountSubunits: number,
    currency: string,
  ): Promise<any> {
    return this.getRazorpayClient().payments.capture(
      paymentId,
      amountSubunits,
      currency,
    );
  }

  verifyRazorpayPaymentSignature(
    orderId: string,
    paymentId: string,
    signature: string,
  ): boolean {
    if (!process.env.RAZORPAY_KEY_SECRET) {
      return false;
    }
    const expected = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    return this.secureCompareHex(expected, signature);
  }

  private getRazorpayClient(): Razorpay {
    if (!this.razorpayClient) {
      throw new BadRequestException('Razorpay is not configured');
    }
    return this.razorpayClient;
  }

  private toCurrencySubunits(amount: number): number {
    return Math.round(Number(amount) * 100);
  }

  private buildRazorpayReceipt(orgId: string): string {
    return `sub_${orgId.replace(/-/g, '').slice(0, 12)}_${Date.now()
      .toString(36)
      .slice(-8)}`.slice(0, 40);
  }

  private buildRazorpayNotes(
    metadata: Record<string, any>,
  ): Record<string, string | number> {
    return Object.entries(metadata)
      .slice(0, 15)
      .reduce<Record<string, string | number>>((notes, [key, value]) => {
        if (value === undefined || value === null) return notes;
        const noteKey = key.slice(0, 256);
        if (typeof value === 'number') {
          notes[noteKey] = value;
        } else if (typeof value === 'string') {
          notes[noteKey] = value.slice(0, 256);
        } else {
          notes[noteKey] = JSON.stringify(value).slice(0, 256);
        }
        return notes;
      }, {});
  }

  private buildOfflineOrderId(providerId: string): string {
    return `OFFLINE-${providerId.toUpperCase()}-${crypto
      .randomUUID()
      .slice(0, 8)
      .toUpperCase()}`;
  }

  private buildUpiPaymentUrl(
    orderId: string,
    data: { amount: number; currency: string },
  ): string | undefined {
    const vpa = process.env.UPI_VPA;
    if (!vpa) return undefined;

    const params = new URLSearchParams({
      pa: vpa,
      pn: process.env.UPI_PAYEE_NAME || 'IndNetGlobal',
      am: Number(data.amount).toFixed(2),
      cu: data.currency,
      tn: `Order ${orderId}`,
    });
    return `upi://pay?${params.toString()}`;
  }

  private buildOfflinePaymentInstructions(
    provider: PaymentProvider,
  ): Record<string, string> {
    if (provider.type === 'bank_transfer') {
      return {
        method: 'bank_transfer',
        account_name: process.env.BANK_ACCOUNT_NAME || '',
        account_number: process.env.BANK_ACCOUNT_NUMBER ? '[configured]' : '',
        ifsc: process.env.BANK_IFSC || '',
        bank: process.env.BANK_NAME || '',
        note: 'Use the order ID as payment reference and wait for reconciliation.',
      };
    }

    if (provider.type === 'upi') {
      return {
        method: 'upi',
        vpa: process.env.UPI_VPA || '',
        note: 'Use the order ID as UPI transaction note and wait for reconciliation.',
      };
    }

    return {
      method: 'manual',
      note: 'Payment must be collected and reconciled by an authorized operator.',
    };
  }

  async captureOrder(
    orgId: string,
    orderId: string,
    paymentId: string,
    actorId?: string,
  ): Promise<any> {
    const order = await this.gatewayOrderRepo.findOne({
      where: { order_id: orderId, organization_id: orgId },
    });
    if (!order) throw new NotFoundException(`Order ${orderId} not found`);
    if (order.status !== 'created' && order.status !== 'pending') {
      throw new BadRequestException(
        `Order ${orderId} is in status ${order.status} and cannot be captured`,
      );
    }
    if (!paymentId?.trim()) {
      throw new BadRequestException('payment_id is required');
    }

    // Atomically claim the order before calling an external gateway. Without
    // this two concurrent capture requests could both pass the status check
    // and capture the same payment twice.
    const previousStatus = order.status;
    const claim = await this.gatewayOrderRepo
      .createQueryBuilder()
      .update(GatewayOrderEntity)
      .set({ status: 'authorized' })
      .where(
        'id = :id AND organization_id = :orgId AND status IN (:...allowed)',
        {
          id: order.id,
          orgId,
          allowed: ['created', 'pending'],
        },
      )
      .execute();
    if (!claim.affected) {
      throw new BadRequestException(
        `Order ${orderId} is already being processed`,
      );
    }

    try {
      if (order.provider === 'razorpay') {
        await this.captureRazorpayPayment(
          paymentId,
          this.toCurrencySubunits(Number(order.amount)),
          order.currency,
        );
      } else if (order.provider === 'payu') {
        // PayU captures payment automatically during checkout flow
      } else if (!['bank_transfer', 'upi', 'manual'].includes(order.provider)) {
        throw new BadRequestException(
          `Capture is not supported for provider ${order.provider}`,
        );
      }
    } catch (error) {
      // Release the claim so the operator can retry after a gateway failure.
      await this.gatewayOrderRepo.update(order.id, {
        status: previousStatus,
      });
      throw error;
    }

    order.status = 'captured';
    order.metadata = {
      ...(order.metadata || {}),
      captured_payment_id: paymentId,
      captured_at: new Date().toISOString(),
    };
    const saved = await this.gatewayOrderRepo.save(order);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'payment.gateway.order_captured',
      resource_type: 'gateway_order',
      resource_id: orderId,
      metadata: { payment_id: paymentId },
    });
    return {
      order_id: saved.order_id,
      provider: saved.provider,
      amount: Number(saved.amount),
      currency: saved.currency,
      status: saved.status,
      expires_at: saved.expires_at?.toISOString(),
      metadata: this.safeGatewayMetadata(saved.metadata),
    };
  }

  async cancelOrder(
    orgId: string,
    orderId: string,
    reason: string,
    actorId?: string,
  ): Promise<any> {
    const order = await this.gatewayOrderRepo.findOne({
      where: { order_id: orderId, organization_id: orgId },
    });
    if (!order) throw new NotFoundException(`Order ${orderId} not found`);
    if (['captured', 'cancelled', 'expired'].includes(order.status)) {
      throw new BadRequestException(
        `Order ${orderId} cannot be cancelled in status ${order.status}`,
      );
    }
    // Atomically claim the cancellation so a racing captureOrder (which
    // claims `authorized` first) can never be overwritten by a stale save.
    const claim = await this.gatewayOrderRepo
      .createQueryBuilder()
      .update(GatewayOrderEntity)
      .set({ status: 'cancelled' })
      .where(
        'id = :id AND organization_id = :orgId AND status IN (:...allowed)',
        {
          id: order.id,
          orgId,
          allowed: ['created', 'pending'],
        },
      )
      .execute();
    if (!claim.affected) {
      throw new BadRequestException(
        `Order ${orderId} is already being processed and cannot be cancelled`,
      );
    }
    order.status = 'cancelled';
    order.metadata = {
      ...(order.metadata || {}),
      cancelled_reason: reason,
      cancelled_at: new Date().toISOString(),
    };
    const saved = await this.gatewayOrderRepo.save(order);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'payment.gateway.order_cancelled',
      resource_type: 'gateway_order',
      resource_id: orderId,
      metadata: { reason },
    });
    return {
      order_id: saved.order_id,
      provider: saved.provider,
      amount: Number(saved.amount),
      currency: saved.currency,
      status: saved.status,
      expires_at: saved.expires_at?.toISOString(),
      metadata: saved.metadata,
    };
  }

  async getOrder(orgId: string, orderId: string): Promise<any> {
    const order = await this.gatewayOrderRepo.findOne({
      where: { order_id: orderId, organization_id: orgId },
    });
    if (!order) throw new NotFoundException(`Order ${orderId} not found`);
    return {
      order_id: order.order_id,
      provider: order.provider,
      amount: Number(order.amount),
      currency: order.currency,
      status: order.status,
      expires_at: order.expires_at?.toISOString(),
      metadata: this.safeGatewayMetadata(order.metadata),
    };
  }

  /**
   * Server-side only: fetch a gateway order with its RAW metadata (including
   * the signed PayU checkout form fields). Used by the subscription checkout
   * to reuse a live pending order. Never expose this through a controller —
   * tenant-facing reads must go through `getOrder`, which sanitizes metadata.
   */
  async getOrderForCheckout(
    orgId: string,
    orderId: string,
    manager?: EntityManager,
  ): Promise<GatewayOrderEntity | null> {
    const orders = manager?.getRepository(GatewayOrderEntity) ?? this.gatewayOrderRepo;
    const order = await orders.findOne({
      where: { order_id: orderId, organization_id: orgId },
    });
    return order || null;
  }

  private refundView(refund: GatewayRefund, orderId: string) {
    return {
      refund_id: refund.id, request_id: refund.request_id, order_id: orderId,
      provider: refund.provider, amount: Number(refund.amount), currency: refund.currency,
      reason: refund.reason, status: refund.status, provider_refund_id: refund.provider_refund_id,
      manual_required: ['bank_transfer', 'upi', 'manual'].includes(refund.provider) && refund.status === 'pending',
      created_at: refund.created_at,
    };
  }

  async refundViaGateway(orgId: string, data: RefundRequest, actorId?: string): Promise<any> {
    if (!data || typeof data.original_transaction_id !== 'string' || data.original_transaction_id.length > 100)
      throw new BadRequestException('Original gateway order ID is required');
    const { order, refund, fresh } = await this.refundLedger.reserve(orgId, data.original_transaction_id, data, actorId);
    if (!fresh) return this.refundView(refund, order.order_id);
    let status: 'pending' | 'processed' = 'pending';
    let providerId: string | null = null;
    try {
      if (order.provider === 'razorpay') {
        const result = await (this.getRazorpayClient().payments as any).refund(
          order.metadata.captured_payment_id,
          { amount: this.toCurrencySubunits(Number(refund.amount)), notes: { reason: refund.reason, refund_id: refund.id } },
        );
        providerId = result?.id || null;
        status = result?.status === 'processed' ? 'processed' : 'pending';
      } else if (order.provider === 'payu') {
        const paymentId = order.metadata.captured_payment_id || order.metadata.mihpayid || order.metadata.payu_payment_id;
        const result = await this.refundPayU(String(paymentId), Number(refund.amount), refund.id);
        providerId = result.request_id;
        status = 'pending'; // PayU acceptance requires later settlement confirmation.
      }
    } catch (error) {
      // A timeout or transport failure may occur after the provider accepted the refund.
      // Retain the reservation until an operator verifies the provider's records.
      await this.refundLedger.update(orgId, order.order_id, refund.id, { status: 'review_required' });
      this.logger.warn(`Gateway refund ${refund.id} requires provider reconciliation`);
      throw new ServiceUnavailableException({ message: 'Refund outcome requires reconciliation', refund_id: refund.id, request_id: refund.request_id });
    }
    const saved = await this.refundLedger.update(orgId, order.order_id, refund.id, { status, providerId });
    await this.auditService.log({ organization_id: orgId, actor_user_id: actorId,
      action: 'payment.gateway.refund', resource_type: 'gateway_refund', resource_id: refund.id,
      metadata: { order_id: order.order_id, amount: Number(refund.amount), reason: refund.reason, status } });
    return this.refundView(saved, order.order_id);
  }

  async listGatewayRefunds(org: string, orderId: string) {
    return (await this.refundLedger.list(org, orderId)).map(row => this.refundView(row, orderId));
  }

  /** Called only after the Razorpay raw-body signature has been verified. */
  async handleVerifiedRazorpayRefund(payload: any) {
    const status = payload?.event === 'refund.processed' ? 'processed' :
      payload?.event === 'refund.failed' ? 'failed' : null;
    if (!status) return;
    const refund = payload?.payload?.refund?.entity;
    const payment = payload?.payload?.payment?.entity;
    const identifier = (value: unknown) => typeof value === 'string' && /^[a-zA-Z0-9_]{1,100}$/.test(value);
    if (!refund || !payment || refund.entity !== 'refund' || refund.status !== status ||
        !identifier(refund.id) || !identifier(refund.payment_id) || !identifier(payment.order_id) ||
        payment.id !== refund.payment_id || payment.captured !== true ||
        !Number.isSafeInteger(refund.amount) || refund.amount <= 0 ||
        typeof refund.currency !== 'string' || !/^[A-Z]{3}$/.test(refund.currency)) {
      throw new BadRequestException('Invalid Razorpay refund notification');
    }
    const localId = typeof refund.notes?.refund_id === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(refund.notes.refund_id)
      ? refund.notes.refund_id : undefined;
    const event: VerifiedRefundEvent = { orderId: payment.order_id, paymentId: refund.payment_id,
      refundId: refund.id, localId, amount: refund.amount, currency: refund.currency, status };
    try {
      const result = await this.refundLedger.settleRazorpay(event,
        (manager, org, id) => this.auditService.log({ organization_id: org, action: 'payment.gateway.refund_settled',
          resource_type: 'gateway_refund', resource_id: id,
          metadata: { provider: 'razorpay', provider_refund_id: refund.id, status } }, manager));
      if (!result.matched) await this.refundReviews.record(event, 'unmatched');
      return result;
    } catch (error) {
      if (!(error instanceof ConflictException)) throw error;
      await this.refundReviews.record(event, 'conflict');
      return { matched: false, changed: false };
    }
  }

  listRefundReviews(status: string, page: number, limit: number) {
    return this.refundReviews.list(status, page, limit);
  }

  reviewRefundEvent(id: string, actor: string, actorOrg: string, evidence: string) {
    if (!actorOrg) throw new BadRequestException('Reviewer workspace required');
    return this.refundReviews.review(id, actor, evidence, manager => this.auditService.log({
      organization_id: actorOrg, actor_user_id: actor, action: 'payment.gateway.refund_event_reviewed',
      resource_type: 'gateway_refund_review', resource_id: id,
      metadata: { evidence: evidence.trim() },
    }, manager));
  }

  async reconcileGatewayRefund(org: string, orderId: string, refundId: string,
    input: { status: 'processed' | 'failed'; evidence: string; provider_refund_id?: string }, actor: string) {
    const evidence = typeof input.evidence === 'string' ? input.evidence.trim() : '';
    if (!['processed', 'failed'].includes(input.status) || evidence.length < 5 || evidence.length > 2000 ||
      (input.provider_refund_id != null && (typeof input.provider_refund_id !== 'string' || input.provider_refund_id.length > 200)))
      throw new BadRequestException('Final status and provider reconciliation evidence are required');
    const row = await this.refundLedger.update(org, orderId, refundId, { status: input.status,
      providerId: input.provider_refund_id, actor, evidence });
    await this.auditService.log({ organization_id: org, actor_user_id: actor, action: 'payment.gateway.refund_reconciled',
      resource_type: 'gateway_refund', resource_id: refundId, metadata: { order_id: orderId, status: input.status, evidence } });
    return this.refundView(row, orderId);
  }

  /**
   * Refund a captured PayU payment through PayU's postservice API.
   *
   * Hash sequence (PayU docs): sha512(key|cancel_refund_transaction|mihpayid|salt)
   * Amount is sent in currency units (not paise). PayU may answer immediately
   * with a request id while the bank settles asynchronously, so an accepted
   * request is reported as `pending` rather than pretending it is complete.
   */
  private async refundPayU(
    paymentId: string,
    amount: number,
    requestId: string,
  ): Promise<{ status: string; request_id: string | null }> {
    const key = process.env.PAYU_MERCHANT_KEY;
    const salt = process.env.PAYU_MERCHANT_SALT;
    if (!key || !salt) {
      throw new BadRequestException(
        'PayU merchant credentials are not configured',
      );
    }

    const isProd =
      String(
        process.env.PAYU_ENV ||
          (process.env.NODE_ENV === 'production' ? 'prod' : 'test'),
      ).toLowerCase() === 'prod';
    const endpoint = isProd
      ? 'https://info.payu.in/merchant/postservice.php?form=2'
      : 'https://test.payu.in/merchant/postservice.php?form=2';
    const hash = crypto
      .createHash('sha512')
      .update(`${key}|cancel_refund_transaction|${paymentId}|${salt}`)
      .digest('hex');
    const form = new URLSearchParams({
      key,
      command: 'cancel_refund_transaction',
      var1: paymentId,
      var2: requestId,
      var3: Number(amount).toFixed(2),
      hash,
    });

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: AbortSignal.timeout(15000),
      });
    } catch (error) {
      throw new BadRequestException(
        `PayU refund request failed: ${(error as Error)?.message || 'network error'}`,
      );
    }

    const text = await response.text();
    let payload: any = null;
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
    if (!response.ok) {
      throw new BadRequestException(
        `PayU refund rejected (HTTP ${response.status})`,
      );
    }
    if (!payload) {
      throw new BadRequestException(
        'PayU refund returned an unreadable response',
      );
    }

    const rawStatus = payload.status;
    const normalized = String(rawStatus).toLowerCase();
    const accepted =
      rawStatus === 1 ||
      rawStatus === true ||
      normalized === '1' ||
      normalized === 'success';
    if (!accepted) {
      const message =
        payload.msg || payload.message || 'provider rejected the refund';
      throw new BadRequestException(`PayU refund failed: ${message}`);
    }

    const providerRequestId = String(
      payload.request_id || payload.mihpayid || requestId,
    );
    return {
      // PayU initiates the refund synchronously but the bank settlement is
      // asynchronous; only mark it completed when PayU says so explicitly.
      status: normalized === 'success' ? 'processed' : 'pending',
      request_id: providerRequestId,
    };
  }

  /**
   * Locate the captured gateway order behind a ledger transaction and refund
   * it through the provider. Returns null when the payment never went through
   * a gateway (so callers fall back to a manual ledger entry).
   */
  async findOrderForLedgerTransaction(
    orgId: string,
    transaction: {
      transaction_reference?: string | null;
      reference?: string | null;
    },
  ): Promise<GatewayOrderEntity | null> {
    const candidates = [
      transaction.transaction_reference,
      transaction.reference,
    ]
      .filter((value): value is string => Boolean(value))
      .map((value) => String(value));
    if (!candidates.length) return null;

    const orders = await this.gatewayOrderRepo.createQueryBuilder('o')
      .where('o.organization_id = :org', { org: orgId })
      .andWhere(new Brackets(q => {
        q.where('o.order_id IN (:...candidates)', { candidates });
        candidates.forEach((value, i) => {
          const escaped = JSON.stringify(value).replace(/[!%_]/g, c => '!' + c);
          q.orWhere(`o.metadata LIKE :pattern${i} ESCAPE '!'`, { [`pattern${i}`]: `%${escaped}%` });
        });
      })).getMany();
    const matches = orders.filter((candidate) => {
      if (candidates.includes(candidate.order_id)) return true;
      const metadata = candidate.metadata || {};
      return (
        candidates.includes(String(metadata.captured_payment_id || '')) ||
        candidates.includes(String(metadata.razorpay_order_id || ''))
      );
    });
    if (matches.length > 1) throw new BadRequestException('Payment reference matches multiple gateway orders');
    return matches[0] || null;
  }

  async refundForLedgerTransaction(orgId: string,
    transaction: { transaction_reference?: string | null; reference?: string | null },
    data: { amount: number; reason: string; request_id?: string }, actorId?: string): Promise<any> {
    const order = await this.findOrderForLedgerTransaction(orgId, transaction);
    if (!order) return null;

    return this.refundViaGateway(
      orgId,
      {
        original_transaction_id: order.order_id,
        amount: data.amount,
        reason: data.reason,
        request_id: data.request_id,
      },
      actorId,
    );
  }

  calculateFees(
    providerId: string,
    amount: number,
  ): { fee: number; net: number; currency: string } {
    const provider = this.providers.get(providerId);
    if (!provider)
      throw new BadRequestException(`Unknown provider: ${providerId}`);
    const fee = (amount * provider.fees.percentage) / 100 + provider.fees.fixed;
    return {
      fee: Number(fee.toFixed(2)),
      net: Number((amount - fee).toFixed(2)),
      currency: provider.fees.currency,
    };
  }

  async verifyWebhookSignature(
    providerId: string,
    payload: string,
    signature: string,
    secret: string,
  ): Promise<boolean> {
    if (providerId === 'razorpay' || providerId === 'upi') {
      const expected = crypto
        .createHmac('sha256', secret)
        .update(payload)
        .digest('hex');
      return this.secureCompareHex(expected, signature);
    }
    if (providerId === 'payu') {
      // PayU reverse hash verification: sha512(SALT|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key)
      return this.verifyPayUWebhookHash(payload, signature, secret);
    }
    if (providerId === 'stripe') {
      const parts = signature.split(',');
      const t = parts.find((p) => p.startsWith('t='))?.slice(2);
      const v1 = parts.find((p) => p.startsWith('v1='))?.slice(3);
      if (!t || !v1) return false;
      const expected = crypto
        .createHmac('sha256', secret)
        .update(`${t}.${payload}`)
        .digest('hex');
      return this.secureCompareHex(expected, v1);
    }
    return false;
  }

  private secureCompareHex(expected: string, received?: string): boolean {
    if (!received) return false;
    try {
      const expectedBuffer = Buffer.from(expected, 'hex');
      const receivedBuffer = Buffer.from(received, 'hex');
      if (expectedBuffer.length !== receivedBuffer.length) return false;
      return crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
    } catch {
      return false;
    }
  }

  public verifyPayUWebhookHash(
    payload: any,
    receivedHash: string,
    salt: string,
  ): boolean {
    try {
      const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
      const fields = [
        data.status,
        data.email,
        data.firstname,
        data.productinfo,
        data.amount,
        data.txnid,
        data.key ?? process.env.PAYU_MERCHANT_KEY,
        data.udf1,
        data.udf2,
        data.udf3,
        data.udf4,
        data.udf5,
        data.additionalCharges,
      ];
      if (fields.some((f) => String(f ?? '').includes('|'))) return false;
      const status = data.status || '';
      const email = data.email || '';
      const firstname = data.firstname || '';
      const productinfo = data.productinfo || '';
      const amount = data.amount || '';
      const txnid = data.txnid || '';
      const key = data.key || process.env.PAYU_MERCHANT_KEY || '';
      const udf1 = data.udf1 || '';
      const udf2 = data.udf2 || '';
      const udf3 = data.udf3 || '';
      const udf4 = data.udf4 || '';
      const udf5 = data.udf5 || '';
      const additionalCharges = data.additionalCharges;

      // Reverse hash formula:
      // If additionalCharges: additionalCharges|salt|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key
      // Standard: salt|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key
      let str = '';
      if (additionalCharges) {
        str = `${additionalCharges}|${salt}|${status}||||||${udf5}|${udf4}|${udf3}|${udf2}|${udf1}|${email}|${firstname}|${productinfo}|${amount}|${txnid}|${key}`;
      } else {
        str = `${salt}|${status}||||||${udf5}|${udf4}|${udf3}|${udf2}|${udf1}|${email}|${firstname}|${productinfo}|${amount}|${txnid}|${key}`;
      }

      const calculated = crypto.createHash('sha512').update(str).digest('hex');
      return this.secureCompareHex(
        calculated.toLowerCase(),
        receivedHash.toLowerCase(),
      );
    } catch {
      return false;
    }
  }

  public async handlePayUWebhookStatus(
    txnid: string,
    status: string,
    rawPayload: any,
    expectedOrganizationId?: string,
  ): Promise<void> {
    const order = await this.gatewayOrderRepo.findOne({
      where: { order_id: txnid },
    });
    if (!order || order.provider !== 'payu') return;
    if (
      expectedOrganizationId &&
      order.organization_id !== expectedOrganizationId
    ) {
      return;
    }

    // Terminal-state guard: the webhook idempotency key includes the status,
    // so a late/duplicate `failure` event is NOT deduped against an earlier
    // `success`. It must never overwrite a captured or refunded order.
    if (['captured', 'refunded', 'cancelled', 'expired'].includes(order.status)) return;
    const saveIfOpen = () => this.gatewayOrderRepo.createQueryBuilder().update()
      .set({ status: order.status, metadata: order.metadata })
      .where('id = :id AND status IN (:...open)', { id: order.id, open: ['created', 'pending', 'authorized', 'failed'] })
      .execute();

    if (status === 'success') {
      // The signed payload amount must match the order the server created (fail closed).
      const rawAmt = rawPayload?.amount;
      const paidAmount =
        rawAmt === undefined || rawAmt === null || String(rawAmt).trim() === ''
          ? NaN
          : Number(rawAmt);
      const expectedAmount = Number(order.amount);
      if (!matchesPayUAmount(rawAmt, expectedAmount)) {
        this.logger.warn(
          `PayU webhook amount mismatch for ${txnid}: paid=${String(rawAmt)} expected=${expectedAmount}; order not captured`,
        );
        order.metadata = {
          ...(order.metadata || {}),
          payu_amount_mismatch: {
            paid: Number.isFinite(paidAmount) ? paidAmount : String(rawAmt ?? ''),
            expected: expectedAmount,
          },
          payu_response: rawPayload,
        };
        await saveIfOpen();
        return;
      }
      order.status = 'captured';
      order.metadata = {
        ...(order.metadata || {}),
        captured_payment_id: rawPayload.mihpayid || txnid,
        captured_at: new Date().toISOString(),
        bank_ref_num: rawPayload.bank_ref_num,
        mode: rawPayload.mode,
        payu_response: rawPayload,
      };
      await saveIfOpen();
    } else if (status === 'failure' || status === 'failed') {
      order.status = 'failed';
      order.metadata = {
        ...(order.metadata || {}),
        failed_at: new Date().toISOString(),
        error_message: rawPayload.error_Message || rawPayload.error,
        payu_response: rawPayload,
      };
      await saveIfOpen();
    }
  }

  async listOrdersForOrg(orgId: string): Promise<any[]> {
    const orders = await this.gatewayOrderRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      take: 50,
    });
    return orders.map((o) => ({
      order_id: o.order_id,
      provider: o.provider,
      amount: Number(o.amount),
      currency: o.currency,
      status: o.status,
      payment_id: o.metadata?.captured_payment_id || null,
      plan_id: o.metadata?.plan_id || null,
      interval: o.metadata?.interval || null,
      created_at: o.created_at,
      metadata: this.safeGatewayMetadata(o.metadata),
    }));
  }
}
