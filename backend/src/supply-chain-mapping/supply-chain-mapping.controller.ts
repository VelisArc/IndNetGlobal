import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { SupplyChainMappingService } from './supply-chain-mapping.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/supply-chain-mapping')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SupplyChainMappingController {
  constructor(private readonly scm: SupplyChainMappingService) {}

  // ------------------------------------------------------------ Nodes
  @Get('nodes')
  @Roles(...READ_ROLES)
  listNodes(
    @Req() req: any,
    @Query('node_type') nodeType?: string,
    @Query('tier_level') tierLevel?: string,
    @Query('risk_level') riskLevel?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.scm.listNodes(req.user.organization_id, {
      node_type: nodeType,
      tier_level: tierLevel ? Number(tierLevel) : undefined,
      risk_level: riskLevel,
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('nodes')
  @Roles(...WRITE_ROLES)
  createNode(@Req() req: any, @Body() body: any) {
    return this.scm.createNode(req.user, body);
  }

  @Get('nodes/:id')
  @Roles(...READ_ROLES)
  getNode(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.scm.getNode(req.user.organization_id, id);
  }

  @Post('nodes/:id')
  @Roles(...WRITE_ROLES)
  updateNode(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.scm.updateNode(req.user.organization_id, id, body);
  }

  @Post('nodes/:id/risk')
  @Roles(...WRITE_ROLES)
  assessRisk(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.scm.assessRisk(req.user, id, body);
  }

  // ------------------------------------------------------------ Relationships
  @Get('relationships')
  @Roles(...READ_ROLES)
  listRelationships(
    @Req() req: any,
    @Query('parent_node_id') parentNodeId?: string,
    @Query('child_node_id') childNodeId?: string,
    @Query('relationship_type') relationshipType?: string,
  ) {
    return this.scm.listRelationships(req.user.organization_id, {
      parent_node_id: parentNodeId,
      child_node_id: childNodeId,
      relationship_type: relationshipType,
    });
  }

  @Post('relationships')
  @Roles(...WRITE_ROLES)
  createRelationship(@Req() req: any, @Body() body: any) {
    return this.scm.createRelationship(req.user, body);
  }

  @Post('relationships/:id')
  @Roles(...WRITE_ROLES)
  updateRelationship(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.scm.updateRelationship(req.user.organization_id, id, body);
  }

  // ------------------------------------------------------------ Tier Graph & Risk
  @Get('graph')
  @Roles(...READ_ROLES)
  getGraph(
    @Req() req: any,
    @Query('root_node_id') rootNodeId?: string,
    @Query('max_depth') maxDepth?: string,
  ) {
    return this.scm.getTierGraph(req.user.organization_id, {
      root_node_id: rootNodeId,
      max_depth: maxDepth ? Number(maxDepth) : undefined,
    });
  }

  @Get('risk-summary')
  @Roles(...READ_ROLES)
  riskSummary(@Req() req: any) {
    return this.scm.getRiskSummary(req.user.organization_id);
  }

  @Get('heatmap')
  @Roles(...READ_ROLES)
  heatmap(@Req() req: any) {
    return this.scm.getHeatmap(req.user.organization_id);
  }

  // ------------------------------------------------------------ Critical Path
  @Get('critical-path')
  @Roles(...READ_ROLES)
  criticalPath(@Req() req: any) {
    return this.scm.getCriticalPath(req.user.organization_id);
  }
}
