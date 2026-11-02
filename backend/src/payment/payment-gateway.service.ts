import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import Razorpay from 'razorpay';
import { AuditService } from '../audit/audit.service';
import { GatewayOrderEntity } from './entities';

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
  private razorpayClient?: Razorpay;

  constructor(
    @InjectRepository(GatewayOrderEntity)
    private readonly gatewayOrderRepo: Repository<GatewayOrderEntity>,
    private readonly auditService: AuditService,
  ) {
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
    switch (provider.type) {
      case 'razorpay':
        return this.createRazorpayOrder(orgId, data, actorId);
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
      const order = this.gatewayOrderRepo.create({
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
      const saved = await this.gatewayOrderRepo.save(order);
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
      metadata: saved.metadata,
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
      metadata: order.metadata,
    };
  }

  async refundViaGateway(
    orgId: string,
    data: RefundRequest,
    actorId?: string,
  ): Promise<any> {
    const order = await this.gatewayOrderRepo.findOne({
      where: {
        order_id: data.original_transaction_id,
        organization_id: orgId,
      },
    });
    if (!order)
      throw new NotFoundException(
        `Original transaction ${data.original_transaction_id} not found`,
      );
    const refundAmount = Number(data.amount);
    if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
      throw new BadRequestException('Refund amount must be a positive number');
    }
    if (!['captured', 'refunded'].includes(order.status)) {
      throw new BadRequestException(
        `Order ${order.order_id} is in status ${order.status} and cannot be refunded`,
      );
    }

    const orderAmount = Number(order.amount);
    const existingRefunds = Array.isArray(order.metadata?.refunds)
      ? order.metadata?.refunds
      : [];
    const alreadyRefunded = existingRefunds
      .filter((refund) => refund?.status !== 'failed')
      .reduce((sum, refund) => sum + Number(refund?.amount || 0), 0);
    const refundable = Math.max(
      0,
      Math.round((orderAmount - alreadyRefunded) * 100) / 100,
    );
    if (refundable <= 0) {
      throw new BadRequestException(
        `Order ${order.order_id} has already been fully refunded`,
      );
    }
    if (refundAmount > refundable + 1e-9) {
      throw new BadRequestException(
        `Refund amount exceeds the remaining refundable amount (${refundable} ${order.currency})`,
      );
    }

    const refundId = `RFD-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
    let status = 'pending';
    const refundMetadata: Record<string, any> = {};

    if (order.provider === 'razorpay') {
      const paymentId = order.metadata?.captured_payment_id;
      if (!paymentId) {
        throw new BadRequestException(
          'Captured Razorpay payment ID is required before refund',
        );
      }
      const refund = await (this.getRazorpayClient().payments as any).refund(
        paymentId,
        {
          amount: this.toCurrencySubunits(refundAmount),
          notes: { reason: data.reason },
        },
      );
      status = refund?.status || 'processed';
      refundMetadata.razorpay_refund_id = refund?.id;
    } else if (!['bank_transfer', 'upi', 'manual'].includes(order.provider)) {
      throw new BadRequestException(
        `Refund is not supported for provider ${order.provider}`,
      );
    } else {
      refundMetadata.manual_refund_required = true;
    }

    const refund = {
      refund_id: refundId,
      order_id: order.order_id,
      provider: order.provider,
      amount: refundAmount,
      currency: order.currency,
      reason: data.reason,
      status,
      provider_refund_id: refundMetadata.razorpay_refund_id || null,
      manual_required: Boolean(refundMetadata.manual_refund_required),
      created_at: new Date().toISOString(),
    };
    order.metadata = {
      ...(order.metadata || {}),
      refunds: [
        ...((order.metadata?.refunds as any[]) || []),
        {
          refund_id: refundId,
          amount: refundAmount,
          reason: data.reason,
          status,
          ...refundMetadata,
        },
      ],
    };
    const totalRefunded =
      Math.round((alreadyRefunded + refundAmount) * 100) / 100;
    order.status =
      totalRefunded >= orderAmount - 1e-9 ? 'refunded' : 'captured';
    await this.gatewayOrderRepo.save(order);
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

  /**
   * Locate the captured gateway order behind a ledger transaction and refund
   * it through the provider. Returns null when the payment never went through
   * a gateway (so callers fall back to a manual ledger entry).
   */
  async refundForLedgerTransaction(
    orgId: string,
    transaction: {
      transaction_reference?: string | null;
      reference?: string | null;
    },
    data: { amount: number; reason: string },
    actorId?: string,
  ): Promise<any> {
    const candidates = [
      transaction.transaction_reference,
      transaction.reference,
    ]
      .filter((value): value is string => Boolean(value))
      .map((value) => String(value));
    if (!candidates.length) return null;

    const orders = await this.gatewayOrderRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      take: 100,
    });
    const order = orders.find((candidate) => {
      if (candidates.includes(candidate.order_id)) return true;
      const metadata = candidate.metadata || {};
      return (
        candidates.includes(String(metadata.captured_payment_id || '')) ||
        candidates.includes(String(metadata.razorpay_order_id || ''))
      );
    });
    if (!order) return null;
    // An order that was never captured cannot be refunded at the provider;
    // the admin ledger remains the source of truth for manual settlements.
    if (!['captured', 'refunded'].includes(order.status)) return null;

    return this.refundViaGateway(
      orgId,
      {
        original_transaction_id: order.order_id,
        amount: data.amount,
        reason: data.reason,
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
}
