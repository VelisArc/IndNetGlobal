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
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Res,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiConsumes, ApiBody } from '@nestjs/swagger';
import type { Response } from 'express';
import { attachmentContentDisposition } from '../../utils/upload-validation.util';
import { appConfig } from '../../config/app.config';
import { Public } from '../../auth/decorators/public.decorator';
import { Throttle } from '@nestjs/throttler';

import { SupplierPortalService } from '../services/supplier-portal.service';
import {
  CreatePortalUserDto,
  UpdatePortalUserDto,
  PortalUserQueryDto,
} from '../dto/supplier-portal-user.dto';
import {
  CreateInvitationDto,
  UpdateInvitationDto,
  AcceptInvitationDto,
  DeclineInvitationDto,
  InvitationQueryDto,
} from '../dto/supplier-portal-invitation.dto';
import {
  CreateNotificationDto,
  NotificationQueryDto,
} from '../dto/supplier-portal-notification.dto';
import {
  UploadDocumentDto,
  UpdateDocumentDto,
  DocumentQueryDto,
} from '../dto/supplier-portal-document.dto';
import {
  CreateOrderDto,
  UpdateOrderDto,
  AcknowledgeOrderDto,
  UpdateOrderLineDto,
  OrderQueryDto,
} from '../dto/supplier-portal-order.dto';
import {
  CreatePerformanceDto,
  PerformanceQueryDto,
} from '../dto/supplier-portal-performance.dto';
import {
  CreateOpportunityDto,
  UpdateOpportunityDto,
  SubmitResponseDto,
  OpportunityQueryDto,
} from '../dto/supplier-portal-opportunity.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../auth/guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { CurrentOrganization } from '../../auth/decorators/current-organization.decorator';

@ApiTags('Supplier Portal')
@ApiBearerAuth()
@Controller('api/v1/supplier-portal')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SupplierPortalController {
  constructor(private readonly portalService: SupplierPortalService) {}

  // ==================== USER MANAGEMENT ====================

  @Post('users')
  @Roles('admin', 'manager', 'procurement')
  @ApiOperation({ summary: 'Create a new supplier portal user' })
  @ApiResponse({ status: 201, description: 'Portal user created successfully' })
  async createPortalUser(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Body() dto: CreatePortalUserDto,
  ) {
    return this.portalService.createPortalUser(organizationId, userId, dto);
  }

  @Get('users')
  @Roles('admin', 'manager', 'procurement', 'viewer')
  @ApiOperation({ summary: 'Get all portal users with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Portal users retrieved successfully' })
  async getPortalUsers(
    @CurrentOrganization() organizationId: string,
    @Query() query: PortalUserQueryDto,
  ) {
    return this.portalService.getPortalUsers(organizationId, query);
  }

  @Get('users/:id')
  @Roles('admin', 'manager', 'procurement', 'viewer')
  @ApiOperation({ summary: 'Get a portal user by ID' })
  @ApiResponse({ status: 200, description: 'Portal user retrieved successfully' })
  async getPortalUser(
    @CurrentOrganization() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.portalService.getPortalUser(organizationId, id);
  }

  @Put('users/:id')
  @Roles('admin', 'manager', 'procurement')
  @ApiOperation({ summary: 'Update a portal user' })
  @ApiResponse({ status: 200, description: 'Portal user updated successfully' })
  async updatePortalUser(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() dto: UpdatePortalUserDto,
  ) {
    return this.portalService.updatePortalUser(organizationId, userId, id, dto);
  }

  @Post('users/:id/suspend')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Suspend a portal user' })
  @ApiResponse({ status: 200, description: 'Portal user suspended successfully' })
  async suspendPortalUser(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body('reason') reason: string,
  ) {
    await this.portalService.suspendPortalUser(organizationId, userId, id, reason);
  }

  @Post('users/:id/activate')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Activate a portal user' })
  @ApiResponse({ status: 200, description: 'Portal user activated successfully' })
  async activatePortalUser(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Param('id') id: string,
  ) {
    await this.portalService.activatePortalUser(organizationId, userId, id);
  }

  // ==================== INVITATION MANAGEMENT ====================

  @Post('invitations')
  @Roles('admin', 'manager', 'procurement')
  @ApiOperation({ summary: 'Create a new supplier portal invitation' })
  @ApiResponse({ status: 201, description: 'Invitation created successfully' })
  async createInvitation(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Body() dto: CreateInvitationDto,
  ) {
    return this.portalService.createInvitation(organizationId, userId, dto);
  }

  @Get('invitations')
  @Roles('admin', 'manager', 'procurement', 'viewer')
  @ApiOperation({ summary: 'Get all invitations with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Invitations retrieved successfully' })
  async getInvitations(
    @CurrentOrganization() organizationId: string,
    @Query() query: InvitationQueryDto,
  ) {
    return this.portalService.getInvitations(organizationId, query);
  }

  @Post('invitations/:token/accept')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Accept an invitation (public endpoint)' })
  @ApiResponse({ status: 200, description: 'Invitation accepted successfully' })
  async acceptInvitation(
    @Param('token') token: string,
    @Body() dto: AcceptInvitationDto,
  ) {
    return this.portalService.acceptInvitation(token, dto);
  }

  @Post('invitations/:token/decline')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Decline an invitation (public endpoint)' })
  @ApiResponse({ status: 200, description: 'Invitation declined successfully' })
  async declineInvitation(
    @Param('token') token: string,
    @Body() dto: DeclineInvitationDto,
  ) {
    await this.portalService.declineInvitation(token, dto);
  }

  @Delete('invitations/:id')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Revoke an invitation' })
  @ApiResponse({ status: 204, description: 'Invitation revoked successfully' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async revokeInvitation(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Param('id') id: string,
  ) {
    await this.portalService.revokeInvitation(organizationId, userId, id);
  }

  // ==================== NOTIFICATION MANAGEMENT ====================

  @Post('notifications')
  @Roles('admin', 'manager', 'procurement', 'system')
  @ApiOperation({ summary: 'Create a notification' })
  @ApiResponse({ status: 201, description: 'Notification created successfully' })
  async createNotification(
    @CurrentOrganization() organizationId: string,
    @Body() dto: CreateNotificationDto,
  ) {
    return this.portalService.createNotification(organizationId, dto);
  }

  @Get('notifications')
  @Roles('admin', 'manager', 'procurement', 'viewer')
  @ApiOperation({ summary: 'Get notifications with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Notifications retrieved successfully' })
  async getNotifications(
    @CurrentOrganization() organizationId: string,
    @Query() query: NotificationQueryDto,
  ) {
    return this.portalService.getNotifications(organizationId, query);
  }

  @Post('notifications/:id/read')
  @Roles('admin', 'manager', 'procurement', 'viewer')
  @ApiOperation({ summary: 'Mark notification as read' })
  @ApiResponse({ status: 200, description: 'Notification marked as read' })
  async markNotificationAsRead(
    @CurrentOrganization() organizationId: string,
    @Param('id') id: string,
  ) {
    await this.portalService.markNotificationAsRead(organizationId, id);
  }

  @Post('notifications/read-all')
  @Roles('admin', 'manager', 'procurement', 'viewer')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  @ApiResponse({ status: 200, description: 'All notifications marked as read' })
  async markAllNotificationsAsRead(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
  ) {
    await this.portalService.markAllNotificationsAsRead(organizationId, userId);
  }

  // ==================== DOCUMENT MANAGEMENT ====================

  @Post('documents')
  @Roles('admin', 'manager', 'procurement', 'supplier')
  @ApiOperation({ summary: 'Upload a supplier portal document' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        type: { type: 'string', enum: Object.values(require('../entities/supplier-portal-document.entity').PortalDocumentType) },
        title: { type: 'string' },
        description: { type: 'string' },
        supplierId: { type: 'string', format: 'uuid' },
        status: { type: 'string', enum: Object.values(require('../entities/supplier-portal-document.entity').PortalDocumentStatus) },
        metadata: { type: 'object' },
      },
      required: ['file', 'type', 'title', 'supplierId'],
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: Number.parseInt(appConfig.uploadMaxSize, 10) },
      fileFilter: (_request, file, callback) => {
        const allowed = appConfig.uploadAllowedMimeTypes.map((mime) => mime.trim().toLowerCase());
        if (!allowed.includes(file.mimetype.toLowerCase())) {
          return callback(new BadRequestException(`Unsupported file type: ${file.mimetype}`), false);
        }
        callback(null, true);
      },
    }),
  )
  @ApiResponse({ status: 201, description: 'Document uploaded successfully' })
  async uploadDocument(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @CurrentUser('role') role: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadDocumentDto,
  ) {
    return this.portalService.uploadDocument(organizationId, userId, dto, file, role);
  }

  @Get('documents/:id/content')
  @Roles('admin', 'manager', 'procurement', 'viewer', 'supplier')
  @ApiOperation({ summary: 'Download a tenant-owned supplier document' })
  @ApiResponse({ status: 200, description: 'Document content' })
  async downloadDocument(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const file = await this.portalService.getDocumentFile(organizationId, id, userId, role);
    response.setHeader('Content-Type', file.mimeType);
    response.setHeader('Content-Disposition', attachmentContentDisposition(file.fileName));
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    response.send(file.buffer);
  }

  @Get('documents')
  @Roles('admin', 'manager', 'procurement', 'viewer', 'supplier')
  @ApiOperation({ summary: 'Get all documents with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Documents retrieved successfully' })
  async getDocuments(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @CurrentUser('role') role: string,
    @Query() query: DocumentQueryDto,
  ) {
    return this.portalService.getDocuments(organizationId, query, userId, role);
  }

  @Put('documents/:id')
  @Roles('admin', 'manager', 'procurement', 'supplier')
  @ApiOperation({ summary: 'Update a document' })
  @ApiResponse({ status: 200, description: 'Document updated successfully' })
  async updateDocument(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
    @Body() dto: UpdateDocumentDto,
  ) {
    return this.portalService.updateDocument(organizationId, userId, id, dto, role);
  }

  // ==================== ORDER MANAGEMENT ====================

  @Post('orders')
  @Roles('admin', 'manager', 'procurement')
  @ApiOperation({ summary: 'Create a new order' })
  @ApiResponse({ status: 201, description: 'Order created successfully' })
  async createOrder(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Body() dto: CreateOrderDto,
  ) {
    return this.portalService.createOrder(organizationId, userId, dto);
  }

  @Get('orders')
  @Roles('admin', 'manager', 'procurement', 'viewer', 'supplier')
  @ApiOperation({ summary: 'Get all orders with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Orders retrieved successfully' })
  async getOrders(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @CurrentUser('role') role: string,
    @Query() query: OrderQueryDto,
  ) {
    return this.portalService.getOrders(organizationId, query, userId, role);
  }

  @Post('orders/:id/acknowledge')
  @Roles('supplier')
  @ApiOperation({ summary: 'Acknowledge an order (supplier only)' })
  @ApiResponse({ status: 200, description: 'Order acknowledged successfully' })
  async acknowledgeOrder(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() dto: AcknowledgeOrderDto,
  ) {
    return this.portalService.acknowledgeOrder(organizationId, userId, id, dto);
  }

  @Put('order-lines/:id')
  @Roles('admin', 'manager', 'procurement', 'supplier')
  @ApiOperation({ summary: 'Update an order line' })
  @ApiResponse({ status: 200, description: 'Order line updated successfully' })
  async updateOrderLine(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @CurrentUser('role') role: string,
    @Param('id') id: string,
    @Body() dto: UpdateOrderLineDto,
  ) {
    return this.portalService.updateOrderLine(organizationId, userId, id, dto, role);
  }

  // ==================== PERFORMANCE MANAGEMENT ====================

  @Post('performance')
  @Roles('admin', 'manager', 'procurement', 'system')
  @ApiOperation({ summary: 'Record performance metrics' })
  @ApiResponse({ status: 201, description: 'Performance recorded successfully' })
  async recordPerformance(
    @CurrentOrganization() organizationId: string,
    @Body() dto: CreatePerformanceDto,
  ) {
    return this.portalService.recordPerformance(organizationId, dto);
  }

  @Get('performance')
  @Roles('admin', 'manager', 'procurement', 'viewer', 'supplier')
  @ApiOperation({ summary: 'Get performance metrics with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Performance metrics retrieved successfully' })
  async getPerformance(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @CurrentUser('role') role: string,
    @Query() query: PerformanceQueryDto,
  ) {
    return this.portalService.getPerformance(organizationId, query, userId, role);
  }

  @Get('performance/scorecard/:supplierId')
  @Roles('admin', 'manager', 'procurement', 'viewer', 'supplier')
  @ApiOperation({ summary: 'Get supplier performance scorecard' })
  @ApiResponse({ status: 200, description: 'Scorecard retrieved successfully' })
  async getScorecard(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @CurrentUser('role') role: string,
    @Param('supplierId') supplierId: string,
  ) {
    return this.portalService.getSupplierScorecard(organizationId, supplierId, userId, role);
  }

  // ==================== OPPORTUNITY MANAGEMENT ====================

  @Post('opportunities')
  @Roles('admin', 'manager', 'procurement')
  @ApiOperation({ summary: 'Create a new opportunity' })
  @ApiResponse({ status: 201, description: 'Opportunity created successfully' })
  async createOpportunity(
    @CurrentOrganization() organizationId: string,
    @Body() dto: CreateOpportunityDto,
  ) {
    return this.portalService.createOpportunity(organizationId, dto);
  }

  @Get('opportunities')
  @Roles('admin', 'manager', 'procurement', 'viewer', 'supplier')
  @ApiOperation({ summary: 'Get all opportunities with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Opportunities retrieved successfully' })
  async getOpportunities(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @CurrentUser('role') role: string,
    @Query() query: OpportunityQueryDto,
  ) {
    return this.portalService.getOpportunities(organizationId, query, userId, role);
  }

  @Post('opportunities/:id/respond')
  @Roles('supplier')
  @ApiOperation({ summary: 'Submit response to an opportunity (supplier only)' })
  @ApiResponse({ status: 200, description: 'Response submitted successfully' })
  async submitOpportunityResponse(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() dto: SubmitResponseDto,
  ) {
    return this.portalService.submitOpportunityResponse(organizationId, userId, id, dto);
  }

  // ==================== STATS & DASHBOARD ====================

  @Get('stats')
  @Roles('admin', 'manager', 'procurement', 'viewer')
  @ApiOperation({ summary: 'Get portal statistics' })
  @ApiResponse({ status: 200, description: 'Statistics retrieved successfully' })
  async getStats(@CurrentOrganization() organizationId: string) {
    return this.portalService.getPortalStats(organizationId);
  }
}
