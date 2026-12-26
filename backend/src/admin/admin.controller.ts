import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { AdminService } from './admin.service';
import { DataSource } from 'typeorm';
import { JobHealthService } from '../observability/job-health.service';
import { MetricsService } from '../observability/metrics.service';
import { probeBackups, resolveIntegrationStatus } from './monitoring.util';
import {
  PLATFORM_ADMIN_ROLES,
  PLATFORM_AUDIT_ROLES,
  PLATFORM_OPERATIONS_ROLES,
  PLATFORM_PAYMENT_ROLES,
  PLATFORM_REFUND_ROLES,
  PLATFORM_READ_ROLES,
  PLATFORM_SUPPORT_ROLES,
  PLATFORM_TEAM_READ_ROLES,
  PLATFORM_USER_READ_ROLES,
} from './platform-team.constants';
import { OwnerActionCenterService } from './owner-action-center.service';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reject malformed identifiers before they reach a uuid-typed column. */
function assertOptionalUuid(value: unknown, field: string): void {
  if (value === undefined || value === null || value === '') return;
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw new BadRequestException(`${field} must be a valid UUID`);
  }
}

/**
 * Platform administration API with owner, administrator, and read-only staff
 * access. Internal team administration remains owner-only.
 */
@Controller('api/v1/private/admin')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Roles(...PLATFORM_READ_ROLES)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly metricsService: MetricsService,
    private readonly jobHealth: JobHealthService,
    private readonly dataSource: DataSource,
    private readonly actionCenter: OwnerActionCenterService,
  ) {}

  @Get('monitoring')
  @Roles(...PLATFORM_READ_ROLES)
  async monitoring() {
    let database: { status: string; latency_ms: number | null } = {
      status: 'unknown',
      latency_ms: null,
    };
    const startedAt = Date.now();
    try {
      await this.dataSource.query('SELECT 1');
      database = { status: 'healthy', latency_ms: Date.now() - startedAt };
    } catch {
      database = { status: 'unavailable', latency_ms: Date.now() - startedAt };
    }
    const configured = (value: unknown) => Boolean(value);
    const emailConfigured =
      configured(process.env.RESEND_API_KEY) ||
      Boolean(
        process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS,
      );
    const redisConfigured = configured(process.env.REDIS_URL);
    const razorpayConfigured = Boolean(
      process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET,
    );
    const payuConfigured = Boolean(
      process.env.PAYU_MERCHANT_KEY && process.env.PAYU_MERCHANT_SALT,
    );
    const stripeConfigured = Boolean(
      process.env.STRIPE_PUBLIC_KEY && process.env.STRIPE_SECRET_KEY,
    );
    const paypalConfigured = Boolean(
      process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET,
    );
    const upiConfigured = Boolean(process.env.UPI_VPA);
    const bankConfigured = Boolean(
      process.env.BANK_ACCOUNT_NAME &&
      process.env.BANK_ACCOUNT_NUMBER &&
      process.env.BANK_IFSC &&
      process.env.BANK_NAME,
    );
    const manualPaymentsEnabled =
      process.env.MANUAL_PAYMENTS_ENABLED !== 'false';
    const backups = probeBackups();
    const integration = (
      id: string,
      name: string,
      isConfigured: boolean,
      note: string,
      live = false,
    ) => ({
      id,
      name,
      status: resolveIntegrationStatus(
        id,
        isConfigured,
        database.status,
        manualPaymentsEnabled,
      ),
      check_type: live ? 'live_probe' : 'configuration',
      latency_ms: id === 'database' ? database.latency_ms : null,
      note,
    });
    return {
      captured_at: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
      integrations: [
        integration(
          'backend',
          'Backend API',
          true,
          'This authenticated monitoring request reached the API.',
          true,
        ),
        integration(
          'database',
          'PostgreSQL database',
          database.status === 'healthy',
          'Checked using SELECT 1.',
          true,
        ),
        {
          ...integration(
            'backups',
            'Database backups',
            backups.status === 'healthy',
            backups.note,
            true,
          ),
          last_backup_at: backups.last_backup_at,
          age_hours: backups.age_hours,
          size_bytes: backups.size_bytes,
        },
        integration(
          'email',
          'Email delivery (Resend / SMTP)',
          emailConfigured,
          emailConfigured
            ? 'Credentials are configured; delivery-provider reachability is not probed here.'
            : 'No email provider credentials configured.',
        ),
        integration(
          'redis',
          'Redis / realtime adapter',
          redisConfigured,
          redisConfigured
            ? 'Redis URL is configured; adapter connectivity is not exposed as a live health probe.'
            : 'Redis is not configured; realtime runs in single-instance mode.',
        ),
        integration(
          'payu',
          'PayU hosted checkout',
          payuConfigured,
          payuConfigured
            ? 'Merchant credentials are configured; SHA-512 form redirection ready.'
            : 'PayU merchant key or salt not configured.',
        ),
        integration(
          'razorpay',
          'Razorpay',
          razorpayConfigured,
          razorpayConfigured
            ? 'Credentials are configured; provider API reachability is not probed.'
            : 'Razorpay credentials are incomplete.',
        ),
        integration(
          'stripe',
          'Stripe',
          stripeConfigured,
          stripeConfigured
            ? 'Credentials are configured; provider API reachability is not probed.'
            : 'Stripe credentials are incomplete.',
        ),
        integration(
          'paypal',
          'PayPal',
          paypalConfigured,
          paypalConfigured
            ? `Credentials are configured (${process.env.PAYPAL_SANDBOX === 'true' ? 'sandbox' : 'live'} mode); provider reachability is not probed.`
            : 'PayPal credentials are incomplete.',
        ),
        integration(
          'upi',
          'UPI payments',
          upiConfigured,
          upiConfigured
            ? 'VPA is configured; payment processing is not probed.'
            : 'UPI VPA is not configured.',
        ),
        integration(
          'bank_transfer',
          'Bank transfer',
          bankConfigured,
          bankConfigured
            ? 'Bank details are configured; settlement is not probed.'
            : 'Bank transfer configuration is incomplete.',
        ),
        integration(
          'manual_payments',
          'Manual payment review',
          manualPaymentsEnabled,
          manualPaymentsEnabled
            ? 'Manual payment flow is enabled by configuration.'
            : 'Manual payment flow is disabled by configuration.',
        ),
        integration(
          'private_storage',
          'Private file storage',
          true,
          'Application uses its private local storage path; disk capacity and persistence are not probed.',
        ),
      ],
      ecosystem_connections:
        await this.adminService.getConnectionStatusSummary(),
      metrics: this.metricsService.snapshot(),
      scheduled_jobs: await this.jobHealth.sharedSnapshot(),
      monitoring_limits: [
        'Traffic counters and latency are process-local and reset when this instance restarts.',
        'Configured means credentials exist; it does not prove the external provider is reachable.',
        'Integration delivery history and provider-side load are not currently instrumented.',
      ],
    };
  }

  @Get('overview')
  @Roles(...PLATFORM_READ_ROLES)
  async overview(@Req() req: any) {
    const [overview, actionCenter] = await Promise.all([
      this.adminService.getOverview(PLATFORM_AUDIT_ROLES.includes(req.user.role)),
      this.actionCenter.getQueues(req.user.role),
    ]);
    return { ...overview, action_center: actionCenter };
  }

  @Get('organizations')
  @Roles(...PLATFORM_READ_ROLES)
  async organizations(@Query() query: any) {
    return this.adminService.listOrganizations({
      q: query.q,
      type: query.type,
      status: query.status,
      verification_status: query.verification_status,
      page: query.page,
      limit: query.limit,
    });
  }

  @Patch('organizations/:id')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async updateOrganization(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.adminService.updateOrganization(id, body, req.user.id);
  }

  /** Complete company view: profile, team, ecosystem, money, activity. */
  @Get('organizations/:id/dossier')
  @Roles(...PLATFORM_READ_ROLES)
  async organizationDossier(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getOrganizationDossier(id);
  }

  /** Complete user view: profile, sessions, activity. */
  @Get('users/:id/dossier')
  @Roles(...PLATFORM_USER_READ_ROLES)
  async userDossier(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getUserDossier(id);
  }

  // ============================================================
  // Platform team management
  // ============================================================

  @Get('teams')
  @Roles(...PLATFORM_TEAM_READ_ROLES)
  async teams(@Query() query: any) {
    return this.adminService.listTeams({
      q: query.q,
      organization_id: query.organization_id,
      page: query.page,
      limit: query.limit,
    });
  }

  @Patch('teams/:id')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async updateTeam(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.adminService.updateTeam(id, body, req.user.id);
  }

  @Get('teams/:id/invitations')
  @Roles(...PLATFORM_TEAM_READ_ROLES)
  async teamInvitations(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.listTeamInvitations(id);
  }

  @Post('teams/:id/invitations')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async inviteTeamMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { email: string; role: string },
    @Req() req: any,
  ) {
    return this.adminService.inviteTeamMember(id, body, req.user.id);
  }

  @Delete('teams/:id/invitations/:invitationId')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async revokeTeamInvitation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @Req() req: any,
  ) {
    return this.adminService.revokeTeamInvitation(
      id,
      invitationId,
      req.user.id,
    );
  }

  // Internal IndNet staff are isolated from customer workspace teams.
  @Get('platform-team')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  async platformTeam() {
    return this.adminService.listPlatformTeam();
  }

  @Post('platform-team/invitations')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  async invitePlatformTeamMember(
    @Body() body: { email: string; role: string },
    @Req() req: any,
  ) {
    return this.adminService.invitePlatformTeamMember(
      body?.email,
      body?.role,
      req.user.id,
    );
  }

  @Patch('platform-team/:id')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  async updatePlatformTeamMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { role?: string; status?: string },
    @Req() req: any,
  ) {
    return this.adminService.updatePlatformTeamMember(id, body, req.user.id);
  }

  @Delete('platform-team/invitations/:invitationId')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  async revokePlatformTeamInvitation(
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @Req() req: any,
  ) {
    return this.adminService.revokePlatformTeamInvitation(
      invitationId,
      req.user.id,
    );
  }

  // ============================================================
  // Platform ecosystem + payments monitoring
  // ============================================================

  @Get('connections')
  @Roles(...PLATFORM_TEAM_READ_ROLES)
  async connections(@Query() query: any) {
    assertOptionalUuid(query.organization_id, 'organization_id');
    return this.adminService.listConnections({
      q: query.q,
      status: query.status,
      organization_id: query.organization_id,
      page: query.page,
      limit: query.limit,
    });
  }

  @Get('connections/:id')
  @Roles(...PLATFORM_TEAM_READ_ROLES)
  async connectionDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getConnectionDetail(id);
  }

  @Patch('connections/:id')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async updateConnection(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: string },
    @Req() req: any,
  ) {
    return this.adminService.updateConnectionStatus(
      id,
      String(body?.status ?? ''),
      req.user.id,
    );
  }

  @Delete('connections/:id')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async deleteConnection(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.adminService.deleteConnection(id, req.user.id);
  }

  @Post('connections/bulk-status')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async bulkUpdateConnectionStatus(
    @Body() body: { ids: string[]; status: string },
    @Req() req: any,
  ) {
    const ids = Array.isArray(body?.ids) ? body.ids : [];
    if (ids.length > 200) {
      throw new BadRequestException(
        'At most 200 connections can be updated at once',
      );
    }
    for (const id of ids) {
      assertOptionalUuid(id, 'ids');
    }
    return this.adminService.bulkUpdateConnectionStatus(
      ids,
      body?.status ?? '',
      req.user.id,
    );
  }

  @Get('payments')
  @Roles(...PLATFORM_PAYMENT_ROLES)
  async payments(@Query() query: any) {
    assertOptionalUuid(query.organization_id, 'organization_id');
    return this.adminService.listPayments({
      q: query.q,
      status: query.status,
      organization_id: query.organization_id,
      page: query.page,
      limit: query.limit,
    });
  }

  @Get('catalog/products')
  @Roles(...PLATFORM_USER_READ_ROLES)
  async catalogProducts(@Query() query: any) {
    return this.adminService.listCatalogProducts({
      q: query.q,
      organization_id: query.organization_id,
      status: query.status,
      visibility: query.visibility,
      page: query.page,
      limit: query.limit,
    });
  }

  @Patch('catalog/products/:id')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async updateCatalogProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.adminService.updateCatalogProduct(id, body, req.user.id);
  }

  @Get('users/deletion-requests')
  @Roles(...PLATFORM_USER_READ_ROLES)
  async userDeletionRequests(@Query() query: any) {
    return this.adminService.listDeletionRequests({
      status: query.status,
      page: query.page,
      limit: query.limit,
    });
  }

  @Get('users')
  @Roles(...PLATFORM_USER_READ_ROLES)
  async users(@Query() query: any) {
    return this.adminService.listUsers({
      q: query.q,
      role: query.role,
      status: query.status,
      organization_id: query.organization_id,
      page: query.page,
      limit: query.limit,
    });
  }

  @Post('users/:id/restore')
  @Roles(...PLATFORM_SUPPORT_ROLES)
  async restoreUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { note?: string },
    @Req() req: any,
  ) {
    return this.adminService.restoreUserAccount(
      id,
      {
        id: req.user.id,
        organization_id: req.user.organization_id,
      },
      body?.note,
    );
  }

  @Patch('users/:id')
  @Roles(...PLATFORM_SUPPORT_ROLES)
  async updateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: string },
    @Req() req: any,
  ) {
    return this.adminService.updateUser(id, body, {
      id: req.user.id,
      organization_id: req.user.organization_id,
    });
  }

  @Delete('users/:id/sessions/:sessionId')
  @Roles(...PLATFORM_SUPPORT_ROLES)
  async revokeUserSession(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Req() req: any,
  ) {
    return this.adminService.revokeUserSession(id, sessionId, req.user.id);
  }

  @Get('synonyms')
  @Roles(...PLATFORM_ADMIN_ROLES)
  async synonyms(@Query() query: any) {
    return this.adminService.listSynonyms({
      q: query.q,
      scope: query.scope,
      page: query.page,
      limit: query.limit,
    });
  }

  @Delete('synonyms/:id')
  @Roles(...PLATFORM_ADMIN_ROLES)
  async deleteSynonym(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.adminService.deleteSynonym(id, {
      id: req.user.id,
      organization_id: req.user.organization_id,
    });
  }

  @Post('synonyms')
  @Roles(...PLATFORM_ADMIN_ROLES)
  createSharedSynonym(@Body() body: any, @Req() req: any) {
    return this.adminService.createSharedSynonym(body, {
      id: req.user.id,
      organization_id: req.user.organization_id,
    });
  }

  @Get('audit-logs')
  @Roles(...PLATFORM_AUDIT_ROLES)
  async auditLogs(@Query() query: any) {
    return this.adminService.listAuditLogs({
      q: query.q,
      action: query.action,
      organization_id: query.organization_id,
      page: query.page,
      limit: query.limit,
    });
  }

  // ============================================================
  // Feature Flags Management
  // ============================================================

  @Get('feature-flags')
  @Roles(...PLATFORM_READ_ROLES)
  async featureFlags() {
    return this.adminService.getFeatureFlags();
  }

  @Patch('feature-flags/:key')
  @Roles(...PLATFORM_ADMIN_ROLES)
  async updateFeatureFlag(
    @Param('key') key: string,
    @Body() body: { enabled: boolean },
    @Req() req: any,
  ) {
    return this.adminService.updateFeatureFlag(key, body.enabled, req.user.id);
  }

  @Post('feature-flags/reset')
  @Roles(...PLATFORM_ADMIN_ROLES)
  async resetFeatureFlags(@Req() req: any) {
    return this.adminService.resetFeatureFlags(req.user.id);
  }

  // ============================================================
  // Organization Notification Broadcasts
  // ============================================================

  @Get('broadcasts')
  @Roles(...PLATFORM_READ_ROLES)
  async broadcasts() {
    return this.adminService.listBroadcasts();
  }

  @Get('broadcasts/audience-count')
  @Roles(...PLATFORM_READ_ROLES)
  async broadcastAudienceCount(@Query('audience') audience: string) {
    return this.adminService.getBroadcastAudienceCount(audience || 'all');
  }

  @Get('broadcasts/recipients')
  @Roles(...PLATFORM_READ_ROLES)
  async broadcastRecipients(
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('organization_id') organizationId?: string,
    @Query('verified') verified?: string,
    @Query('plan') plan?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.listBroadcastRecipients({
      search,
      role,
      organization_id: organizationId,
      verified,
      plan,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('broadcasts')
  @Roles(...PLATFORM_OPERATIONS_ROLES)
  async createBroadcast(@Body() body: any, @Req() req: any) {
    return this.adminService.createBroadcast(body, req.user.id);
  }

  // ============================================================
  // Per-Company Subscription Override
  // ============================================================

  @Post('organizations/:id/subscription-override')
  @Roles(...PLATFORM_ADMIN_ROLES)
  async overrideSubscription(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.adminService.overrideCompanySubscription(id, body, req.user.id);
  }

  // ============================================================
  // Platform Analytics Console
  // ============================================================

  @Get('analytics/platform')
  @Roles(...PLATFORM_READ_ROLES)
  async platformAnalytics() {
    return this.adminService.getPlatformAnalytics();
  }

  // ============================================================
  // Trust and Safety: Chat Moderation & Abuse Dashboard
  // ============================================================

  @Get('chat-reports')
  @Roles(...PLATFORM_SUPPORT_ROLES)
  async chatReports() {
    return this.adminService.listChatReports();
  }

  @Patch('chat-reports/:id')
  @Roles(...PLATFORM_SUPPORT_ROLES)
  async updateChatReport(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string; notes?: string },
    @Req() req: any,
  ) {
    return this.adminService.updateChatReportStatus(
      id,
      body.status,
      body.notes || '',
      req.user.id,
    );
  }

  @Get('monitoring/abuse-summary')
  @Roles(...PLATFORM_READ_ROLES)
  async abuseSummary() {
    return this.adminService.getAbuseAndRateLimitSummary();
  }

  // ============================================================
  // Delivery History & Payment Refunds
  // ============================================================

  @Get('notifications/delivery-history')
  @Roles(...PLATFORM_READ_ROLES)
  async deliveryHistory() {
    return this.adminService.getDeliveryHistory();
  }

  @Post('payments/:id/refund')
  @Roles(...PLATFORM_REFUND_ROLES)
  async processRefund(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string; amount?: number; request_id?: string },
    @Req() req: any,
  ) {
    return this.adminService.processAdminRefund(id, body, req.user.id);
  }

  @Get('payments/:id/gateway-refunds')
  @Roles(...PLATFORM_PAYMENT_ROLES)
  listGatewayRefunds(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.listAdminGatewayRefunds(id);
  }

  @Post('payments/:id/gateway-refunds/:refundId/reconcile')
  @Roles(...PLATFORM_REFUND_ROLES)
  reconcileGatewayRefund(@Param('id', ParseUUIDPipe) id: string, @Param('refundId', ParseUUIDPipe) refundId: string,
    @Body() body: { status: 'processed' | 'failed'; evidence: string; provider_refund_id?: string }, @Req() req: any) {
    if (!body) throw new BadRequestException('Reconciliation details required');
    return this.adminService.reconcileAdminGatewayRefund(id, refundId, body, req.user.id);
  }
}
