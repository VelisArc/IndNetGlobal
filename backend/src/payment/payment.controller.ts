import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
  ParseUUIDPipe,
} from '@nestjs/common';
import { PaymentService } from './payment.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { Idempotent } from '../idempotency/idempotent.decorator';
import { IdempotencyInterceptor } from '../idempotency/interceptors/idempotency.interceptor';

@Controller('api/v1/private/payment')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  // ============================================================
  // Payment Term CRUD
  // ============================================================

  @Post('terms')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createTerm(@Body() body: any, @Req() req: any) {
    return this.paymentService.createPaymentTerm({
      organization_id: req.user.organization_id,
      name: body.name,
      type: body.type,
      days: body.days,
      is_default: body.is_default,
    });
  }

  @Get('terms')
  async getTerms(@Req() req: any) {
    return this.paymentService.getPaymentTerms(req.user.organization_id);
  }

  @Get('terms/:id')
  async getTermById(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.paymentService.getPaymentTermById(id, req.user.organization_id);
  }

  @Put('terms/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async updateTerm(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.paymentService.updatePaymentTerm(
      id,
      body,
      req.user.id,
      req.user.organization_id,
    );
  }

  @Delete('terms/:id')
  @Roles(Role.ORG_ADMIN)
  async deleteTerm(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    await this.paymentService.deletePaymentTerm(
      id,
      req.user.id,
      req.user.organization_id,
    );
    return { message: 'Payment term deleted successfully' };
  }

  // ============================================================
  // Invoice CRUD
  // ============================================================

  @Post('invoices')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createInvoice(@Body() body: any, @Req() req: any) {
    return this.paymentService.createInvoice(
      {
        ...body,
        organization_id: req.user.organization_id,
      },
      req.user.id,
    );
  }

  @Post('invoices/from-po/:poId')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createInvoiceFromPo(
    @Param('poId', ParseUUIDPipe) poId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.paymentService.createInvoiceFromPo(
      req.user.organization_id,
      poId,
      body || {},
      req.user.id,
    );
  }

  @Get('invoices')
  async getInvoices(
    @Query('status') status: string,
    @Query('poId') poId: string,
    @Req() req: any,
  ) {
    return this.paymentService.getInvoices(req.user.organization_id, {
      status,
      poId,
    });
  }

  @Get('invoices/recurring')
  async getRecurringInvoices(@Req() req: any) {
    return this.paymentService.getRecurringInvoices(req.user.organization_id);
  }

  @Get('invoices/:id')
  async getInvoice(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.paymentService.getInvoiceById(id, req.user.organization_id);
  }

  @Put('invoices/:id/status')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async updateInvoiceStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
    @Req() req: any,
  ) {
    return this.paymentService.updateInvoiceStatus(
      id,
      body.status,
      req.user.id,
      req.user.organization_id,
    );
  }

  @Post('invoices/:id/pay')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async markInvoicePaid(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.paymentService.updateInvoiceStatus(
      id,
      'paid',
      req.user.id,
      req.user.organization_id,
    );
  }

  // ============================================================
  // Payment Transaction CRUD
  // ============================================================

  /**
   * Records a payment against an invoice.
   *
   * The route is idempotent: a client that retries after a network timeout
   * sends the same `Idempotency-Key` and receives the original receipt
   * instead of posting the payment twice.
   */
  @Post('payments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @Idempotent({ resourceType: 'payment' })
  @UseInterceptors(IdempotencyInterceptor)
  async recordPayment(@Body() body: any, @Req() req: any) {
    return this.paymentService.recordPayment(
      {
        ...body,
        organization_id: req.user.organization_id,
      },
      req.user.id,
    );
  }

  @Get('payments')
  async getPayments(
    @Query('invoiceId') invoiceId: string,
    @Query('poId') poId: string,
    @Req() req: any,
  ) {
    return this.paymentService.getPayments(req.user.organization_id, {
      invoiceId,
      poId,
    });
  }

  @Get('payments/:id')
  async getPaymentById(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.paymentService.getPaymentById(id, req.user.organization_id);
  }

  // ============================================================
  // Credit / Debit Notes
  // ============================================================

  @Post('invoices/credit-note')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createCreditNote(
    @Body()
    body: {
      original_invoice_id: string;
      amount: number;
      reason: string;
      notes?: string;
      line_items?: any[];
    },
    @Req() req: any,
  ) {
    return this.paymentService.createCreditNote(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Post('invoices/debit-note')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createDebitNote(
    @Body()
    body: {
      original_invoice_id: string;
      amount: number;
      reason: string;
      notes?: string;
    },
    @Req() req: any,
  ) {
    return this.paymentService.createDebitNote(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  // ============================================================
  // Refunds
  // ============================================================

  /**
   * Refunds a recorded payment.
   *
   * A refund is money moving backwards, so a retried request must not issue
   * it twice. The key makes the second attempt replay the first receipt.
   */
  @Post('payments/:id/refund')
  @Roles(Role.ORG_ADMIN)
  @Idempotent({ resourceType: 'payment_refund' })
  @UseInterceptors(IdempotencyInterceptor)
  async refundPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { amount: number; reason: string },
    @Req() req: any,
  ) {
    return this.paymentService.refundPayment(
      req.user.organization_id,
      id,
      body,
      req.user.id,
    );
  }

  // ============================================================
  // Tax Line Items
  // ============================================================

  @Post('invoices/:id/tax-line')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async addTaxLine(
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      tax_type: string;
      tax_rate: number;
      taxable_amount: number;
      notes?: string;
    },
    @Req() req: any,
  ) {
    return this.paymentService.addTaxLineItem(
      req.user.organization_id,
      id,
      body,
      req.user.id,
    );
  }

  @Post('payments/batch')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async processBatchPayment(
    @Body()
    body: {
      invoice_ids: string[];
      payment_method: string;
      reference_prefix?: string;
      notes?: string;
    },
    @Req() req: any,
  ) {
    return this.paymentService.processBatchPayment(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Get('tax-summary')
  async getTaxSummary(@Req() req: any) {
    return this.paymentService.getTaxSummary(req.user.organization_id);
  }

  // ============================================================
  // Aging Report
  // ============================================================

  @Get('aging-report')
  async agingReport(@Req() req: any, @Query('asOfDate') asOfDate?: string) {
    return this.paymentService.getAgingReport(
      req.user.organization_id,
      asOfDate,
    );
  }

  // ============================================================
  // Dunning
  // ============================================================

  @Post('dunning/run')
  @Roles(Role.ORG_ADMIN)
  async runDunning(@Req() req: any) {
    return this.paymentService.runDunning(
      req.user.organization_id,
      req.user.id,
    );
  }

  // ============================================================
  // Currency Conversion
  // ============================================================

  @Get('currency/rates')
  async getExchangeRates() {
    return this.paymentService.getExchangeRates();
  }

  @Post('currency/rates')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async upsertExchangeRate(
    @Body()
    body: { from_currency: string; to_currency: string; rate: number },
    @Req() req: any,
  ) {
    return this.paymentService.upsertExchangeRate(
      body.from_currency,
      body.to_currency,
      body.rate,
      req.user.organization_id,
      req.user.id,
    );
  }

  @Post('currency/convert')
  async convertCurrency(
    @Body()
    body: {
      amount: number;
      from: string;
      to: string;
      rates?: Record<string, number>;
    },
  ) {
    return this.paymentService.convertCurrency(
      body.amount,
      body.from,
      body.to,
      body.rates,
    );
  }

  // ============================================================
  // Prepayments
  // ============================================================

  @Post('prepayments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createPrepayment(
    @Body()
    body: {
      po_id: string;
      supplier_name: string;
      amount: number;
      currency?: string;
      notes?: string;
    },
    @Req() req: any,
  ) {
    return this.paymentService.createPrepayment(
      req.user.organization_id,
      {
        poId: body.po_id,
        supplier_name: body.supplier_name,
        amount: body.amount,
        currency: body.currency,
        notes: body.notes,
      },
      req.user.id,
    );
  }

  // ============================================================
  // Reconciliation
  // ============================================================

  @Post('reconcile')
  @Roles(Role.ORG_ADMIN)
  async reconcilePayments(
    @Body()
    body: {
      bank_transactions: Array<{
        reference: string;
        amount: number;
        date: string;
        counterparty?: string;
      }>;
    },
    @Req() req: any,
  ) {
    return this.paymentService.reconcilePayments(
      req.user.organization_id,
      body.bank_transactions,
      req.user.id,
    );
  }

  // ============================================================
  // Recurring Invoices
  // ============================================================

  @Post('invoices/recurring')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createRecurringInvoice(
    @Body()
    body: {
      template_invoice_id: string;
      frequency: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
      start_date: string;
      end_date?: string;
      day_of_month?: number;
      supplier_name?: string;
    },
    @Req() req: any,
  ) {
    return this.paymentService.createRecurringInvoice(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Post('invoices/recurring/:id/toggle')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async toggleRecurringInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.paymentService.toggleRecurringInvoice(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }

  @Post('invoices/recurring/run')
  @Roles(Role.ORG_ADMIN)
  async runRecurringSweep(@Req() req: any) {
    return this.paymentService.processRecurringInvoices(
      req.user.organization_id,
    );
  }

  // ============================================================
  // Invoice Receipt
  // ============================================================

  @Get('invoices/:id/receipt')
  async getInvoiceReceipt(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.paymentService.generateInvoiceReceipt(
      req.user.organization_id,
      id,
    );
  }
}
