import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { MarketplaceNetworkService } from './marketplace-network.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrganizationScopeGuard } from '../guards/org-scope.guard';

@ApiTags('Marketplace Network')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrganizationScopeGuard, RolesGuard)
@Controller('api/v1/private/marketplace-network')
export class MarketplaceNetworkController {
  constructor(private readonly service: MarketplaceNetworkService) {}

  // ==================== GROUP BUYS ====================

  @Post('group-buys')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Create a new group buy' })
  @ApiResponse({ status: 201, description: 'Group buy created successfully' })
  async createGroupBuy(@Body() data: any, @Request() req: any) {
    return this.service.createGroupBuy({
      ...data,
      organization_id: req.user.organization_id,
      organizer_organization_id: req.user.organization_id,
      created_by: req.user.id,
    });
  }

  @Get('group-buys')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'List group buys' })
  @ApiResponse({ status: 200, description: 'List of group buys' })
  async listGroupBuys(@Query() query: any, @Request() req: any) {
    return this.service.listGroupBuys(query, req.user.organization_id);
  }

  @Get('group-buys/stats')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get group buy statistics' })
  @ApiResponse({ status: 200, description: 'Group buy statistics' })
  async getGroupBuyStats(@Request() req: any) {
    return this.service.getGroupBuyStats(req.user.organization_id);
  }

  @Get('group-buys/:id')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get group buy details' })
  @ApiResponse({ status: 200, description: 'Group buy details with participants' })
  async getGroupBuy(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getGroupBuy(id, req.user.organization_id);
  }

  @Put('group-buys/:id')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Update a group buy' })
  @ApiResponse({ status: 200, description: 'Group buy updated successfully' })
  async updateGroupBuy(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: any,
    @Request() req: any,
  ) {
    return this.service.updateGroupBuy(id, data, req.user.id, req.user.organization_id);
  }

  @Post('group-buys/:id/publish')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Publish a group buy' })
  @ApiResponse({ status: 200, description: 'Group buy published' })
  async publishGroupBuy(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.publishGroupBuy(id, req.user.organization_id);
  }

  @Post('group-buys/:id/close')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Close a group buy' })
  @ApiResponse({ status: 200, description: 'Group buy closed' })
  async closeGroupBuy(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.closeGroupBuy(id, req.user.organization_id);
  }

  @Post('group-buys/:id/join')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Join a group buy' })
  @ApiResponse({ status: 201, description: 'Joined group buy successfully' })
  async joinGroupBuy(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { quantity: number; referred_by?: string; delivery_address?: any },
    @Request() req: any,
  ) {
    return this.service.joinGroupBuy(id, {
      ...data,
      organizationId: req.user.organization_id,
      created_by: req.user.id,
    });
  }

  @Post('group-buys/:id/commit')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager')
  @ApiOperation({ summary: 'Commit to a group buy' })
  @ApiResponse({ status: 200, description: 'Committed to group buy' })
  async commitToGroupBuy(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.commitToGroupBuy(id, req.user.organization_id, req.user.id);
  }

  @Get('group-buys/:id/participants')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get group buy participants' })
  @ApiResponse({ status: 200, description: 'List of participants' })
  async getGroupBuyParticipants(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getGroupBuyParticipants(id);
  }

  // ==================== SUPPLIER NETWORK ====================

  @Post('supplier-network/invite')
  @Roles('admin', 'manager', 'procurement_manager')
  @ApiOperation({ summary: 'Invite a supplier to network' })
  @ApiResponse({ status: 201, description: 'Invitation sent' })
  async inviteSupplier(@Body() data: any, @Request() req: any) {
    return this.service.inviteSupplier({
      ...data,
      buyer_organization_id: req.user.organization_id,
      invited_by: req.user.id,
    });
  }

  @Post('supplier-network/:id/accept')
  @Roles('admin', 'manager', 'procurement_manager')
  @ApiOperation({ summary: 'Accept supplier network invitation' })
  @ApiResponse({ status: 200, description: 'Invitation accepted' })
  async acceptInvitation(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.acceptInvitation(id, req.user.id);
  }

  @Get('supplier-network')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'List supplier network connections' })
  @ApiResponse({ status: 200, description: 'List of connections' })
  async listSupplierNetworks(
    @Query() query: any,
    @Query('as_buyer') asBuyer: string,
    @Request() req: any,
  ) {
    return this.service.listSupplierNetworks(query, req.user.organization_id, asBuyer !== 'false');
  }

  @Get('supplier-network/:buyerId/:supplierId')
  @Roles('admin', 'manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get specific supplier network connection' })
  @ApiResponse({ status: 200, description: 'Connection details' })
  async getSupplierNetwork(@Param('buyerId', ParseUUIDPipe) buyerId: string, @Param('supplierId', ParseUUIDPipe) supplierId: string) {
    return this.service.getSupplierNetwork(buyerId, supplierId);
  }

  @Put('supplier-network/:id/performance')
  @Roles('admin', 'manager', 'procurement_manager')
  @ApiOperation({ summary: 'Update supplier performance metrics' })
  @ApiResponse({ status: 200, description: 'Performance updated' })
  async updateSupplierNetworkPerformance(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() performance: any,
  ) {
    return this.service.updateSupplierNetworkPerformance(id, performance);
  }

  @Get('supplier-network/stats')
  @Roles('admin', 'manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get supplier network statistics' })
  @ApiResponse({ status: 200, description: 'Network statistics' })
  async getSupplierNetworkStats(
    @Query('as_buyer') asBuyer: string,
    @Request() req: any,
  ) {
    return this.service.getSupplierNetworkStats(req.user.organization_id, asBuyer !== 'false');
  }

  // ==================== DISCOVERY & RECOMMENDATIONS ====================

  @Post('discovery/track')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Track a marketplace discovery event' })
  @ApiResponse({ status: 201, description: 'Discovery tracked' })
  async trackDiscovery(@Body() data: any, @Request() req: any) {
    return this.service.trackDiscovery({
      ...data,
      organization_id: req.user.organization_id,
      user_id: req.user.id,
    });
  }

  @Get('recommendations')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get personalized recommendations' })
  @ApiResponse({ status: 200, description: 'Recommendations' })
  async getRecommendations(
    @Query('limit') limit: number,
    @Request() req: any,
  ) {
    return this.service.getRecommendations(req.user.organization_id, req.user.id, limit || 10);
  }

  @Post('recommendations/:id/shown')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Mark recommendation as shown' })
  @ApiResponse({ status: 200, description: 'Marked as shown' })
  async markRecommendationShown(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.markRecommendationShown(id);
  }

  @Post('recommendations/:id/clicked')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Mark recommendation as clicked' })
  @ApiResponse({ status: 200, description: 'Marked as clicked' })
  async markRecommendationClicked(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.markRecommendationClicked(id);
  }

  @Post('recommendations/:id/dismissed')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Mark recommendation as dismissed' })
  @ApiResponse({ status: 200, description: 'Marked as dismissed' })
  async markRecommendationDismissed(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.markRecommendationDismissed(id);
  }

  @Post('recommendations/:id/converted')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Mark recommendation as converted' })
  @ApiResponse({ status: 200, description: 'Marked as converted' })
  async markRecommendationConverted(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { conversion_entity_id: string },
  ) {
    return this.service.markRecommendationConverted(id, body.conversion_entity_id);
  }

  @Get('discovery/stats')
  @Roles('admin', 'manager', 'procurement_manager', 'sales_manager', 'viewer')
  @ApiOperation({ summary: 'Get discovery statistics' })
  @ApiResponse({ status: 200, description: 'Discovery statistics' })
  async getDiscoveryStats(@Request() req: any) {
    return this.service.getDiscoveryStats(req.user.organization_id);
  }
}
