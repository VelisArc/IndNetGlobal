import {
  Controller,
  Get,
  Patch,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  Req,
  Res,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { PaymentService } from './payment.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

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

  @Get('summary')
  async getSummary(@Req() req: any) {
    return this.paymentService.getSummaryByCurrency(req.user.organization_id);
  }

  @Get('invoices/export')
  async exportInvoices(
    @Query('status') status: string,
    @Query('poId') poId: string,
    @Req() req: any,
    @Res() res: any,
  ) {
    const result = await this.paymentService.exportInvoicesCsv(
      req.user.organization_id,
      { status, poId },
      req.user.id,
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader('X-Export-Count', String(result.count));
    res.setHeader('X-Export-Truncated', String(result.truncated));
    return res.send(result.content);
  }

  @Get('invoices/recurring')
  async listRecurringInvoices(@Req() req: any) {
    return this.paymentService.listRecurringInvoices(req.user.organization_id);
  }

  @Get('invoices/recurring/:id')
  async getRecurringInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.paymentService.getRecurringInvoice(
      req.user.organization_id,
      id,
    );
  }

  @Patch('invoices/recurring/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async updateRecurringInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.paymentService.updateRecurringInvoice(
      req.user.organization_id,
      id,
      body || {},
      req.user.id,
    );
  }

  @Delete('invoices/recurring/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async deleteRecurringInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.paymentService.deleteRecurringInvoice(
      req.user.organization_id,
      id,
      req.user.id,
    );
    return { message: 'Recurring schedule deleted' };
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

  @Post('payments')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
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

  @Post('payments/:id/refund')
  @Roles(Role.ORG_ADMIN)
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
  async runDunning(
    @Req() req: any,
    @Body() body?: { notify?: boolean },
  ) {
    return this.paymentService.runDunning(
      req.user.organization_id,
      req.user.id,
      { notify: body?.notify },
    );
  }

  @Get('dunning/history')
  async dunningHistory(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.paymentService.getDunningHistory(
      req.user.organization_id,
      Number(page) || 1,
      Number(limit) || 30,
    );
  }

  // ============================================================
  // Currency Conversion & Exchange Rates
  // ============================================================

  @Get('currency/rates')
  async listRates() {
    return this.paymentService.listExchangeRates();
  }

  @Put('currency/rates')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async upsertRate(
    @Body() body: { from_currency: string; to_currency: string; rate: number },
    @Req() req: any,
  ) {
    return this.paymentService.upsertExchangeRate(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Delete('currency/rates/:id')
  @Roles(Role.ORG_ADMIN)
  async deleteRate(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    await this.paymentService.deleteExchangeRate(
      req.user.organization_id,
      id,
      req.user.id,
    );
    return { message: 'Exchange rate deleted' };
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
      body,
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
