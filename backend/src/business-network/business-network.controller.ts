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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';

import { BusinessNetworkService } from './business-network.service';
import {
  NetworkNodeType,
  NetworkNodeStatus,
  ConnectionType,
  ConnectionStatus,
  GroupBuyingStatus,
  GroupBuyingRole,
  InvitationStatus,
  DiscoveryIntent,
  TransactionType,
  BNNetworkNodeEntity,
  BNConnectionEntity,
  BNGroupBuyingEntity,
  BNGroupBuyingParticipantEntity,
  BNGroupBuyingBidEntity,
  BNInvitationEntity,
  BNDiscoveryRequestEntity,
  BNDiscoveryResponseEntity,
  BNTransactionEntity,
  BNReviewEntity,
  BNConsortiumEntity,
  BNConsortiumMemberEntity,
  BNNetworkAnalyticsEntity,
} from './entities/business-network.entity';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('Business Network')
@ApiBearerAuth()
@Controller('api/v1/private/business-network')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class BusinessNetworkController {
  constructor(private readonly service: BusinessNetworkService) {}

  // ==================== NETWORK NODE ====================

  @Post('node')
  @Roles('admin', 'network_admin')
  @ApiOperation({ summary: 'Create network node for organization' })
  @ApiResponse({ status: 201, type: BNNetworkNodeEntity })
  async createNetworkNode(
    @CurrentUser() user: User,
    @Body() data: {
      nodeType: NetworkNodeType;
      displayName: string;
      legalName?: string;
      description?: string;
      website?: string;
      logoUrl?: string;
      industry?: string;
      subIndustry?: string;
      region?: string;
      country?: string;
      city?: string;
      address?: string;
      coordinates?: { lat: number; lng: number };
      employeeCount?: number;
      annualRevenueUsd?: number;
      certifications?: Array<{ name: string; issuer: string; validUntil: Date; certificateUrl: string }>;
      capabilities?: string[];
      productsServices?: Array<{ category: string; name: string; description: string; hsCode: string }>;
      preferredPaymentTerms?: string;
      preferredCurrencies?: string[];
      shippingRegions?: string[];
      minimumOrderValue?: number;
      maximumOrderValue?: number;
      leadTimeDays?: number;
      qualityStandards?: string[];
      networkPreferences?: BNNetworkNodeEntity['networkPreferences'];
      metadata?: Record<string, any>;
    },
  ): Promise<BNNetworkNodeEntity> {
    return this.service.createNetworkNode(user.organization_id, user.id, data);
  }

  @Get('node')
  @Roles('admin', 'network_admin', 'network_user', 'viewer')
  @ApiOperation({ summary: 'Get organization network node' })
  @ApiResponse({ status: 200, type: BNNetworkNodeEntity })
  async getNetworkNode(
    @CurrentUser() user: User,
  ): Promise<BNNetworkNodeEntity | null> {
    return this.service.getNetworkNode(user.organization_id);
  }

  @Patch('node')
  @Roles('admin', 'network_admin')
  @ApiOperation({ summary: 'Update network node' })
  @ApiResponse({ status: 200, type: BNNetworkNodeEntity })
  async updateNetworkNode(
    @CurrentUser() user: User,
    @Body() data: Partial<BNNetworkNodeEntity>,
  ): Promise<BNNetworkNodeEntity> {
    return this.service.updateNetworkNode(user.organization_id, user.id, data);
  }

  @Post('node/:id/verify')
  @Roles('admin', 'platform_admin')
  @ApiOperation({ summary: 'Verify network node (platform admin only)' })
  @ApiResponse({ status: 200, type: BNNetworkNodeEntity })
  async verifyNetworkNode(
    @CurrentUser() user: User,
    @Param('id') nodeId: string,
    @Body() data: { verificationLevel: 'basic' | 'enhanced' | 'premium' },
  ): Promise<BNNetworkNodeEntity> {
    return this.service.verifyNetworkNode(user.organization_id, user.id, nodeId, data.verificationLevel);
  }

  @Get('nodes/search')
  @Roles('admin', 'network_admin', 'network_user', 'viewer')
  @ApiOperation({ summary: 'Search network nodes' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'nodeType', required: false, enum: NetworkNodeType })
  @ApiQuery({ name: 'industry', required: false })
  @ApiQuery({ name: 'region', required: false })
  @ApiQuery({ name: 'country', required: false })
  @ApiQuery({ name: 'capabilities', required: false, type: [String] })
  @ApiQuery({ name: 'certifications', required: false, type: [String] })
  @ApiQuery({ name: 'minReputationScore', required: false, type: Number })
  @ApiQuery({ name: 'minFinancialHealthScore', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, enum: NetworkNodeStatus })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async searchNetworkNodes(
    @CurrentUser() user: User,
    @Query('nodeType') nodeType?: NetworkNodeType,
    @Query('industry') industry?: string,
    @Query('region') region?: string,
    @Query('country') country?: string,
    @Query('capabilities') capabilities?: string[],
    @Query('certifications') certifications?: string[],
    @Query('minReputationScore') minReputationScore?: number,
    @Query('minFinancialHealthScore') minFinancialHealthScore?: number,
    @Query('status') status?: NetworkNodeStatus,
    @Query('search') search?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ): Promise<{ nodes: BNNetworkNodeEntity[]; total: number }> {
    return this.service.searchNetworkNodes(user.organization_id, {
      nodeType,
      industry,
      region,
      country,
      capabilities,
      certifications,
      minReputationScore,
      minFinancialHealthScore,
      status,
      search,
      limit,
      offset,
    });
  }

  @Get('nodes/recommended')
  @Roles('admin', 'network_admin', 'network_user')
  @ApiOperation({ summary: 'Get AI-recommended connections' })
  @ApiResponse({ status: 200, type: [BNNetworkNodeEntity] })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getRecommendedConnections(
    @CurrentUser() user: User,
    @Query('limit') limit?: number,
  ): Promise<BNNetworkNodeEntity[]> {
    return this.service.getRecommendedConnections(user.organization_id, limit);
  }

  // ==================== CONNECTIONS ====================

  @Post('connections')
  @Roles('admin', 'network_admin', 'network_user')
  @ApiOperation({ summary: 'Create connection request' })
  @ApiResponse({ status: 201, type: BNConnectionEntity })
  async createConnection(
    @CurrentUser() user: User,
    @Body() data: {
      targetNodeId: string;
      connectionType: ConnectionType;
      terms?: BNConnectionEntity['terms'];
      message?: string;
    },
  ): Promise<BNConnectionEntity> {
    return this.service.createConnection(user.organization_id, user.id, data);
  }

  @Get('connections')
  @Roles('admin', 'network_admin', 'network_user', 'viewer')
  @ApiOperation({ summary: 'Get connections' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false, enum: ConnectionStatus })
  @ApiQuery({ name: 'connectionType', required: false, enum: ConnectionType })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getConnections(
    @CurrentUser() user: User,
    @Query('status') status?: ConnectionStatus,
    @Query('connectionType') connectionType?: ConnectionType,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ): Promise<{ connections: BNConnectionEntity[]; total: number }> {
    return this.service.getConnections(user.organization_id, { status, connectionType, limit, offset });
  }

  @Patch('invitations/:id/respond')
  @Roles('admin', 'network_admin', 'network_user')
  @ApiOperation({ summary: 'Respond to connection invitation' })
  @ApiResponse({ status: 200, type: BNInvitationEntity })
  async respondToInvitation(
    @CurrentUser() user: User,
    @Param('id') invitationId: string,
    @Body() data: { accept: boolean; message?: string },
  ): Promise<BNInvitationEntity> {
    return this.service.respondToInvitation(user.organization_id, user.id, invitationId, data);
  }

  @Delete('connections/:id')
  @Roles('admin', 'network_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Terminate connection' })
  @ApiResponse({ status: 204 })
  async terminateConnection(
    @CurrentUser() user: User,
    @Param('id') connectionId: string,
    @Body() data: { reason: string },
  ): Promise<BNConnectionEntity> {
    return this.service.terminateConnection(user.organization_id, user.id, connectionId, data.reason);
  }

  // ==================== GROUP BUYING ====================

  @Post('group-buying')
  @Roles('admin', 'network_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Create group buying initiative' })
  @ApiResponse({ status: 201, type: BNGroupBuyingEntity })
  async createGroupBuy(
    @CurrentUser() user: User,
    @Body() data: {
      title: string;
      description?: string;
      category: string;
      subCategory?: string;
      productSpecification: BNGroupBuyingEntity['productSpecification'];
      targetQuantity: number;
      quantityUnit: string;
      estimatedUnitPrice?: number;
      currency?: string;
      deliveryLocation: BNGroupBuyingEntity['deliveryLocation'];
      deliveryDate?: Date;
      paymentTerms?: string;
      minimumParticipants?: number;
      maximumParticipants?: number;
      deadline: Date;
      metadata?: Record<string, any>;
    },
  ): Promise<BNGroupBuyingEntity> {
    return this.service.createGroupBuy(user.organization_id, user.id, data);
  }

  @Get('group-buying')
  @Roles('admin', 'network_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get group buying initiatives' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false, enum: GroupBuyingStatus })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getGroupBuys(
    @CurrentUser() user: User,
    @Query('status') status?: GroupBuyingStatus,
    @Query('category') category?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ): Promise<{ groupBuys: BNGroupBuyingEntity[]; total: number }> {
    return this.service.getGroupBuys(user.organization_id, { status, category, limit, offset });
  }

  @Post('group-buying/:id/join')
  @Roles('admin', 'network_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Join group buying initiative' })
  @ApiResponse({ status: 201, type: BNGroupBuyingParticipantEntity })
  async joinGroupBuy(
    @CurrentUser() user: User,
    @Param('id') groupBuyId: string,
    @Body() data: {
      committedQuantity: number;
      maxPricePerUnit?: number;
      deliveryLocation?: BNGroupBuyingParticipantEntity['deliveryLocation'];
      specialRequirements?: string;
      role?: GroupBuyingRole;
    },
  ): Promise<BNGroupBuyingParticipantEntity> {
    return this.service.joinGroupBuy(user.organization_id, user.id, groupBuyId, data);
  }

  @Post('group-buying/:id/bids')
  @Roles('admin', 'network_admin', 'supplier_manager')
  @ApiOperation({ summary: 'Submit bid for group buy' })
  @ApiResponse({ status: 201, type: BNGroupBuyingBidEntity })
  async submitGroupBuyBid(
    @CurrentUser() user: User,
    @Param('id') groupBuyId: string,
    @Body() data: {
      unitPrice: number;
      currency?: string;
      availableQuantity: number;
      deliveryLeadTimeDays: number;
      paymentTerms?: string;
      warrantyTerms?: string;
      certificationsProvided?: string[];
      technicalCompliance?: Record<string, boolean>;
      esgCommitments?: string;
    },
  ): Promise<BNGroupBuyingBidEntity> {
    return this.service.submitGroupBuyBid(user.organization_id, user.id, groupBuyId, data);
  }

  @Patch('group-buying/:id/evaluate')
  @Roles('admin', 'network_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Evaluate group buy bids' })
  @ApiResponse({ status: 200, type: [BNGroupBuyingBidEntity] })
  async evaluateGroupBuyBids(
    @CurrentUser() user: User,
    @Param('id') groupBuyId: string,
    @Body() data: {
      evaluations: Array<{
        bidId: string;
        score: number;
        notes?: string;
        status: 'shortlisted' | 'awarded' | 'rejected';
      }>;
    },
  ): Promise<BNGroupBuyingBidEntity[]> {
    return this.service.evaluateGroupBuyBids(user.organization_id, user.id, groupBuyId, data.evaluations);
  }

  @Get('group-buying/:id/participants')
  @Roles('admin', 'network_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get group buy participants' })
  @ApiResponse({ status: 200, type: [BNGroupBuyingParticipantEntity] })
  async getGroupBuyParticipants(
    @CurrentUser() user: User,
    @Param('id') groupBuyId: string,
  ): Promise<BNGroupBuyingParticipantEntity[]> {
    // Implementation
    return [];
  }

  @Get('group-buying/:id/bids')
  @Roles('admin', 'network_admin', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get group buy bids' })
  @ApiResponse({ status: 200, type: [BNGroupBuyingBidEntity] })
  async getGroupBuyBids(
    @CurrentUser() user: User,
    @Param('id') groupBuyId: string,
  ): Promise<BNGroupBuyingBidEntity[]> {
    // Implementation
    return [];
  }

  // ==================== DISCOVERY ====================

  @Post('discovery')
  @Roles('admin', 'network_admin', 'procurement_manager', 'supplier_manager')
  @ApiOperation({ summary: 'Create discovery request' })
  @ApiResponse({ status: 201, type: BNDiscoveryRequestEntity })
  async createDiscoveryRequest(
    @CurrentUser() user: User,
    @Body() data: {
      intent: DiscoveryIntent;
      title: string;
      description: string;
      category: string;
      subCategory?: string;
      specifications?: Record<string, any>;
      quantity?: number;
      quantityUnit?: string;
      budgetMin?: number;
      budgetMax?: number;
      currency?: string;
      preferredRegion?: string;
      preferredCountries?: string[];
      requiredCertifications?: string[];
      timeline?: string;
      isAnonymous?: boolean;
      matchCriteria?: BNDiscoveryRequestEntity['matchCriteria'];
      metadata?: Record<string, any>;
    },
  ): Promise<BNDiscoveryRequestEntity> {
    return this.service.createDiscoveryRequest(user.organization_id, user.id, data);
  }

  @Get('discovery')
  @Roles('admin', 'network_admin', 'procurement_manager', 'supplier_manager', 'viewer')
  @ApiOperation({ summary: 'Get discovery requests' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'intent', required: false, enum: DiscoveryIntent })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getDiscoveryRequests(
    @CurrentUser() user: User,
    @Query('intent') intent?: DiscoveryIntent,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ): Promise<{ requests: BNDiscoveryRequestEntity[]; total: number }> {
    return this.service.getDiscoveryRequests(user.organization_id, { intent, status, category, limit, offset });
  }

  @Post('discovery/:id/respond')
  @Roles('admin', 'network_admin', 'procurement_manager', 'supplier_manager')
  @ApiOperation({ summary: 'Respond to discovery request' })
  @ApiResponse({ status: 201, type: BNDiscoveryResponseEntity })
  async respondToDiscoveryRequest(
    @CurrentUser() user: User,
    @Param('id') requestId: string,
    @Body() data: {
      responseType: 'interest' | 'proposal' | 'question' | 'decline';
      message?: string;
      proposedTerms?: Record<string, any>;
    },
  ): Promise<BNDiscoveryResponseEntity> {
    return this.service.respondToDiscoveryRequest(user.organization_id, user.id, requestId, data);
  }

  @Get('discovery/:id/responses')
  @Roles('admin', 'network_admin', 'procurement_manager', 'supplier_manager', 'viewer')
  @ApiOperation({ summary: 'Get discovery responses' })
  @ApiResponse({ status: 200, type: [BNDiscoveryResponseEntity] })
  async getDiscoveryResponses(
    @CurrentUser() user: User,
    @Param('id') requestId: string,
  ): Promise<BNDiscoveryResponseEntity[]> {
    // Implementation
    return [];
  }

  // ==================== REVIEWS ====================

  @Post('reviews')
  @Roles('admin', 'network_admin', 'network_user')
  @ApiOperation({ summary: 'Create review for network node' })
  @ApiResponse({ status: 201, type: BNReviewEntity })
  async createReview(
    @CurrentUser() user: User,
    @Body() data: {
      revieweeNodeId: string;
      connectionId?: string;
      transactionId?: string;
      rating: number;
      title?: string;
      comment?: string;
      categories?: BNReviewEntity['categories'];
      isPublic?: boolean;
    },
  ): Promise<BNReviewEntity> {
    return this.service.createReview(user.organization_id, user.id, data);
  }

  @Get('reviews')
  @Roles('admin', 'network_admin', 'network_user', 'viewer')
  @ApiOperation({ summary: 'Get reviews' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'revieweeNodeId', required: false })
  @ApiQuery({ name: 'reviewerNodeId', required: false })
  @ApiQuery({ name: 'minRating', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getReviews(
    @CurrentUser() user: User,
    @Query('revieweeNodeId') revieweeNodeId?: string,
    @Query('reviewerNodeId') reviewerNodeId?: string,
    @Query('minRating') minRating?: number,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ): Promise<{ reviews: BNReviewEntity[]; total: number }> {
    return this.service.getReviews(user.organization_id, { revieweeNodeId, reviewerNodeId, minRating, limit, offset });
  }

  // ==================== CONSORTIUMS ====================

  @Post('consortiums')
  @Roles('admin', 'network_admin')
  @ApiOperation({ summary: 'Create consortium' })
  @ApiResponse({ status: 201, type: BNConsortiumEntity })
  async createConsortium(
    @CurrentUser() user: User,
    @Body() data: {
      name: string;
      description?: string;
      purpose: string;
      industry?: string;
      governanceModel: BNConsortiumEntity['governanceModel'];
      membershipRules: BNConsortiumEntity['membershipRules'];
      metadata?: Record<string, any>;
    },
  ): Promise<BNConsortiumEntity> {
    return this.service.createConsortium(user.organization_id, user.id, data);
  }

  @Post('consortiums/:id/join')
  @Roles('admin', 'network_admin')
  @ApiOperation({ summary: 'Join consortium' })
  @ApiResponse({ status: 201, type: BNConsortiumMemberEntity })
  async joinConsortium(
    @CurrentUser() user: User,
    @Param('id') consortiumId: string,
    @Body() data: { role?: string },
  ): Promise<BNConsortiumMemberEntity> {
    return this.service.joinConsortium(user.organization_id, user.id, consortiumId, data.role);
  }

  @Get('consortiums')
  @Roles('admin', 'network_admin', 'viewer')
  @ApiOperation({ summary: 'Get consortiums' })
  @ApiResponse({ status: 200, type: [BNConsortiumEntity] })
  async getConsortiums(
    @CurrentUser() user: User,
  ): Promise<BNConsortiumEntity[]> {
    // Implementation
    return [];
  }

  // ==================== ANALYTICS ====================

  @Get('analytics')
  @Roles('admin', 'network_admin', 'viewer')
  @ApiOperation({ summary: 'Get network analytics' })
  @ApiResponse({ status: 200, type: [BNNetworkAnalyticsEntity] })
  @ApiQuery({ name: 'startDate', required: true })
  @ApiQuery({ name: 'endDate', required: true })
  async getNetworkAnalytics(
    @CurrentUser() user: User,
    @Query('startDate') startDate: Date,
    @Query('endDate') endDate: Date,
  ): Promise<BNNetworkAnalyticsEntity[]> {
    return this.service.getNetworkAnalytics(user.organization_id, startDate, endDate);
  }

  @Get('overview')
  @Roles('admin', 'network_admin', 'network_user', 'viewer')
  @ApiOperation({ summary: 'Get network overview' })
  @ApiResponse({ status: 200 })
  async getNetworkOverview(
    @CurrentUser() user: User,
  ): Promise<any> {
    return this.service.getNetworkOverview(user.organization_id);
  }
}