import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { BillingService } from '../services/billing.service';
import {
  CreateTenantDto,
  UpdateTenantDto,
  CreatePlanDto,
  CreateSubscriptionDto,
  UpdateSubscriptionDto,
  CreateInvoiceDto,
  CreatePaymentDto,
  RecordUsageDto,
  BulkUsageDto,
  CreditDto,
  WebhookDto,
  DunningPolicyDto,
} from '../dto/billing.dto';

@ApiTags('Multi-Tenant Billing Platform')
@ApiBearerAuth()
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  // ==================== TENANT ENDPOINTS ====================

  @Post('tenants')
  @ApiOperation({ summary: 'Create a new tenant' })
  @ApiResponse({ status: 201, description: 'Tenant created successfully' })
  async createTenant(@Body() dto: CreateTenantDto) {
    return this.billingService.createTenant(dto);
  }

  @Get('tenants')
  @ApiOperation({ summary: 'List tenants' })
  @ApiQuery({ name: 'status', required: false, enum: ['active', 'trial', 'suspended', 'cancelled', 'past_due'] })
  @ApiQuery({ name: 'billingModel', required: false, enum: ['subscription', 'usage_based', 'hybrid', 'freemium', 'one_time'] })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of tenants' })
  async listTenants(
    @Query('status') status?: string,
    @Query('billingModel') billingModel?: string,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
  ) {
    return this.billingService.listTenants({ status: status as any, billingModel: billingModel as any, limit, offset });
  }

  @Get('tenants/:id')
  @ApiOperation({ summary: 'Get a tenant by ID' })
  @ApiParam({ name: 'id', description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'Tenant details' })
  async getTenant(@Param('id', ParseUUIDPipe) id: string) {
    return this.billingService.getTenant(id);
  }

  @Get('tenants/slug/:slug')
  @ApiOperation({ summary: 'Get a tenant by slug' })
  @ApiParam({ name: 'slug', description: 'Tenant slug' })
  @ApiResponse({ status: 200, description: 'Tenant details' })
  async getTenantBySlug(@Param('slug') slug: string) {
    return this.billingService.getTenantBySlug(slug);
  }

  @Put('tenants/:id')
  @ApiOperation({ summary: 'Update a tenant' })
  @ApiParam({ name: 'id', description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'Tenant updated successfully' })
  async updateTenant(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTenantDto
  ) {
    return this.billingService.updateTenant(id, dto);
  }

  @Post('tenants/:id/suspend')
  @ApiOperation({ summary: 'Suspend a tenant' })
  @ApiParam({ name: 'id', description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'Tenant suspended' })
  async suspendTenant(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string }
  ) {
    return this.billingService.suspendTenant(id, body.reason);
  }

  @Post('tenants/:id/cancel')
  @ApiOperation({ summary: 'Cancel a tenant' })
  @ApiParam({ name: 'id', description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'Tenant cancelled' })
  async cancelTenant(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string }
  ) {
    return this.billingService.cancelTenant(id, body.reason);
  }

  // ==================== PLAN ENDPOINTS ====================

  @Post('plans')
  @ApiOperation({ summary: 'Create a new plan' })
  @ApiResponse({ status: 201, description: 'Plan created successfully' })
  async createPlan(@Body() dto: CreatePlanDto) {
    return this.billingService.createPlan(dto);
  }

  @Get('plans')
  @ApiOperation({ summary: 'List plans' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'interval', required: false, enum: ['monthly', 'yearly', 'weekly', 'daily', 'custom'] })
  @ApiQuery({ name: 'billingModel', required: false, enum: ['subscription', 'usage_based', 'hybrid', 'freemium', 'one_time'] })
  @ApiResponse({ status: 200, description: 'List of plans' })
  async listPlans(
    @Query('status') status?: string,
    @Query('interval') interval?: string,
    @Query('billingModel') billingModel?: string,
  ) {
    return this.billingService.listPlans({ status, interval: interval as any, billingModel: billingModel as any });
  }

  @Get('plans/:id')
  @ApiOperation({ summary: 'Get a plan by ID' })
  @ApiParam({ name: 'id', description: 'Plan ID' })
  @ApiResponse({ status: 200, description: 'Plan details' })
  async getPlan(@Param('id', ParseUUIDPipe) id: string) {
    return this.billingService.getPlan(id);
  }

  // ==================== SUBSCRIPTION ENDPOINTS ====================

  @Post('subscriptions')
  @ApiOperation({ summary: 'Create a new subscription' })
  @ApiResponse({ status: 201, description: 'Subscription created successfully' })
  async createSubscription(@Body() dto: CreateSubscriptionDto) {
    return this.billingService.createSubscription(dto);
  }

  @Get('tenants/:tenantId/subscriptions')
  @ApiOperation({ summary: 'List subscriptions for a tenant' })
  @ApiParam({ name: 'tenantId', description: 'Tenant ID' })
  @ApiQuery({ name: 'status', required: false, enum: ['active', 'trialing', 'past_due', 'cancelled', 'paused', 'incomplete'] })
  @ApiResponse({ status: 200, description: 'List of subscriptions' })
  async listSubscriptions(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query('status') status?: string,
  ) {
    return this.billingService.listSubscriptions(tenantId, { status: status as any });
  }

  @Get('subscriptions/:id')
  @ApiOperation({ summary: 'Get a subscription by ID' })
  @ApiParam({ name: 'id', description: 'Subscription ID' })
  @ApiResponse({ status: 200, description: 'Subscription details' })
  async getSubscription(@Param('id', ParseUUIDPipe) id: string) {
    return this.billingService.getSubscription(id);
  }

  @Put('subscriptions/:id')
  @ApiOperation({ summary: 'Update a subscription' })
  @ApiParam({ name: 'id', description: 'Subscription ID' })
  @ApiResponse({ status: 200, description: 'Subscription updated successfully' })
  async updateSubscription(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubscriptionDto
  ) {
    return this.billingService.updateSubscription(id, dto);
  }

  @Post('subscriptions/:id/cancel')
  @ApiOperation({ summary: 'Cancel a subscription' })
  @ApiParam({ name: 'id', description: 'Subscription ID' })
  @ApiQuery({ name: 'atPeriodEnd', required: false, type: Boolean })
  @ApiResponse({ status: 200, description: 'Subscription cancelled' })
  async cancelSubscription(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('atPeriodEnd', new DefaultValuePipe(true)) atPeriodEnd: boolean
  ) {
    return this.billingService.cancelSubscription(id, atPeriodEnd);
  }

  // ==================== INVOICE ENDPOINTS ====================

  @Post('invoices')
  @ApiOperation({ summary: 'Create a new invoice' })
  @ApiResponse({ status: 201, description: 'Invoice created successfully' })
  async createInvoice(@Body() dto: CreateInvoiceDto) {
    return this.billingService.createInvoice(dto);
  }

  @Post('invoices/:id/finalize')
  @ApiOperation({ summary: 'Finalize an invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({ status: 200, description: 'Invoice finalized' })
  async finalizeInvoice(@Param('id', ParseUUIDPipe) id: string) {
    return this.billingService.finalizeInvoice(id);
  }

  @Post('invoices/:id/send')
  @ApiOperation({ summary: 'Send an invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({ status: 200, description: 'Invoice sent' })
  async sendInvoice(@Param('id', ParseUUIDPipe) id: string) {
    return this.billingService.sendInvoice(id);
  }

  @Post('invoices/:id/void')
  @ApiOperation({ summary: 'Void an invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({ status: 200, description: 'Invoice voided' })
  async voidInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string }
  ) {
    return this.billingService.voidInvoice(id, body.reason);
  }

  @Get('tenants/:tenantId/invoices')
  @ApiOperation({ summary: 'List invoices for a tenant' })
  @ApiParam({ name: 'tenantId', description: 'Tenant ID' })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'pending', 'sent', 'paid', 'partially_paid', 'overdue', 'voided', 'refunded'] })
  @ApiResponse({ status: 200, description: 'List of invoices' })
  async listInvoices(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Query('status') status?: string,
  ) {
    // Would need repository method
    return [];
  }

  // ==================== PAYMENT ENDPOINTS ====================

  @Post('payments')
  @ApiOperation({ summary: 'Record a payment' })
  @ApiResponse({ status: 201, description: 'Payment recorded and processed' })
  async recordPayment(@Body() dto: CreatePaymentDto) {
    return this.billingService.recordPayment(dto);
  }

  @Post('payments/:id/refund')
  @ApiOperation({ summary: 'Refund a payment' })
  @ApiParam({ name: 'id', description: 'Payment ID' })
  @ApiResponse({ status: 200, description: 'Payment refunded' })
  async refundPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { amount?: number; reason?: string }
  ) {
    return this.billingService.refundPayment(id, body.amount, body.reason);
  }

  // ==================== USAGE ENDPOINTS ====================

  @Post('usage')
  @ApiOperation({ summary: 'Record usage' })
  @ApiResponse({ status: 201, description: 'Usage recorded' })
  async recordUsage(@Body() dto: RecordUsageDto) {
    return this.billingService.recordUsage(dto);
  }

  @Post('usage/bulk')
  @ApiOperation({ summary: 'Record bulk usage' })
  @ApiResponse({ status: 201, description: 'Bulk usage recorded' })
  async recordBulkUsage(@Body() dto: BulkUsageDto) {
    return this.billingService.recordBulkUsage(dto);
  }

  @Get('tenants/:tenantId/usage/:metric/summary')
  @ApiOperation({ summary: 'Get usage summary for a metric' })
  @ApiParam({ name: 'tenantId', description: 'Tenant ID' })
  @ApiParam({ name: 'metric', description: 'Metric name' })
  @ApiQuery({ name: 'periodStart', required: true, type: String })
  @ApiQuery({ name: 'periodEnd', required: true, type: String })
  @ApiResponse({ status: 200, description: 'Usage summary' })
  async getUsageSummary(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('metric') metric: string,
    @Query('periodStart') periodStart: string,
    @Query('periodEnd') periodEnd: string,
  ) {
    return this.billingService.getUsageSummary(tenantId, metric, new Date(periodStart), new Date(periodEnd));
  }

  // ==================== CREDITS ENDPOINTS ====================

  @Post('credits')
  @ApiOperation({ summary: 'Issue a credit' })
  @ApiResponse({ status: 201, description: 'Credit issued' })
  async issueCredit(@Body() dto: CreditDto) {
    return this.billingService.issueCredit(dto);
  }

  @Post('tenants/:tenantId/credits/apply')
  @ApiOperation({ summary: 'Apply credits to an invoice' })
  @ApiParam({ name: 'tenantId', description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'Credits applied' })
  async applyCredit(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: { amount: number; invoiceId: string }
  ) {
    return this.billingService.applyCredit(tenantId, body.amount, body.invoiceId);
  }

  // ==================== WEBHOOK ENDPOINTS ====================

  @Post('webhooks')
  @ApiOperation({ summary: 'Create a webhook' })
  @ApiResponse({ status: 201, description: 'Webhook created' })
  async createWebhook(@Body() dto: WebhookDto) {
    return this.billingService.createWebhook(dto);
  }

  @Get('tenants/:tenantId/webhooks')
  @ApiOperation({ summary: 'List webhooks for a tenant' })
  @ApiParam({ name: 'tenantId', description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'List of webhooks' })
  async listWebhooks(@Param('tenantId', ParseUUIDPipe) tenantId: string) {
    // Would need repository method
    return [];
  }

  // ==================== DUNNING ENDPOINTS ====================

  @Post('dunning-policies')
  @ApiOperation({ summary: 'Create a dunning policy' })
  @ApiResponse({ status: 201, description: 'Policy created' })
  async createDunningPolicy(@Body() dto: DunningPolicyDto) {
    return this.billingService.createDunningPolicy(dto);
  }

  // ==================== BILLING CYCLE ====================

  @Post('billing-cycle/run')
  @ApiOperation({ summary: 'Manually trigger billing cycle' })
  @ApiResponse({ status: 200, description: 'Billing cycle completed' })
  async runBillingCycle() {
    await this.billingService.runBillingCycle();
    return { message: 'Billing cycle completed' };
  }
}