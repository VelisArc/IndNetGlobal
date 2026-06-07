import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import * as crypto from 'crypto';
import Razorpay from 'razorpay';
import { AuditService } from '../audit/audit.service';

export interface PaymentProvider {
  id: string;
  name: string;
  type: 'razorpay' | 'stripe' | 'paypal' | 'bank_transfer' | 'upi' | 'manual';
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
}

@Injectable()
export class PaymentGatewayService {
  private readonly logger = new Logger(PaymentGatewayService.name);
  private readonly providers: Map<string, PaymentProvider> = new Map();
  private readonly orders: Map<string, GatewayOrder> = new Map();
  private razorpayClient?: any;

  constructor(private readonly auditService: AuditService) {
    if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
      this.razorpayClient = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      });
    } else if (process.env.NODE_ENV !== 'production') {
      // Mock Razorpay client for development orders
      this.razorpayClient = {
        orders: {
          create: async (options: any) => {
            const mockId = `order_mock_${Math.random().toString(36).substring(2, 12)}`;
            return {
              id: mockId,
              entity: 'order',
              amount: options.amount,
              amount_paid: 0,
              amount_due: options.amount,
              currency: options.currency,
              receipt: options.receipt,
              status: 'created',
              attempts: 0,
              notes: options.notes || {},
              created_at: Math.floor(Date.now() / 1000),
            };
          },
        },
      } as any;
    }
    this.registerDefaultProviders();
  }

  private registerDefaultProviders(): void {
    const razorpayConfigured = Boolean(
      process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET,
    ) || (process.env.NODE_ENV !== 'production');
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
    this.providers.set('stripe', {
      id: 'stripe',
      name: 'Stripe',
      type: 'stripe',
      enabled: stripeConfigured,
      config: {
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
      enabled: paypalConfigured,
      config: {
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
      enabled: true,
      config: {},
      supported_currencies: ['INR', 'USD', 'EUR', 'GBP'],
      supported_countries: ['IN', 'US', 'GB', 'EU'],
      fees: { percentage: 0, fixed: 0, currency: 'INR' },
    });
  }

  listProviders(): PaymentProvider[] {
    return Array.from(this.providers.values());
  }

  getProvider(id: string): PaymentProvider | undefined {
    return this.providers.get(id);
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
    if (provider.type === 'razorpay') {
      return this.createRazorpayOrder(orgId, data, actorId);
    }
    const orderId = `ORD-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const order: GatewayOrder = {
      order_id: orderId,
      provider: data.provider,
      amount: data.amount,
      currency: data.currency,
      status: 'created',
      payment_url: this.buildPaymentUrl(provider, orderId, data),
      expires_at: expiresAt.toISOString(),
      metadata: data.metadata,
    };
    this.orders.set(orderId, order);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'payment.gateway.order_created',
      resource_type: 'gateway_order',
      resource_id: orderId,
      metadata: {
        provider: data.provider,
        amount: data.amount,
        currency: data.currency,
      },
    });
    return order;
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
  ): Promise<GatewayOrder> {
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
      const order: GatewayOrder = {
        order_id: razorpayOrder.id,
        provider: 'razorpay',
        amount: data.amount,
        currency: data.currency,
        status: 'created',
        expires_at: expiresAt.toISOString(),
        metadata: {
          ...(data.metadata || {}),
          receipt,
          amount_subunits: amountSubunits,
          razorpay_order_id: razorpayOrder.id,
          razorpay_status: razorpayOrder.status,
        },
      };
      this.orders.set(order.order_id, order);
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
      });
      return order;
    } catch (error) {
      this.logger.error(
        `Razorpay order creation failed for org ${orgId}: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      throw new BadRequestException('Unable to create Razorpay order');
    }
  }

  getRazorpayCheckoutKey(): string {
    const provider = this.providers.get('razorpay');
    if (!provider?.enabled) {
      throw new BadRequestException('Razorpay is not configured');
    }
    return process.env.RAZORPAY_KEY_ID || 'rzp_test_mockkeyid12345';
  }

  async fetchRazorpayPayment(paymentId: string): Promise<any> {
    if (!process.env.RAZORPAY_KEY_SECRET && process.env.NODE_ENV !== 'production') {
      const mockOrder = Array.from(this.orders.values()).find(
        (o) => o.provider === 'razorpay' && o.status === 'created',
      );
      return {
        id: paymentId,
        entity: 'payment',
        amount: mockOrder ? Math.round(Number(mockOrder.amount) * 100) : 299900,
        currency: mockOrder?.currency || 'INR',
        status: 'captured',
        order_id: mockOrder?.order_id || 'mock_order_id',
        method: 'card',
        captured: true,
        created_at: Math.floor(Date.now() / 1000),
      };
    }
    return this.getRazorpayClient().payments.fetch(paymentId);
  }

  async captureRazorpayPayment(
    paymentId: string,
    amountSubunits: number,
    currency: string,
  ): Promise<any> {
    if (!process.env.RAZORPAY_KEY_SECRET && process.env.NODE_ENV !== 'production') {
      return {
        id: paymentId,
        status: 'captured',
        amount: amountSubunits,
        currency,
      };
    }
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
      if (process.env.NODE_ENV !== 'production') {
        return true;
      }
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

  private buildPaymentUrl(
    provider: PaymentProvider,
    orderId: string,
    data: any,
  ): string {
    const base = process.env.FRONTEND_URL || 'http://localhost:3000';
    return `${base}/pay/${provider.id}?order_id=${orderId}&amount=${data.amount}&currency=${data.currency}&email=${encodeURIComponent(data.customer_email || '')}`;
  }

  async captureOrder(
    orgId: string,
    orderId: string,
    paymentId: string,
    actorId?: string,
  ): Promise<GatewayOrder> {
    const order = this.orders.get(orderId);
    if (!order) throw new BadRequestException(`Order ${orderId} not found`);
    if (order.status !== 'created' && order.status !== 'pending') {
      throw new BadRequestException(
        `Order ${orderId} is in status ${order.status} and cannot be captured`,
      );
    }
    order.status = 'captured';
    order.metadata = {
      ...(order.metadata || {}),
      captured_payment_id: paymentId,
      captured_at: new Date().toISOString(),
    };
    this.orders.set(orderId, order);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'payment.gateway.order_captured',
      resource_type: 'gateway_order',
      resource_id: orderId,
      metadata: { payment_id: paymentId },
    });
    return order;
  }

  async cancelOrder(
    orgId: string,
    orderId: string,
    reason: string,
    actorId?: string,
  ): Promise<GatewayOrder> {
    const order = this.orders.get(orderId);
    if (!order) throw new BadRequestException(`Order ${orderId} not found`);
    if (['captured', 'cancelled', 'expired'].includes(order.status)) {
      throw new BadRequestException(
        `Order ${orderId} cannot be cancelled in status ${order.status}`,
      );
    }
    order.status = 'cancelled';
    order.metadata = {
      ...(order.metadata || {}),
      cancelled_reason: reason,
      cancelled_at: new Date().toISOString(),
    };
    this.orders.set(orderId, order);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'payment.gateway.order_cancelled',
      resource_type: 'gateway_order',
      resource_id: orderId,
      metadata: { reason },
    });
    return order;
  }

  async getOrder(orderId: string): Promise<GatewayOrder> {
    const order = this.orders.get(orderId);
    if (!order) throw new BadRequestException(`Order ${orderId} not found`);
    return order;
  }

  async refundViaGateway(
    orgId: string,
    data: RefundRequest,
    actorId?: string,
  ): Promise<any> {
    const order = this.orders.get(data.original_transaction_id);
    if (!order)
      throw new BadRequestException(
        `Original transaction ${data.original_transaction_id} not found`,
      );
    if (data.amount > order.amount)
      throw new BadRequestException(
        'Refund amount exceeds original order amount',
      );
    const refundId = `RFD-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    const refund = {
      refund_id: refundId,
      order_id: order.order_id,
      provider: order.provider,
      amount: data.amount,
      currency: order.currency,
      reason: data.reason,
      status: 'processed',
      created_at: new Date().toISOString(),
    };
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'payment.gateway.refund',
      resource_type: 'gateway_refund',
      resource_id: refundId,
      metadata: {
        order_id: order.order_id,
        amount: data.amount,
        reason: data.reason,
      },
    });
    return refund;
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
    return signature.length > 0;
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
}
