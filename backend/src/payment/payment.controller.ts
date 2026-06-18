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
  ParseUUIDPipe,
} from '@nestjs/common';
import { PaymentService } from './payment.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('api/v1/private/payment')
@UseGuards(JwtAuthGuard)
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  // ============================================================
  // Payment Term CRUD
  // ============================================================

  @Post('terms')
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
  async getTermById(@Param('id', ParseUUIDPipe) id: string) {
    return this.paymentService.getPaymentTermById(id);
  }

  @Put('terms/:id')
  async updateTerm(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.paymentService.updatePaymentTerm(id, body, req.user.id);
  }

  @Delete('terms/:id')
  async deleteTerm(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    await this.paymentService.deletePaymentTerm(id, req.user.id);
    return { message: 'Payment term deleted successfully' };
  }

  // ============================================================
  // Invoice CRUD
  // ============================================================

  @Post('invoices')
  async createInvoice(@Body() body: any, @Req() req: any) {
    return this.paymentService.createInvoice(
      {
        ...body,
        organization_id: req.user.organization_id,
      },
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

  @Get('invoices/:id')
  async getInvoice(@Param('id', ParseUUIDPipe) id: string) {
    return this.paymentService.getInvoiceById(id);
  }

  @Put('invoices/:id/status')
  async updateInvoiceStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
    @Req() req: any,
  ) {
    return this.paymentService.updateInvoiceStatus(
      id,
      body.status,
      req.user.id,
    );
  }

  @Post('invoices/:id/pay')
  async markInvoicePaid(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.paymentService.updateInvoiceStatus(id, 'paid', req.user.id);
  }

  // ============================================================
  // Payment Transaction CRUD
  // ============================================================

  @Post('payments')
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
  async getPaymentById(@Param('id', ParseUUIDPipe) id: string) {
    return this.paymentService.getPaymentById(id);
  }

  // ============================================================
  // Credit / Debit Notes
  // ============================================================

  @Post('invoices/credit-note')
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

  @Post('payments/:id/refund')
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
  async runDunning(@Req() req: any) {
    return this.paymentService.runDunning(
      req.user.organization_id,
      req.user.id,
    );
  }

  // ============================================================
  // Currency Conversion
  // ============================================================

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
      body,
      req.user.id,
    );
  }

  // ============================================================
  // Reconciliation
  // ============================================================

  @Post('reconcile')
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
