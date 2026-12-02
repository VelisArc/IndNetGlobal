import {
  Body,
  Controller,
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
import { SupplyChainDigitalTwinService } from './supply-chain-digital-twin.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

const ADMIN_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

@Controller('api/v1/private/supply-chain-digital-twin')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SupplyChainDigitalTwinController {
  constructor(private readonly svc: SupplyChainDigitalTwinService) {}

  // ============================================================
  // NETWORK NODES
  // ============================================================

  @Post('nodes')
  @Roles(...WRITE_ROLES)
  createNode(@Req() req: any, @Body() body: any) {
    return this.svc.createNetworkNode(req.user.organization_id, req.user.id, body);
  }

  @Get('nodes')
  @Roles(...READ_ROLES)
  listNodes(
    @Req() req: any,
    @Query('node_type') node_type?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listNodes(req.user.organization_id, {
      node_type,
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('nodes/:id')
  @Roles(...READ_ROLES)
  getNode(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getNode(req.user.organization_id, id);
  }

  @Post('nodes/sync')
  @Roles(...ADMIN_ROLES)
  syncFromOperations(@Req() req: any) {
    return this.svc.syncFromOperationalData(req.user.organization_id, req.user.id);
  }

  // ============================================================
  // NETWORK EDGES
  // ============================================================

  @Get('edges')
  @Roles(...READ_ROLES)
  listEdges(
    @Req() req: any,
    @Query('edge_type') edge_type?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listEdges(req.user.organization_id, {
      edge_type,
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('edges/:id')
  @Roles(...READ_ROLES)
  getEdge(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getEdge(req.user.organization_id, id);
  }

  // ============================================================
  // PRODUCT FLOWS
  // ============================================================

  @Post('flows')
  @Roles(...WRITE_ROLES)
  createFlow(@Req() req: any, @Body() body: any) {
    return this.svc.createProductFlow(req.user.organization_id, req.user.id, body);
  }

  @Get('flows')
  @Roles(...READ_ROLES)
  listFlows(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('product_id') product_id?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listFlows(req.user.organization_id, {
      status,
      product_id,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('flows/:id')
  @Roles(...READ_ROLES)
  getFlow(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getFlow(req.user.organization_id, id);
  }

  @Post('flows/auto-generate')
  @Roles(...ADMIN_ROLES)
  autoGenerateFlows(@Req() req: any) {
    return this.svc.autoGenerateProductFlows(req.user.organization_id, req.user.id);
  }

  @Post('flows/:id/simulate')
  @Roles(...WRITE_ROLES)
  runFlowSimulation(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.runFlowSimulation(req.user.organization_id, id);
  }

  // ============================================================
  // SIMULATION SCENARIOS
  // ============================================================

  @Post('scenarios')
  @Roles(...WRITE_ROLES)
  createScenario(@Req() req: any, @Body() body: any) {
    return this.svc.createSimulationScenario(req.user.organization_id, req.user.id, body);
  }

  @Get('scenarios')
  @Roles(...READ_ROLES)
  listScenarios(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('scenario_type') scenario_type?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listScenarios(req.user.organization_id, {
      status,
      scenario_type,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('scenarios/:id')
  @Roles(...READ_ROLES)
  getScenario(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getScenario(req.user.organization_id, id);
  }

  @Post('scenarios/:id/run')
  @Roles(...WRITE_ROLES)
  runScenario(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.runSimulationScenario(req.user.organization_id, id);
  }

  // ============================================================
  // REAL-TIME STATE
  // ============================================================

  @Post('state/ingest')
  @Roles(...WRITE_ROLES)
  ingestState(@Req() req: any, @Body() body: any) {
    return this.svc.ingestRealTimeState(req.user.organization_id, body);
  }

  @Get('state')
  @Roles(...READ_ROLES)
  getRealTimeState(
    @Req() req: any,
    @Query('node_id') node_id?: string,
    @Query('product_id') product_id?: string,
    @Query('state_type') state_type?: string,
    @Query('hours') hours?: string,
  ) {
    return this.svc.getRealTimeState(req.user.organization_id, {
      node_id,
      product_id,
      state_type,
      hours: hours ? Number(hours) : 24,
    });
  }

  @Post('state/sync')
  @Roles(...ADMIN_ROLES)
  syncRealTimeState(@Req() req: any) {
    return this.svc.syncOrganizationRealTimeState(req.user.organization_id);
  }

  // ============================================================
  // OPTIMIZATION
  // ============================================================

  @Post('optimization')
  @Roles(...WRITE_ROLES)
  createOptimizationRun(@Req() req: any, @Body() body: any) {
    return this.svc.createOptimizationRun(req.user.organization_id, req.user.id, body);
  }

  @Get('optimization')
  @Roles(...READ_ROLES)
  listOptimizationRuns(
    @Req() req: any,
    @Query('optimization_type') optimization_type?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listOptimizationRuns(req.user.organization_id, {
      optimization_type,
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('optimization/:id')
  @Roles(...READ_ROLES)
  getOptimizationRun(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getOptimizationRun(req.user.organization_id, id);
  }

  @Post('optimization/:id/run')
  @Roles(...WRITE_ROLES)
  runOptimization(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.runOptimization(req.user.organization_id, id);
  }

  // ============================================================
  // ALERTS
  // ============================================================

  @Get('alerts')
  @Roles(...READ_ROLES)
  listAlerts(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('alert_type') alert_type?: string,
    @Query('node_id') node_id?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listAlerts(req.user.organization_id, {
      status,
      severity,
      alert_type,
      node_id,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('alerts/:id')
  @Roles(...READ_ROLES)
  getAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getAlert(req.user.organization_id, id);
  }

  @Patch('alerts/:id/acknowledge')
  @Roles(...WRITE_ROLES)
  acknowledgeAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.acknowledgeAlert(req.user.organization_id, id, req.user.id);
  }

  @Patch('alerts/:id/resolve')
  @Roles(...WRITE_ROLES)
  resolveAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: { resolution: string }) {
    return this.svc.resolveAlert(req.user.organization_id, id, req.user.id, body.resolution);
  }

  // ============================================================
  // DASHBOARDS
  // ============================================================

  @Post('dashboards')
  @Roles(...WRITE_ROLES)
  createDashboard(@Req() req: any, @Body() body: any) {
    return this.svc.createDashboard(req.user.organization_id, req.user.id, body);
  }

  @Get('dashboards')
  @Roles(...READ_ROLES)
  listDashboards(@Req() req: any) {
    return this.svc.getDefaultDashboards(req.user.organization_id);
  }

  @Post('dashboards/initialize')
  @Roles(...ADMIN_ROLES)
  initializeDashboards(@Req() req: any) {
    return this.svc.initializeDefaultDashboards(req.user.organization_id, req.user.id);
  }

  // ============================================================
  // ANALYTICS
  // ============================================================

  @Get('analytics/network')
  @Roles(...READ_ROLES)
  getNetworkAnalytics(@Req() req: any) {
    return this.svc.getNetworkAnalytics(req.user.organization_id);
  }

  @Get('analytics/executive-summary')
  @Roles(...READ_ROLES)
  async getExecutiveSummary(@Req() req: any) {
    const [networkAnalytics, alerts, scenarios, optimizations] = await Promise.all([
      this.svc.getNetworkAnalytics(req.user.organization_id),
      this.svc.listAlerts(req.user.organization_id, { status: 'open', limit: 10 }),
      this.svc.listScenarios(req.user.organization_id, { limit: 5 }),
      this.svc.listOptimizationRuns(req.user.organization_id, { limit: 5 }),
    ]);

    return {
      network: networkAnalytics,
      active_alerts: alerts.items,
      recent_scenarios: scenarios.items,
      recent_optimizations: optimizations.items,
      generated_at: new Date().toISOString(),
    };
  }
}