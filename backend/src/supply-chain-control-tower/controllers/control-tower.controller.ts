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

import { ControlTowerService } from '../services/control-tower.service';
import { ControlTowerDashboard, ControlTowerScope } from '../entities/control-tower-dashboard.entity';
import { ControlTowerAlert, AlertSeverity, AlertStatus } from '../entities/control-tower-dashboard.entity';
import { ControlTowerScenario } from '../entities/control-tower-dashboard.entity';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Supply Chain Control Tower')
@ApiBearerAuth()
@Controller('control-tower')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ControlTowerController {
  constructor(private readonly service: ControlTowerService) {}

  // Dashboard Management
  @Post('dashboards')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin')
  @ApiOperation({ summary: 'Create a new control tower dashboard' })
  @ApiResponse({ status: 201, type: ControlTowerDashboard })
  async createDashboard(
    @Body() dashboardData: Partial<ControlTowerDashboard>,
    @CurrentUser() user: User,
  ): Promise<ControlTowerDashboard> {
    return this.service.createDashboard({
      ...dashboardData,
      organizationId: user.organizationId,
    }, user.id);
  }

  @Get('dashboards')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst', 'procurement_manager')
  @ApiOperation({ summary: 'List control tower dashboards' })
  @ApiResponse({ status: 200, type: [ControlTowerDashboard] })
  async listDashboards(@CurrentUser() user: User): Promise<ControlTowerDashboard[]> {
    return this.service.listDashboards(user.organizationId);
  }

  @Get('dashboards/default')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst', 'procurement_manager', 'logistics_manager')
  @ApiOperation({ summary: 'Get default control tower dashboard' })
  @ApiResponse({ status: 200, type: ControlTowerDashboard })
  async getDefaultDashboard(@CurrentUser() user: User): Promise<ControlTowerDashboard> {
    return this.service.getDefaultDashboard(user.organizationId);
  }

  @Get('dashboards/:id')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst', 'procurement_manager')
  @ApiOperation({ summary: 'Get control tower dashboard by ID' })
  @ApiResponse({ status: 200, type: ControlTowerDashboard })
  async getDashboard(@Param('id') id: string): Promise<ControlTowerDashboard> {
    return this.service.getDashboard(id);
  }

  @Put('dashboards/:id')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin')
  @ApiOperation({ summary: 'Update control tower dashboard' })
  @ApiResponse({ status: 200, type: ControlTowerDashboard })
  async updateDashboard(
    @Param('id') id: string,
    @Body() dashboardData: Partial<ControlTowerDashboard>,
  ): Promise<ControlTowerDashboard> {
    return this.service.updateDashboard(id, dashboardData);
  }

  @Delete('dashboards/:id')
  @Roles('admin', 'control_tower_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete control tower dashboard' })
  async deleteDashboard(@Param('id') id: string): Promise<void> {
    await this.service.updateDashboard(id, { isDefault: false });
    // Soft delete - in production, add proper delete logic
  }

  // Real-time Dashboard Data
  @Get('dashboards/:id/data')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst', 'procurement_manager', 'logistics_manager', 'operations_manager')
  @ApiOperation({ summary: 'Get real-time dashboard data with KPIs, alerts, and widgets' })
  @ApiResponse({ status: 200 })
  async getDashboardData(@Param('id') id: string): Promise<any> {
    return this.service.getDashboardData(id);
  }

  @Get('dashboards/:id/health-score')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Get supply chain health score' })
  @ApiResponse({ status: 200 })
  async getHealthScore(@Param('id') id: string): Promise<any> {
    const dashboard = await this.service.getDashboard(id);
    return this.service.calculateHealthScore(dashboard);
  }

  @Get('dashboards/:id/kpis')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Get all KPIs for dashboard' })
  @ApiResponse({ status: 200 })
  async getDashboardKPIs(@Param('id') id: string): Promise<any> {
    const dashboard = await this.service.getDashboard(id);
    return this.service.calculateAllKPIs(dashboard);
  }

  // Alert Management
  @Post('alerts')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Create a new alert' })
  @ApiResponse({ status: 201, type: ControlTowerAlert })
  async createAlert(
    @Body() alertData: Partial<ControlTowerAlert>,
    @CurrentUser() user: User,
  ): Promise<ControlTowerAlert> {
    return this.service.createAlert({
      ...alertData,
      organizationId: user.organizationId,
    });
  }

  @Get('alerts')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst', 'procurement_manager', 'logistics_manager', 'operations_manager')
  @ApiOperation({ summary: 'List alerts with filters' })
  @ApiResponse({ status: 200, type: [ControlTowerAlert] })
  async listAlerts(
    @CurrentUser() user: User,
    @Query('status') status?: AlertStatus,
    @Query('severity') severity?: AlertSeverity,
    @Query('category') category?: string,
    @Query('dashboardId') dashboardId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ): Promise<ControlTowerAlert[]> {
    return this.service.getAlerts({
      organizationId: user.organizationId,
      status,
      severity,
      category,
      dashboardId,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
      offset,
      limit,
    });
  }

  @Get('alerts/:id')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst', 'procurement_manager', 'logistics_manager', 'operations_manager')
  @ApiOperation({ summary: 'Get alert by ID' })
  @ApiResponse({ status: 200, type: ControlTowerAlert })
  async getAlert(@Param('id') id: string): Promise<ControlTowerAlert> {
    return this.service.alertRepository.findOne({ 
      where: { id },
      relations: ['organization', 'dashboard', 'assignedTo', 'acknowledgedBy', 'resolvedBy'],
    });
  }

  @Post('alerts/:id/acknowledge')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst', 'procurement_manager', 'logistics_manager', 'operations_manager')
  @ApiOperation({ summary: 'Acknowledge an alert' })
  @ApiResponse({ status: 200, type: ControlTowerAlert })
  async acknowledgeAlert(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ): Promise<ControlTowerAlert> {
    return this.service.acknowledgeAlert(id, user.id);
  }

  @Post('alerts/:id/resolve')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst', 'procurement_manager', 'logistics_manager', 'operations_manager')
  @ApiOperation({ summary: 'Resolve an alert' })
  @ApiResponse({ status: 200, type: ControlTowerAlert })
  async resolveAlert(
    @Param('id') id: string,
    @Body() body: { notes: string },
    @CurrentUser() user: User,
  ): Promise<ControlTowerAlert> {
    return this.service.resolveAlert(id, user.id, body.notes);
  }

  @Post('alerts/:id/assign')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin')
  @ApiOperation({ summary: 'Assign alert to user' })
  @ApiResponse({ status: 200, type: ControlTowerAlert })
  async assignAlert(
    @Param('id') id: string,
    @Body() body: { userId: string },
  ): Promise<ControlTowerAlert> {
    return this.service.assignAlert(id, body.userId);
  }

  // KPI History & Trends
  @Get('kpis/:kpiId/history')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Get KPI historical data' })
  @ApiResponse({ status: 200 })
  async getKPIHistory(
    @CurrentUser() user: User,
    @Param('kpiId') kpiId: string,
    @Query('hours') hours?: number,
  ): Promise<any> {
    return this.service.getKPIHistory(kpiId, user.organizationId, hours || 168);
  }

  // Scenario Planning
  @Post('scenarios')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Create a new scenario' })
  @ApiResponse({ status: 201, type: ControlTowerScenario })
  async createScenario(
    @Body() scenarioData: Partial<ControlTowerScenario>,
    @CurrentUser() user: User,
  ): Promise<ControlTowerScenario> {
    return this.service.createScenario({
      ...scenarioData,
      organizationId: user.organizationId,
    }, user.id);
  }

  @Get('scenarios')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst')
  @ApiOperation({ summary: 'List scenarios' })
  @ApiResponse({ status: 200, type: [ControlTowerScenario] })
  async listScenarios(@CurrentUser() user: User): Promise<ControlTowerScenario[]> {
    return this.service.listScenarios(user.organizationId);
  }

  @Get('scenarios/:id')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Get scenario by ID' })
  @ApiResponse({ status: 200, type: ControlTowerScenario })
  async getScenario(@Param('id') id: string): Promise<ControlTowerScenario> {
    return this.service.scenarioRepository.findOne({ 
      where: { id },
      relations: ['organization', 'createdBy'],
    });
  }

  @Post('scenarios/:id/run')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Run scenario simulation' })
  @ApiResponse({ status: 200, type: ControlTowerScenario })
  async runScenario(@Param('id') id: string): Promise<ControlTowerScenario> {
    return this.service.runScenario(id);
  }

  // Quick Actions
  @Post('refresh/:dashboardId')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin', 'supply_chain_analyst')
  @ApiOperation({ summary: 'Force refresh dashboard data' })
  @ApiResponse({ status: 200 })
  async refreshDashboard(@Param('dashboardId') dashboardId: string): Promise<any> {
    const dashboard = await this.service.getDashboard(dashboardId);
    dashboard.lastRefreshedAt = new Date();
    await this.service.dashboardRepository.save(dashboard);
    return this.service.getDashboardData(dashboardId);
  }

  @Get('summary/:organizationId?')
  @Roles('admin', 'supply_chain_director', 'control_tower_admin')
  @ApiOperation({ summary: 'Get executive summary for organization' })
  @ApiResponse({ status: 200 })
  async getExecutiveSummary(
    @CurrentUser() user: User,
    @Param('organizationId') organizationId?: string,
  ): Promise<any> {
    const orgId = organizationId || user.organizationId;
    const dashboard = await this.service.getDefaultDashboard(orgId);
    
    if (!dashboard) {
      return { message: 'No default dashboard configured' };
    }

    const [data, healthScore, alerts] = await Promise.all([
      this.service.getDashboardData(dashboard.id),
      this.service.calculateHealthScore(dashboard),
      this.service.getActiveAlerts(dashboard),
    ]);

    return {
      organizationId: orgId,
      dashboard: dashboard.name,
      healthScore,
      criticalAlerts: alerts.filter(a => a.severity === AlertSeverity.CRITICAL || a.severity === AlertSeverity.EMERGENCY).length,
      warningAlerts: alerts.filter(a => a.severity === AlertSeverity.WARNING).length,
      infoAlerts: alerts.filter(a => a.severity === AlertSeverity.INFO).length,
      topKPIs: data.kpis.slice(0, 5).map(k => ({
        name: k.name,
        value: k.value,
        target: k.target,
        status: k.status,
      })),
      lastUpdated: new Date(),
    };
  }
}