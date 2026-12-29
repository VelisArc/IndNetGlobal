import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Req,
  Res,
  Query,
  Headers,
  ParseUUIDPipe,
  UseGuards,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { RazorpayCheckoutDto, PayUCheckoutDto } from './dto/checkout.dto';
import { Public } from '../auth/decorators/public.decorator';
import { PublicProfileService } from '../public-profile/public-profile.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { ProfileCompleteGuard } from '../auth/guards/profile-complete.guard';
import { requireFields, requireString } from '../utils/validation.util';
import { resolveFrontendOrigin } from '../utils/frontend-url.util';
import { PAYU_SUBSCRIPTION_ORIGIN, subscriptionPayUOrigin, subscriptionPaymentMethods } from '../utils/subscription-checkout-policy';

@Controller('api/v1')
@UseGuards(JwtAuthGuard, RolesGuard)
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
  @Roles(Role.ORG_ADMIN)
  async upgradeToPremium(
    @Req() req: any,
    @Body() body: { interval?: 'monthly' | 'yearly' },
  ) {
    if (!subscriptionPaymentMethods().razorpay) throw new BadRequestException('Razorpay checkout is unavailable');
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
  @Roles(Role.ORG_ADMIN)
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

  @Public()
  @Get('subscription/checkout/razorpay')
  getRazorpayCheckoutInfo() {
    return {
      status: 'ok',
      provider: 'razorpay',
      message:
        'Use POST /api/v1/subscription/checkout/razorpay from an authenticated session to create a checkout order.',
      create_checkout: {
        method: 'POST',
        path: '/api/v1/subscription/checkout/razorpay',
        body: {
          plan_id: 'premium',
          interval: 'monthly',
        },
        auth: 'Bearer access token required',
      },
      verify_payment: {
        method: 'POST',
        path: '/api/v1/subscription/checkout/razorpay/verify',
        body: {
          razorpay_order_id: 'order_id_from_checkout',
          razorpay_payment_id: 'payment_id_from_razorpay',
          razorpay_signature: 'signature_from_razorpay',
        },
        auth: 'Bearer access token required',
      },
    };
  }

  @Post('subscription/checkout/razorpay')
  @Roles(Role.ORG_ADMIN)
  async createRazorpayCheckout(
    @Req() req: { user: { organization_id: string; id: string } },
    @Body() body: RazorpayCheckoutDto,
  ) {
    if (!subscriptionPaymentMethods().razorpay) throw new BadRequestException('Razorpay checkout is unavailable');
    return this.subscriptionService.createRazorpayCheckout(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  @Post('subscription/checkout/razorpay/verify')
  @Roles(Role.ORG_ADMIN)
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

  @Post('subscription/checkout/payu')
  @Roles(Role.ORG_ADMIN)
  async createPayUCheckout(
    @Req() req: { user: { organization_id: string; id: string; email?: string; first_name?: string; phone?: string }; headers?: { origin?: string } },
    @Body() body: PayUCheckoutDto,
  ) {
    const user = req.user;
    if (!subscriptionPaymentMethods().payu) throw new BadRequestException('PayU checkout is unavailable');
    const callbackOrigin = subscriptionPayUOrigin(req.headers?.origin);
    return this.subscriptionService.createPayUCheckout(
      user.organization_id,
      user.id,
      {
        ...body,
        surl: callbackOrigin,
        furl: callbackOrigin,
        customer_email:
          body.customer_email || user.email || 'billing@indnetglobal.com',
        customer_name: body.customer_name || user.first_name || 'Admin',
        customer_phone: body.customer_phone || user.phone || '9876543210',
      },
    );
  }

  @Get('subscription/payment-methods')
  @Roles(Role.ORG_ADMIN)
  getSubscriptionPaymentMethods() {
    return subscriptionPaymentMethods();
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

  @Public()
  @Post('webhooks/payu')
  async payuWebhook(@Req() req: any, @Body() body: any) {
    const payload = req.body || body || {};
    return this.subscriptionService.handlePayUWebhook(payload);
  }

  @Public()
  @Post('payment/payu/return')
  async payuBrowserReturn(@Req() req: any, @Body() body: any, @Res() res: any) {
    const payload = req.body || body || {};
    const status = String(payload.status || '').toLowerCase();
    let processed = false;

    // Only a verified, successfully processed webhook payload may report
    // success. A forged POST or a hash-less request must not make the UI claim
    // that a plan was activated.
    if (payload.hash) {
      try {
        const result =
          await this.subscriptionService.handlePayUWebhook(payload);
        processed = result?.status === 'success';
      } catch {
        processed = false;
      }
    }

    // Never redirect to a URL supplied in the form body: that is an open
    // redirect. The deployment's own configured frontend is the only target.
    const redirectUrl = new URL(
      '/workspace/subscriptions',
      process.env.NODE_ENV === 'production' ? PAYU_SUBSCRIPTION_ORIGIN : resolveFrontendOrigin(),
    );
    const isSuccess = status === 'success' && processed;
    redirectUrl.searchParams.set('payment', isSuccess ? 'success' : 'failed');
    redirectUrl.searchParams.set('provider', 'payu');
    if (payload.txnid) {
      redirectUrl.searchParams.set(
        'txnid',
        String(payload.txnid).slice(0, 100),
      );
    }
    return res.redirect(303, redirectUrl.toString());
  }

  /**
   * Server-side verification of the PayU browser return payload. The frontend
   * callback route forwards the signed form fields here (server-to-server) so
   * the plan activates even when no separate PayU webhook is configured. The
   * merchant salt never leaves the backend.
   */
  @Public()
  @Post('payment/payu/verify')
  async verifyPayUBrowser(@Req() req: any, @Body() body: any) {
    const payload = req.body || body || {};
    return this.subscriptionService.verifyPayUBrowserResponse(payload);
  }

  @Get('subscription/payment-history')
  @Roles(Role.ORG_ADMIN)
  async getPaymentHistory(@Req() req: any, @Query('offset') offset?: string) {
    if (offset !== undefined && !/^\d{1,7}$/.test(offset)) {
      throw new BadRequestException('Invalid payment history offset');
    }
    return this.subscriptionService.getPaymentHistory(req.user.organization_id, Number(offset || 0));
  }

  @Get('subscription/payment-history/:id/receipt')
  @Roles(Role.ORG_ADMIN)
  async getPaymentReceipt(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.subscriptionService.getPaymentReceipt(req.user.organization_id, id);
  }

  @Post('subscription/cancel')
  @Roles(Role.ORG_ADMIN)
  async cancel(@Req() req: any, @Body() body: { immediately?: boolean }) {
    return this.subscriptionService.cancelSubscription(
      req.user.organization_id,
      body.immediately,
      req.user.id,
    );
  }

  @Post('subscription/resume')
  @Roles(Role.ORG_ADMIN)
  async resume(@Req() req: any) {
    return this.subscriptionService.resumeSubscription(
      req.user.organization_id,
      req.user.id,
    );
  }

  @Post('subscription/trial')
  @Roles(Role.ORG_ADMIN)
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
  @Roles(Role.ORG_ADMIN)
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

  @Get('admin/plans')
  @Roles(
    Role.OWNER,
    Role.SUPER_ADMIN,
    Role.PLATFORM_ADMIN,
    Role.PLATFORM_FINANCE,
    Role.PLATFORM_OPERATIONS,
  )
  async listAdminPlans() {
    return this.subscriptionService.listAllPlans();
  }

  @Post('admin/plans')
  @Roles(
    Role.OWNER,
    Role.SUPER_ADMIN,
    Role.PLATFORM_ADMIN,
    Role.PLATFORM_FINANCE,
  )
  async createPlan(
    @Body()
    body: {
      id?: string;
      name: string;
      price: number;
      currency?: string;
      interval?: 'monthly' | 'yearly';
      features: string[];
      limits: any;
      is_active?: boolean;
    },
  ) {
    return this.subscriptionService.createPlan(body);
  }

  @Put('admin/plans/:id')
  @Roles(
    Role.OWNER,
    Role.SUPER_ADMIN,
    Role.PLATFORM_ADMIN,
    Role.PLATFORM_FINANCE,
  )
  async updatePlan(@Param('id') id: string, @Body() body: any) {
    return this.subscriptionService.updatePlan(id, body);
  }

  @Post('admin/plans/:id/delete')
  @Roles(
    Role.OWNER,
    Role.SUPER_ADMIN,
    Role.PLATFORM_ADMIN,
    Role.PLATFORM_FINANCE,
  )
  async deletePlan(@Param('id') id: string) {
    return { deleted: await this.subscriptionService.deletePlan(id) };
  }

  @Post('admin/dunning/run')
  @Roles(
    Role.OWNER,
    Role.SUPER_ADMIN,
    Role.PLATFORM_ADMIN,
    Role.PLATFORM_FINANCE,
  )
  async runDunning() {
    return this.subscriptionService.runSubscriptionDunning();
  }

  @Post('admin/trials/expire')
  @Roles(
    Role.OWNER,
    Role.SUPER_ADMIN,
    Role.PLATFORM_ADMIN,
    Role.PLATFORM_FINANCE,
  )
  async expireTrials() {
    return this.subscriptionService.endExpiredTrials();
  }

  // ==================== INQUIRIES ====================

  @Post('inquiries')
  @UseGuards(ProfileCompleteGuard)
  async createInquiry(
    @Req() req: any,
    @Body()
    body: {
      supplier_org_id?: string | null;
      client_request_id?: string;
      subject: string;
      message: string;
      product_name?: string;
      quantity?: number;
      unit?: string;
      metadata?: Record<string, any>;
    },
  ) {
    // Server-controlled identity fields must win over anything in the body.
    return this.subscriptionService.createInquiry({
      ...body,
      buyer_org_id: req.user.organization_id,
      buyer_user_id: req.user.id,
    });
  }

  @Get('inquiries')
  async getMyInquiries(@Req() req: any, @Query('as') asRole: string) {
    return this.subscriptionService.getMyInquiries(
      req.user.organization_id,
      (asRole as 'buyer' | 'supplier') || 'buyer',
    );
  }

  @Get('inquiries/ecosystem')
  @UseGuards(OrgScopeGuard)
  async getProductEcosystem(@Req() req: any) {
    return this.subscriptionService.getProductEcosystem(
      req.user.organization_id,
    );
  }

  @Get('inquiries/open')
  @UseGuards(OrgScopeGuard)
  async getOpenSourcingRequests(@Req() req: any) {
    return this.subscriptionService.getOpenSourcingRequests(
      req.user.organization_id,
    );
  }

  @Post('inquiries/:id/claim')
  @UseGuards(OrgScopeGuard)
  async claimSourcingRequest(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.subscriptionService.claimSourcingRequest(
      req.user.organization_id,
      req.user.id,
      id,
    );
  }

  @Put('inquiries/:id/assign')
  @UseGuards(OrgScopeGuard)
  async assignSourcingRequest(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { supplier_org_id: string },
  ) {
    return this.subscriptionService.assignSourcingRequest(
      req.user.organization_id,
      req.user.id,
      id,
      body?.supplier_org_id,
    );
  }

  @Post('inquiries/:id/cancel')
  @UseGuards(OrgScopeGuard)
  async cancelSourcingRequest(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ) {
    return this.subscriptionService.cancelSourcingRequest(
      req.user.organization_id,
      req.user.id,
      id,
      body?.reason,
    );
  }

  @Post('inquiries/:id/decision')
  @UseGuards(OrgScopeGuard)
  async decideSourcingRequest(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { decision: 'approved' | 'rejected'; feedback?: string },
  ) {
    return this.subscriptionService.decideSourcingRequest(
      req.user.organization_id,
      req.user.id,
      id,
      body?.decision,
      body?.feedback,
    );
  }

  @Get('inquiries/:id')
  async getInquiryDetails(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.subscriptionService.getInquiryDetails(
      req.user.organization_id,
      id,
    );
  }

  @Post('inquiries/:id/reply')
  async replyToInquiry(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { message: string },
  ) {
    requireFields(body, ['message']);
    return this.subscriptionService.replyToInquiry(
      req.user.organization_id,
      req.user.id,
      id,
      requireString(body.message, 'message', {
        max: 20000,
        required: true,
      }),
    );
  }

  @Get('inquiries/:id/replies')
  async getInquiryReplies(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.subscriptionService.getInquiryReplies(
      req.user.organization_id,
      id,
    );
  }

  @Put('inquiries/:id/status')
  async updateInquiryStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
  ) {
    return this.subscriptionService.updateInquiryStatus(
      req.user.organization_id,
      id,
      body.status,
    );
  }

  @Public()
  @Get('suppliers/:id/profile')
  async getSupplierPublicProfile(@Param('id', ParseUUIDPipe) id: string) {
    const profile = await this.publicProfileService.getSupplierDiscovery(id);
    if (!profile) throw new NotFoundException('Supplier profile not found');
    return profile;
  }
}
