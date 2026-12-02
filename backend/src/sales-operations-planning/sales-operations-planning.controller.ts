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
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { requireFields } from '../utils/validation.util';
import { SalesOperationsPlanningService } from './sales-operations-planning.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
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

@Controller('api/v1/private/sop')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SalesOperationsPlanningController {
  constructor(private readonly service: SalesOperationsPlanningService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  @Get('cycles')
  @Roles(...READ_ROLES)
  listCycles(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listCycles(req.user.organization_id, { status, q });
  }

  @Post('cycles')
  @Roles(...WRITE_ROLES)
  createCycle(@Req() req: any, @Body() body: any) {
    requireFields(body, ['period'], 'S&OP cycle');
    return this.service.createCycle(req.user, body);
  }

  @Get('cycles/:id')
  @Roles(...READ_ROLES)
  detail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getCycleDetail(req.user.organization_id, id);
  }

  @Patch('cycles/:id')
  @Roles(...WRITE_ROLES)
  updateCycle(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    requireFields(body, [], 'S&OP cycle update');
    return this.service.updateCycle(req.user, id, body);
  }

  @Post('cycles/:id/transition')
  @Roles(...WRITE_ROLES)
  transitionCycle(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    requireFields(body, ['status'], 'S&OP cycle transition');
    return this.service.transitionCycle(req.user, id, body.status, body.notes);
  }

  @Post('cycles/:id/demand')
  @Roles(...WRITE_ROLES)
  addDemand(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    requireFields(body, ['rows'], 'demand plans');
    return this.service.addDemandPlans(req.user, id, body.rows);
  }

  @Get('cycles/:id/demand')
  @Roles(...READ_ROLES)
  listDemand(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listDemand(req.user.organization_id, id);
  }

  @Post('cycles/:id/supply')
  @Roles(...WRITE_ROLES)
  addSupply(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    requireFields(body, ['rows'], 'supply plans');
    return this.service.addSupplyPlans(req.user, id, body.rows);
  }

  @Get('cycles/:id/supply')
  @Roles(...READ_ROLES)
  listSupply(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listSupply(req.user.organization_id, id);
  }

  @Post('cycles/:id/reconcile')
  @Roles(...WRITE_ROLES)
  reconcile(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.runReconciliation(req.user, id);
  }

  @Get('cycles/:id/gaps')
  @Roles(...READ_ROLES)
  listGaps(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listGaps(req.user.organization_id, id);
  }

  @Get('cycles/:id/gaps/export')
  @Roles(...READ_ROLES)
  exportGaps(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.exportGapsCsv(req.user.organization_id, id);
  }

  @Get('cycles/:id/scenarios')
  @Roles(...READ_ROLES)
  listScenarios(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listScenarios(req.user.organization_id, id);
  }

  @Post('cycles/:id/consensus')
  @Roles(...WRITE_ROLES)
  recordConsensus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    requireFields(body, ['decision', 'rationale'], 'consensus decision');
    return this.service.recordConsensus(req.user, id, body);
  }

  @Get('cycles/:id/consensus')
  @Roles(...READ_ROLES)
  listDecisions(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listDecisions(req.user.organization_id, id);
  }

  @Post('cycles/:id/publish')
  @Roles(...WRITE_ROLES)
  publish(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.publishCycle(req.user, id);
  }

  @Get('cycles/:id/kpi-history')
  @Roles(...READ_ROLES)
  cycleKpiHistory(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listKpiSnapshots(req.user.organization_id, id);
  }

  @Get('kpi-history')
  @Roles(...READ_ROLES)
  kpiHistory(@Req() req: any) {
    return this.service.listKpiSnapshots(req.user.organization_id);
  }

  @Post('scenarios')
  @Roles(...WRITE_ROLES)
  createScenario(@Req() req: any, @Body() body: any) {
    requireFields(body, ['cycle_id', 'name'], 'S&OP scenario');
    return this.service.createScenario(req.user, body);
  }

  @Post('scenarios/:id/run')
  @Roles(...WRITE_ROLES)
  runScenario(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.runScenario(req.user, id);
  }
}
