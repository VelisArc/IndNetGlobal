import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Req,
  Query,
  Headers,
} from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { Public } from '../auth/decorators/public.decorator';
import { PublicProfileService } from '../public-profile/public-profile.service';

@Controller('api/v1')
export class SubscriptionController {
  constructor(
    private readonly subscriptionService: SubscriptionService,
    private readonly publicProfileService: PublicProfileService,
  ) {}

  // ==================== SUBSCRIPTION ====================

  @Get('subscription')
  async getSubscription(@Req() req: any) {
    return this.subscriptionService.getSubscription(req.user.organization_id);
  }

  @Post('subscription/upgrade')
  async upgradeToPremium(
    @Req() req: any,
    @Body() body: { interval?: 'monthly' | 'yearly' },
  ) {
    return this.subscriptionService.createRazorpayCheckout(
      req.user.organization_id,
      req.user.id,
      { plan_id: 'premium', interval: body.interval },
    );
  }

  @Get('subscription/inquiry-limit')
  async checkInquiryLimit(@Req() req: any) {
    return this.subscriptionService.checkInquiryLimit(req.user.organization_id);
  }

  // ============================================================
  // Plan Management (Admin)
  // ============================================================

  @Public()
  @Get('plans')
  async listPlans() {
    return { plans: this.subscriptionService.listAllPlans() };
  }

  @Public()
  @Get('plans/compare')
  async comparePlans() {
    return { plans: this.subscriptionService.comparePlans() };
  }

  @Post('subscription/switch-plan')
  async switchPlan(
    @Req() req: any,
    @Body() body: { plan_id: string; interval?: 'monthly' | 'yearly' },
  ) {
    return this.subscriptionService.switchPlan(
      req.user.organization_id,
      body.plan_id,
      body.interval,
      req.user.id,
    );
  }

  @Post('subscription/checkout/razorpay')
  async createRazorpayCheckout(
    @Req() req: any,
    @Body() body: { plan_id?: string; interval?: 'monthly' | 'yearly' },
  ) {
    return this.subscriptionService.createRazorpayCheckout(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  @Post('subscription/checkout/razorpay/verify')
  async verifyRazorpayCheckout(
    @Req() req: any,
    @Body()
    body: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    },
  ) {
    return this.subscriptionService.verifyRazorpayCheckout(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  @Public()
  @Post('webhooks/razorpay')
  async razorpayWebhook(
    @Req() req: any,
    @Headers('x-razorpay-signature') signature: string,
    @Headers('x-razorpay-event-id') eventId?: string,
  ) {
    const rawPayload = Buffer.isBuffer(req.body)
      ? req.body.toString('utf8')
      : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body || {});
    return this.subscriptionService.handleRazorpayWebhook(
      rawPayload,
      signature,
      eventId,
    );
  }

  @Post('subscription/cancel')
  async cancel(@Req() req: any, @Body() body: { immediately?: boolean }) {
    return this.subscriptionService.cancelSubscription(
      req.user.organization_id,
      body.immediately,
      req.user.id,
    );
  }

  @Post('subscription/resume')
  async resume(@Req() req: any) {
    return this.subscriptionService.resumeSubscription(
      req.user.organization_id,
      req.user.id,
    );
  }

  @Post('subscription/trial')
  async startTrial(
    @Req() req: any,
    @Body() body: { duration_days?: number; plan_id?: string },
  ) {
    return this.subscriptionService.startTrial(
      req.user.organization_id,
      body.duration_days,
      body.plan_id,
      req.user.id,
    );
  }

  // ============================================================
  // Usage Metering
  // ============================================================

  @Get('subscription/usage')
  async getUsage(@Req() req: any) {
    return this.subscriptionService.getUsage(req.user.organization_id);
  }

  @Post('subscription/usage/increment')
  async incrementUsage(
    @Req() req: any,
    @Body()
    body: {
      resource: 'products' | 'inquiries' | 'team_members' | 'storage_mb';
      amount?: number;
    },
  ) {
    return this.subscriptionService.incrementUsage(
      req.user.organization_id,
      body.resource,
      body.amount,
    );
  }

  @Get('subscription/usage/check/:resource')
  async checkLimit(
    @Req() req: any,
    @Param('resource')
    resource: 'products' | 'inquiries' | 'team_members' | 'storage_mb',
  ) {
    return this.subscriptionService.checkResourceLimit(
      req.user.organization_id,
      resource,
    );
  }

  // ============================================================
  // Plan CRUD (Admin only)
  // ============================================================

  @Post('admin/plans')
  async createPlan(
    @Body()
    body: {
      id: string;
      name: string;
      price: number;
      currency?: string;
      interval?: 'monthly' | 'yearly';
      features: string[];
      limits: any;
    },
  ) {
    return this.subscriptionService.createPlan(body);
  }

  @Put('admin/plans/:id')
  async updatePlan(@Param('id') id: string, @Body() body: any) {
    return this.subscriptionService.updatePlan(id, body);
  }

  @Post('admin/plans/:id/delete')
  async deletePlan(@Param('id') id: string) {
    return { deleted: this.subscriptionService.deletePlan(id) };
  }

  @Post('admin/dunning/run')
  async runDunning() {
    return this.subscriptionService.runSubscriptionDunning();
  }

  @Post('admin/trials/expire')
  async expireTrials() {
    return this.subscriptionService.endExpiredTrials();
  }

  // ==================== INQUIRIES ====================

  @Post('inquiries')
  async createInquiry(
    @Req() req: any,
    @Body()
    body: {
      supplier_org_id: string;
      subject: string;
      message: string;
      product_name?: string;
      quantity?: number;
      unit?: string;
      metadata?: Record<string, any>;
    },
  ) {
    return this.subscriptionService.createInquiry({
      buyer_org_id: req.user.organization_id,
      buyer_user_id: req.user.id,
      ...body,
    });
  }

  @Get('inquiries')
  async getMyInquiries(@Req() req: any, @Query('as') asRole: string) {
    return this.subscriptionService.getMyInquiries(
      req.user.organization_id,
      (asRole as 'buyer' | 'supplier') || 'buyer',
    );
  }

  @Get('inquiries/:id')
  async getInquiryDetails(@Req() req: any, @Param('id') id: string) {
    return this.subscriptionService.getInquiryDetails(
      req.user.organization_id,
      id,
    );
  }

  @Post('inquiries/:id/reply')
  async replyToInquiry(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { message: string },
  ) {
    return this.subscriptionService.replyToInquiry(
      req.user.organization_id,
      req.user.id,
      id,
      body.message,
    );
  }

  @Get('inquiries/:id/replies')
  async getInquiryReplies(@Req() req: any, @Param('id') id: string) {
    return this.subscriptionService.getInquiryReplies(
      req.user.organization_id,
      id,
    );
  }

  @Put('inquiries/:id/status')
  async updateInquiryStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    return this.subscriptionService.updateInquiryStatus(
      req.user.organization_id,
      id,
      body.status,
    );
  }

  // ==================== PUBLIC SUPPLIER SEARCH ====================

  @Public()
  @Get('suppliers/search')
  async searchSuppliers(
    @Query()
    query: {
      search?: string;
      category?: string;
      page?: string;
      limit?: string;
    },
  ) {
    return this.publicProfileService.searchSuppliers({
      q: query.search,
      category: query.category,
      page: query.page ? parseInt(query.page, 10) : 1,
      limit: query.limit ? parseInt(query.limit, 10) : 20,
    });
  }

  @Public()
  @Get('suppliers/:id/profile')
  async getSupplierPublicProfile(@Param('id') id: string) {
    return this.publicProfileService.getSupplierDiscovery(id);
  }
}
