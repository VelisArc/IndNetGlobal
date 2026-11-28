import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { MultiTierVisibilityService } from '../services/multi-tier-visibility.service';
import {
  SupplyChainTier,
  NodeType,
  RelationshipType,
  RiskLevel,
  VisibilityLevel,
  AlertType,
  DataSourceType,
} from '../entities/multi-tier-visibility.entity';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../auth/guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Multi-Tier Visibility')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/multi-tier-visibility')
export class MultiTierVisibilityController {
  constructor(private readonly service: MultiTierVisibilityService) {}

  // ============================================================
  // Supply Chain Node Management
  // ============================================================

  @Post('nodes')
  @Roles('owner', 'admin', 'supply_chain_admin')
  @ApiOperation({ summary: 'Create supply chain node' })
  async createNode(
    @Body() dto: {
      name: string;
      code: string;
      nodeType: NodeType;
      tier: SupplyChainTier;
      supplierId?: string;
      parentNodeId?: string;
      location?: any;
      contact?: any;
      capabilities?: any;
      performanceMetrics?: any;
      financialHealth?: any;
      riskFactors?: any[];
      compliance?: any;
      visibilityLevel?: VisibilityLevel;
      dataSources?: any[];
      relationships?: any[];
      subSuppliers?: any[];
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.service.createNode(dto, user.id, req.organizationId);
  }

  @Get('nodes')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager', 'supply_chain_viewer')
  @ApiOperation({ summary: 'List supply chain nodes' })
  @ApiQuery({ name: 'tier', required: false, enum: SupplyChainTier })
  @ApiQuery({ name: 'nodeType', required: false, enum: NodeType })
  @ApiQuery({ name: 'riskLevel', required: false, enum: RiskLevel })
  @ApiQuery({ name: 'visibilityLevel', required: false, enum: VisibilityLevel })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'parentNodeId', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listNodes(
    @Query('tier') tier: SupplyChainTier | undefined = undefined,
    @Query('nodeType') nodeType: NodeType | undefined = undefined,
    @Query('riskLevel') riskLevel: RiskLevel | undefined = undefined,
    @Query('visibilityLevel') visibilityLevel: VisibilityLevel | undefined = undefined,
    @Query('search') search: string | undefined = undefined,
    @Query('parentNodeId') parentNodeId: string | undefined = undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Req() req: any,
  ) {
    return this.service.listNodes({
      organizationId: req.organizationId,
      tier,
      nodeType,
      riskLevel,
      visibilityLevel,
      search,
      parentNodeId,
    }, Number(page), Number(limit));
  }

  @Get('nodes/:id')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager', 'supply_chain_viewer')
  @ApiOperation({ summary: 'Get supply chain node details' })
  async getNode(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.service.getNode(req.organizationId, id);
  }

  @Get('nodes/:id/hierarchy')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager', 'supply_chain_viewer')
  @ApiOperation({ summary: 'Get node with hierarchy' })
  @ApiQuery({ name: 'maxDepth', required: false, type: Number })
  async getNodeWithHierarchy(
    @Param('id') id: string,
    @Query('maxDepth') maxDepth = 3,
    @Req() req: any,
  ) {
    return this.service.getNodeWithHierarchy(req.organizationId, id, Number(maxDepth));
  }

  @Put('nodes/:id')
  @Roles('owner', 'admin', 'supply_chain_admin')
  @ApiOperation({ summary: 'Update supply chain node' })
  async updateNode(
    @Param('id') id: string,
    @Body() dto: any,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.service.updateNode(req.organizationId, id, dto, user.id);
  }

  @Delete('nodes/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete supply chain node' })
  async deleteNode(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.service.deleteNode(req.organizationId, id, user.id);
  }

  // ============================================================
  // Link Management
  // ============================================================

  @Post('links')
  @Roles('owner', 'admin', 'supply_chain_admin')
  @ApiOperation({ summary: 'Create supply chain link' })
  async createLink(
    @Body() dto: {
      sourceNodeId: string;
      targetNodeId: string;
      relationshipType: RelationshipType;
      volumeShare?: number;
      strength?: number;
      contractDetails?: any;
      logistics?: any;
      quality?: any;
      risk?: any;
      startDate?: string;
      endDate?: string;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.service.createLink(
      {
        ...dto,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      },
      user.id,
      req.organizationId,
    );
  }

  @Get('links')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_viewer')
  @ApiOperation({ summary: 'List supply chain links' })
  @ApiQuery({ name: 'nodeId', required: false })
  async getLinks(
    @Query('nodeId') nodeId: string | undefined = undefined,
    @Req() req: any,
  ) {
    return this.service.getLinks(req.organizationId, nodeId);
  }

  // ============================================================
  // Event/Alert Management
  // ============================================================

  @Post('events')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager')
  @ApiOperation({ summary: 'Create supply chain event/alert' })
  async createEvent(
    @Body() dto: {
      nodeId: string;
      eventType: AlertType;
      severity: RiskLevel;
      title: string;
      description: string;
      impact?: any;
      rootCause?: any;
      recommendedActions?: any[];
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.service.createEvent(dto, user.id, req.organizationId);
  }

  @Get('events')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager', 'supply_chain_viewer')
  @ApiOperation({ summary: 'List supply chain events' })
  @ApiQuery({ name: 'nodeId', required: false })
  @ApiQuery({ name: 'eventType', required: false, enum: AlertType })
  @ApiQuery({ name: 'severity', required: false, enum: RiskLevel })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'acknowledged', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getEvents(
    @Query('nodeId') nodeId: string | undefined = undefined,
    @Query('eventType') eventType: AlertType | undefined = undefined,
    @Query('severity') severity: RiskLevel | undefined = undefined,
    @Query('startDate') startDate: string | undefined = undefined,
    @Query('endDate') endDate: string | undefined = undefined,
    @Query('acknowledged') acknowledged: boolean | undefined = undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Req() req: any,
  ) {
    return this.service.getEvents(req.organizationId, {
      nodeId,
      eventType,
      severity,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      acknowledged,
    }, Number(page), Number(limit));
  }

  @Post('events/:id/acknowledge')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager', 'supply_chain_viewer')
  @ApiOperation({ summary: 'Acknowledge event' })
  async acknowledgeEvent(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.service.acknowledgeEvent(req.organizationId, id, user.id);
  }

  // ============================================================
  // Supply Chain Mapping
  // ============================================================

  @Post('maps')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager')
  @ApiOperation({ summary: 'Create supply chain map' })
  async createMap(
    @Body() dto: {
      name: string;
      description?: string;
      nodes: any[];
      links: any[];
      viewConfig?: any;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.service.createMap(dto, user.id, req.organizationId);
  }

  @Get('maps')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager', 'supply_chain_viewer')
  @ApiOperation({ summary: 'List supply chain maps' })
  async listMaps(
    @Req() req: any,
  ) {
    return this.service.listMaps(req.organizationId);
  }

  @Get('maps/:id')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager', 'supply_chain_viewer')
  @ApiOperation({ summary: 'Get supply chain map' })
  async getMap(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.service.getMap(req.organizationId, id);
  }

  @Post('maps/generate')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager')
  @ApiOperation({ summary: 'Generate map from data' })
  async generateMap(
    @Body() dto: {
      name: string;
      rootNodeId: string;
      maxDepth?: number;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.service.generateMapFromData(req.organizationId, dto.name, dto.rootNodeId, dto.maxDepth || 3);
  }

  // ============================================================
  // Risk Assessment
  // ============================================================

  @Post('risk-assessments')
  @Roles('owner', 'admin', 'supply_chain_admin', 'risk_manager')
  @ApiOperation({ summary: 'Create risk assessment' })
  async createRiskAssessment(
    @Body() dto: {
      nodeId?: string;
      name: string;
      description?: string;
      assessmentType: string;
      methodology: any;
      findings?: any[];
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.service.createRiskAssessment(dto, user.id, req.organizationId);
  }

  @Post('risk-assessments/:nodeId/run')
  @Roles('owner', 'admin', 'supply_chain_admin', 'risk_manager')
  @ApiOperation({ summary: 'Run risk assessment for node' })
  async runRiskAssessment(
    @Param('nodeId') nodeId: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.service.runRiskAssessment(req.organizationId, nodeId, user.id);
  }

  @Get('risk-assessments')
  @Roles('owner', 'admin', 'supply_chain_admin', 'risk_manager', 'supply_chain_viewer')
  @ApiOperation({ summary: 'List risk assessments' })
  @ApiQuery({ name: 'nodeId', required: false })
  async getRiskAssessments(
    @Query('nodeId') nodeId: string | undefined = undefined,
    @Req() req: any,
  ) {
    return this.service.getRiskAssessments(req.organizationId, nodeId);
  }

  // ============================================================
  // Scenario Planning
  // ============================================================

  @Post('scenarios')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager')
  @ApiOperation({ summary: 'Create scenario plan' })
  async createScenarioPlan(
    @Body() dto: {
      name: string;
      description?: string;
      scenarioType: string;
      assumptions: any;
    },
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.service.createScenarioPlan(dto, user.id, req.organizationId);
  }

  @Post('scenarios/:id/simulate')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager')
  @ApiOperation({ summary: 'Run scenario simulation' })
  async runScenarioSimulation(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Req() req: any,
  ) {
    return this.service.runScenarioSimulation(req.organizationId, id, user.id);
  }

  @Get('scenarios')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager', 'supply_chain_viewer')
  @ApiOperation({ summary: 'List scenario plans' })
  async listScenarioPlans(
    @Req() req: any,
  ) {
    return this.service.listScenarioPlans(req.organizationId);
  }

  // ============================================================
  // KPIs & Analytics
  // ============================================================

  @Post('kpis/compute/:date')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Compute daily KPIs' })
  async computeDailyKPIs(
    @Param('date') date: string,
    @Req() req: any,
  ) {
    return this.service.computeDailyKPIs(req.organizationId, new Date(date));
  }

  @Get('kpis')
  @Roles('owner', 'admin', 'supply_chain_admin', 'supply_chain_manager', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Get KPIs' })
  @ApiQuery({ name: 'dateFrom', required: true })
  @ApiQuery({ name: 'dateTo', required: true })
  async getKPIs(
    @Query('dateFrom') dateFrom: string,
    @Query('dateTo') dateTo: string,
    @Req() req: any,
  ) {
    return this.service.getKPIs(req.organizationId, new Date(dateFrom), new Date(dateTo));
  }
}