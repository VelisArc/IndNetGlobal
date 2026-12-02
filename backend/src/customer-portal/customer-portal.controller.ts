import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  Ip,
  Headers,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { CustomerPortalService } from './customer-portal.service';
import type { CreateCustomerDto, UpdateCustomerDto, ListCustomersQuery } from './customer-portal.service';

@ApiTags('Customer Portal')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/customer-portal')
export class CustomerPortalController {
  constructor(private readonly service: CustomerPortalService) {}

  @Get('settings')
  @Roles('org_admin', 'procurement_manager', 'finance_viewer')
  @ApiOperation({ summary: 'Get customer portal settings' })
  @ApiResponse({ status: 200, description: 'Portal settings retrieved' })
  async getSettings(@Req() req: any) {
    return this.service.getSettings(req.user.organization_id);
  }

  @Patch('settings')
  @Roles('org_admin')
  @ApiOperation({ summary: 'Update customer portal settings' })
  @ApiResponse({ status: 200, description: 'Portal settings updated' })
  async updateSettings(@Req() req: any, @Body() data: any) {
    return this.service.updateSettings(req.user.organization_id, data, req.user.id);
  }

  @Get('stats')
  @Roles('org_admin', 'procurement_manager', 'finance_viewer', 'procurement_manager')
  @ApiOperation({ summary: 'Get customer portal statistics' })
  @ApiResponse({ status: 200, description: 'Portal statistics retrieved' })
  async getStats(@Req() req: any) {
    return this.service.getStats(req.user.organization_id);
  }

  @Post('customers')
  @Roles('org_admin', 'procurement_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Create a new customer portal account' })
  @ApiResponse({ status: 201, description: 'Customer created' })
  @ApiResponse({ status: 400, description: 'Customer with this email already exists' })
  async createCustomer(@Req() req: any, @Body() dto: CreateCustomerDto) {
    return this.service.createCustomer(req.user.organization_id, dto, req.user.id);
  }

  @Get('customers')
  @Roles('org_admin', 'procurement_manager', 'finance_viewer', 'procurement_manager', 'approver')
  @ApiOperation({ summary: 'List customer portal accounts' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, enum: ['all', 'active', 'pending', 'suspended', 'rejected'] })
  @ApiQuery({ name: 'tier', required: false, enum: ['standard', 'premium', 'enterprise'] })
  @ApiQuery({ name: 'sort_by', required: false, type: String })
  @ApiQuery({ name: 'sort_order', required: false, enum: ['ASC', 'DESC'] })
  @ApiResponse({ status: 200, description: 'Customers retrieved' })
  async getCustomers(@Req() req: any, @Query() query: ListCustomersQuery) {
    return this.service.getCustomers(req.user.organization_id, query);
  }

  @Get('customers/export')
  @Roles('org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Export all customers' })
  @ApiResponse({ status: 200, description: 'Customers exported' })
  async exportCustomers(@Req() req: any) {
    return this.service.exportCustomers(req.user.organization_id);
  }

  @Post('customers/bulk-import')
  @Roles('org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Bulk import customers' })
  @ApiResponse({ status: 200, description: 'Bulk import completed' })
  async bulkImportCustomers(@Req() req: any, @Body() data: { customers: CreateCustomerDto[] }) {
    return this.service.bulkImportCustomers(req.user.organization_id, data.customers, req.user.id);
  }

  @Get('customers/:id')
  @Roles('org_admin', 'procurement_manager', 'finance_viewer', 'procurement_manager', 'approver')
  @ApiOperation({ summary: 'Get customer details' })
  @ApiResponse({ status: 200, description: 'Customer details retrieved' })
  @ApiResponse({ status: 404, description: 'Customer not found' })
  async getCustomer(@Req() req: any, @Param('id') id: string) {
    return this.service.getCustomer(req.user.organization_id, id);
  }

  @Patch('customers/:id')
  @Roles('org_admin', 'procurement_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Update customer' })
  @ApiResponse({ status: 200, description: 'Customer updated' })
  @ApiResponse({ status: 404, description: 'Customer not found' })
  async updateCustomer(@Req() req: any, @Param('id') id: string, @Body() dto: UpdateCustomerDto) {
    return this.service.updateCustomer(req.user.organization_id, id, dto, req.user.id);
  }

  @Post('customers/:id/approve')
  @Roles('org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Approve pending customer' })
  @ApiResponse({ status: 200, description: 'Customer approved' })
  @ApiResponse({ status: 400, description: 'Only pending customers can be approved' })
  async approveCustomer(@Req() req: any, @Param('id') id: string) {
    return this.service.approveCustomer(req.user.organization_id, id, req.user.id);
  }

  @Post('customers/:id/reject')
  @Roles('org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Reject pending customer' })
  @ApiResponse({ status: 200, description: 'Customer rejected' })
  @ApiResponse({ status: 400, description: 'Only pending customers can be rejected' })
  async rejectCustomer(@Req() req: any, @Param('id') id: string, @Body() data: { reason: string }) {
    return this.service.rejectCustomer(req.user.organization_id, id, req.user.id, data.reason);
  }

  @Post('customers/:id/suspend')
  @Roles('org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Suspend customer' })
  @ApiResponse({ status: 200, description: 'Customer suspended' })
  @ApiResponse({ status: 400, description: 'Customer is already suspended' })
  async suspendCustomer(@Req() req: any, @Param('id') id: string, @Body() data: { reason: string }) {
    return this.service.suspendCustomer(req.user.organization_id, id, req.user.id, data.reason);
  }

  @Post('customers/:id/reactivate')
  @Roles('org_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Reactivate suspended customer' })
  @ApiResponse({ status: 200, description: 'Customer reactivated' })
  @ApiResponse({ status: 400, description: 'Only suspended customers can be reactivated' })
  async reactivateCustomer(@Req() req: any, @Param('id') id: string) {
    return this.service.reactivateCustomer(req.user.organization_id, id, req.user.id);
  }

  @Patch('customers/:id/credit-limit')
  @Roles('org_admin', 'finance_viewer', 'procurement_manager')
  @ApiOperation({ summary: 'Update customer credit limit' })
  @ApiResponse({ status: 200, description: 'Credit limit updated' })
  @ApiResponse({ status: 400, description: 'Invalid credit limit' })
  async updateCreditLimit(@Req() req: any, @Param('id') id: string, @Body() data: { credit_limit: number }) {
    return this.service.updateCreditLimit(req.user.organization_id, id, data.credit_limit, req.user.id);
  }

  @Post('access-log')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record customer portal access (for frontend tracking)' })
  @ApiResponse({ status: 200, description: 'Access logged' })
  async recordAccess(
    @Req() req: any,
    @Body() data: {
      customer_id: string;
      access_type: string;
      metadata?: Record<string, any>;
    },
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.service.recordAccess(
      req.user.organization_id,
      data.customer_id,
      data.access_type as any,
      ip,
      userAgent || '',
      data.metadata,
    );
  }

  @Get('customers/:id/access-logs')
  @Roles('org_admin', 'procurement_manager', 'org_admin')
  @ApiOperation({ summary: 'Get customer access logs' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Access logs retrieved' })
  async getAccessLogs(
    @Req() req: any,
    @Param('id') id: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    return this.service.getAccessLogs(req.user.organization_id, id, page, limit);
  }

  @Post('notifications')
  @Roles('org_admin', 'procurement_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Send notification to customer' })
  @ApiResponse({ status: 201, description: 'Notification sent' })
  async sendNotification(@Req() req: any, @Body() data: {
    customer_id: string;
    type: string;
    channel: string;
    subject: string;
    message: string;
    data?: Record<string, any>;
    related_entity_id?: string;
    related_entity_type?: string;
  }) {
    return this.service.sendNotification({
      organizationId: req.user.organization_id,
      customerId: data.customer_id,
      type: data.type as any,
      channel: data.channel as any,
      subject: data.subject,
      message: data.message,
      data: data.data,
      relatedEntityId: data.related_entity_id,
      relatedEntityType: data.related_entity_type,
    });
  }

  @Get('customers/:id/notifications')
  @Roles('org_admin', 'procurement_manager', 'procurement_manager', 'org_admin')
  @ApiOperation({ summary: 'Get customer notifications' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'unread_only', required: false, type: Boolean })
  @ApiResponse({ status: 200, description: 'Notifications retrieved' })
  async getNotifications(
    @Req() req: any,
    @Param('id') id: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('unread_only') unreadOnly = false,
  ) {
    return this.service.getNotifications(req.user.organization_id, id, page, limit, unreadOnly);
  }

  @Patch('notifications/:id/read')
  @Roles('org_admin', 'procurement_manager', 'procurement_manager', 'org_admin')
  @ApiOperation({ summary: 'Mark notification as read' })
  @ApiResponse({ status: 200, description: 'Notification marked as read' })
  async markNotificationRead(@Req() req: any, @Param('id') id: string) {
    return this.service.markNotificationRead(req.user.organization_id, id);
  }
}