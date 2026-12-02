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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';

import { SupplierCollaborationService } from '../services/supplier-collaboration.service';
import { SupplierCollaboration, CollaborationType, CollaborationStatus, CollaborationMaturity } from '../entities/supplier-collaboration.entity';
import { SupplierCollaborationActivity } from '../entities/supplier-collaboration.entity';
import { SupplierCollaborationIdea } from '../entities/supplier-collaboration.entity';
import { SupplierCollaborationPortalAccess } from '../entities/supplier-collaboration.entity';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Supplier Collaboration Network')
@ApiBearerAuth()
@Controller(['api/v1/private/supplier-collaboration-network', 'supplier-collaboration'])
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SupplierCollaborationController {
  constructor(private readonly service: SupplierCollaborationService) {}

  // Collaboration Management
  @Post('collaborations')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'category_manager')
  @ApiOperation({ summary: 'Create a new supplier collaboration' })
  @ApiResponse({ status: 201, type: SupplierCollaboration })
  async createCollaboration(
    @Body() body: Partial<SupplierCollaboration>,
    @CurrentUser() user: User,
  ): Promise<SupplierCollaboration> {
    return this.service.createCollaboration({
      ...body,
      organizationId: user.organizationId,
    }, user.id);
  }

  @Get('collaborations')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'category_manager', 'procurement_analyst')
  @ApiOperation({ summary: 'List supplier collaborations' })
  @ApiResponse({ status: 200, type: [SupplierCollaboration] })
  async listCollaborations(
    @CurrentUser() user: User,
    @Query('supplierId') supplierId?: string,
    @Query('status') status?: CollaborationStatus,
    @Query('collaborationType') collaborationType?: CollaborationType,
    @Query('maturity') maturity?: CollaborationMaturity,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ): Promise<SupplierCollaboration[]> {
    return this.service.listCollaborations({
      organizationId: user.organizationId,
      supplierId,
      status,
      collaborationType,
      maturity,
      offset,
      limit,
    });
  }

  @Get('collaborations/:id')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'category_manager', 'procurement_analyst')
  @ApiOperation({ summary: 'Get collaboration by ID' })
  @ApiResponse({ status: 200, type: SupplierCollaboration })
  async getCollaboration(@Param('id') id: string): Promise<SupplierCollaboration> {
    return this.service.getCollaboration(id);
  }

  @Put('collaborations/:id')
  @Roles('admin', 'procurement_director', 'supplier_manager')
  @ApiOperation({ summary: 'Update collaboration' })
  @ApiResponse({ status: 200, type: SupplierCollaboration })
  async updateCollaboration(
    @Param('id') id: string,
    @Body() body: Partial<SupplierCollaboration>,
  ): Promise<SupplierCollaboration> {
    return this.service.updateCollaboration(id, body);
  }

  @Post('collaborations/:id/activate')
  @Roles('admin', 'procurement_director', 'supplier_manager')
  @ApiOperation({ summary: 'Activate collaboration' })
  @ApiResponse({ status: 200, type: SupplierCollaboration })
  async activateCollaboration(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ): Promise<SupplierCollaboration> {
    return this.service.activateCollaboration(id, user.id);
  }

  @Post('collaborations/:id/complete')
  @Roles('admin', 'procurement_director', 'supplier_manager')
  @ApiOperation({ summary: 'Complete collaboration with outcomes' })
  @ApiResponse({ status: 200, type: SupplierCollaboration })
  async completeCollaboration(
    @Param('id') id: string,
    @Body() body: { outcomes: any },
    @CurrentUser() user: User,
  ): Promise<SupplierCollaboration> {
    return this.service.completeCollaboration(id, user.id, body.outcomes);
  }

  @Get('collaborations/:id/health')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'category_manager')
  @ApiOperation({ summary: 'Get collaboration health score' })
  @ApiResponse({ status: 200 })
  async getCollaborationHealth(@Param('id') id: string): Promise<any> {
    return this.service.getCollaborationHealthScore(id);
  }

  // Activities
  @Post('collaborations/:collaborationId/activities')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'category_manager', 'project_manager')
  @ApiOperation({ summary: 'Create collaboration activity' })
  @ApiResponse({ status: 201, type: SupplierCollaborationActivity })
  async createActivity(
    @Param('collaborationId') collaborationId: string,
    @Body() body: Partial<SupplierCollaborationActivity>,
  ): Promise<SupplierCollaborationActivity> {
    return this.service.createActivity({ ...body, collaborationId });
  }

  @Get('collaborations/:collaborationId/activities')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'category_manager', 'project_manager')
  @ApiOperation({ summary: 'List collaboration activities' })
  @ApiResponse({ status: 200, type: [SupplierCollaborationActivity] })
  async listActivities(
    @Param('collaborationId') collaborationId: string,
    @Query('status') status?: string,
    @Query('activityType') activityType?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ): Promise<SupplierCollaborationActivity[]> {
    return this.service.getActivities(collaborationId, {
      status,
      activityType,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
      offset,
      limit,
    });
  }

  // Ideas
  @Post('ideas')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'category_manager', 'innovation_manager', 'supplier_user')
  @ApiOperation({ summary: 'Submit collaboration idea' })
  @ApiResponse({ status: 201, type: SupplierCollaborationIdea })
  async submitIdea(
    @Body() body: Partial<SupplierCollaborationIdea>,
    @CurrentUser() user: User,
  ): Promise<SupplierCollaborationIdea> {
    return this.service.submitIdea({
      ...body,
      organizationId: user.organizationId,
    }, user.id);
  }

  @Get('ideas')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'category_manager', 'innovation_manager')
  @ApiOperation({ summary: 'List collaboration ideas' })
  @ApiResponse({ status: 200, type: [SupplierCollaborationIdea] })
  async listIdeas(
    @CurrentUser() user: User,
    @Query('supplierId') supplierId?: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('collaborationId') collaborationId?: string,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ): Promise<SupplierCollaborationIdea[]> {
    return this.service.getIdeas({
      organizationId: user.organizationId,
      supplierId,
      status,
      category,
      collaborationId,
      offset,
      limit,
    });
  }

  @Post('ideas/:id/evaluate')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'innovation_manager')
  @ApiOperation({ summary: 'Evaluate collaboration idea' })
  @ApiResponse({ status: 200, type: SupplierCollaborationIdea })
  async evaluateIdea(
    @Param('id') id: string,
    @Body() body: { evaluation: any },
    @CurrentUser() user: User,
  ): Promise<SupplierCollaborationIdea> {
    return this.service.evaluateIdea(id, body.evaluation, user.id);
  }

  // Portal Access
  @Post('portal-access')
  @Roles('admin', 'procurement_director', 'supplier_manager')
  @ApiOperation({ summary: 'Grant portal access to user' })
  @ApiResponse({ status: 201, type: SupplierCollaborationPortalAccess })
  async grantPortalAccess(
    @Body() body: Partial<SupplierCollaborationPortalAccess>,
    @CurrentUser() user: User,
  ): Promise<SupplierCollaborationPortalAccess> {
    return this.service.grantPortalAccess({
      ...body,
      organizationId: user.organizationId,
    }, user.id);
  }

  @Delete('portal-access/:id')
  @Roles('admin', 'procurement_director', 'supplier_manager')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke portal access' })
  async revokePortalAccess(@Param('id') id: string): Promise<void> {
    return this.service.revokePortalAccess(id);
  }

  @Get('portal-access')
  @Roles('admin', 'procurement_director', 'supplier_manager')
  @ApiOperation({ summary: 'List portal access for supplier' })
  @ApiResponse({ status: 200, type: [SupplierCollaborationPortalAccess] })
  async listPortalAccess(
    @CurrentUser() user: User,
    @Query('supplierId') supplierId: string,
  ): Promise<SupplierCollaborationPortalAccess[]> {
    return this.service.getPortalAccess(user.organizationId, supplierId);
  }

  // Recommendations & Analytics
  @Get('recommendations')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'category_manager', 'strategy_lead')
  @ApiOperation({ summary: 'Get AI-powered collaboration recommendations' })
  @ApiResponse({ status: 200 })
  async getRecommendations(@CurrentUser() user: User): Promise<any> {
    return this.service.getCollaborationRecommendations(user.organizationId);
  }

  @Get(['portfolio-summary', 'dashboard'])
  @Roles('admin', 'procurement_director', 'supplier_manager', 'cfo', 'ceo')
  @ApiOperation({ summary: 'Get collaboration portfolio summary' })
  @ApiResponse({ status: 200 })
  async getPortfolioSummary(@CurrentUser() user: User): Promise<any> {
    return this.service.getCollaborationPortfolioSummary(user.organizationId);
  }

  @Get('suppliers')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'category_manager', 'procurement_analyst')
  @ApiOperation({ summary: 'List suppliers in collaboration network' })
  async listNetworkSuppliers(@CurrentUser() user: User): Promise<any[]> {
    return this.service.listNetworkSuppliers(user.organizationId);
  }

  @Post('suppliers')
  @Roles('admin', 'procurement_director', 'supplier_manager')
  @ApiOperation({ summary: 'Register a supplier in collaboration network' })
  async createNetworkSupplier(@Body() body: any, @CurrentUser() user: User): Promise<any> {
    return this.service.createNetworkSupplier(user.organizationId, body);
  }

  // Quick Actions
  @Post('quick-start/vmi/:supplierId')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'inventory_manager')
  @ApiOperation({ summary: 'Quick-start VMI collaboration' })
  @ApiResponse({ status: 201, type: SupplierCollaboration })
  async quickStartVMI(
    @Param('supplierId') supplierId: string,
    @Body() body: { name: string; categories: string[] },
    @CurrentUser() user: User,
  ): Promise<SupplierCollaboration> {
    return this.service.createCollaboration({
      organizationId: user.organizationId,
      supplierId,
      collaborationType: CollaborationType.VENDOR_MANAGED_INVENTORY,
      name: body.name || `VMI with Supplier ${supplierId}`,
      description: 'Vendor Managed Inventory collaboration for improved inventory efficiency',
      scope: { categories: body.categories },
      commercialModel: { costSharing: { enabled: true, model: 'shared_savings', split: { buyer: 60, supplier: 40 } } },
      timeline: { startDate: new Date(), milestones: [] },
    }, user.id);
  }

  @Post('quick-start/strategic-partnership/:supplierId')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'strategy_lead')
  @ApiOperation({ summary: 'Quick-start strategic partnership' })
  @ApiResponse({ status: 201, type: SupplierCollaboration })
  async quickStartStrategicPartnership(
    @Param('supplierId') supplierId: string,
    @Body() body: { name: string; objectives: any[] },
    @CurrentUser() user: User,
  ): Promise<SupplierCollaboration> {
    return this.service.createCollaboration({
      organizationId: user.organizationId,
      supplierId,
      collaborationType: CollaborationType.STRATEGIC_PARTNERSHIP,
      name: body.name || `Strategic Partnership with Supplier ${supplierId}`,
      description: 'Strategic partnership for joint value creation',
      objectives: body.objectives || [],
      commercialModel: { revenueSharing: { enabled: true, model: 'joint_value', buyerShare: 50, supplierShare: 50 } },
      timeline: { startDate: new Date(), milestones: [] },
    }, user.id);
  }

  @Post('quick-start/joint-innovation/:supplierId')
  @Roles('admin', 'procurement_director', 'supplier_manager', 'innovation_manager', 'r&d_lead')
  @ApiOperation({ summary: 'Quick-start joint innovation' })
  @ApiResponse({ status: 201, type: SupplierCollaboration })
  async quickStartJointInnovation(
    @Param('supplierId') supplierId: string,
    @Body() body: { name: string; focusAreas: string[] },
    @CurrentUser() user: User,
  ): Promise<SupplierCollaboration> {
    return this.service.createCollaboration({
      organizationId: user.organizationId,
      supplierId,
      collaborationType: CollaborationType.JOINT_INNOVATION,
      name: body.name || `Joint Innovation with Supplier ${supplierId}`,
      description: 'Joint innovation program for co-development',
      scope: { categories: body.focusAreas },
      intellectualProperty: { foregroundIpOwnership: 'joint', licensingTerms: 'cross_license', confidentialityLevel: 'enhanced' },
      timeline: { startDate: new Date(), milestones: [] },
    }, user.id);
  }
}