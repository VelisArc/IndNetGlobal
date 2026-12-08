import {
  Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FpnaService } from '../services/fpna.service';
import {
  CreateBudgetLineDto,
  CreateFpnaPlanDto,
  CreateScenarioDto,
  ListFpnaPlansDto,
  RollingForecastDto,
  SubmitActualsDto,
  UpdateBudgetLineDto,
  UpdateFpnaPlanDto,
  UpdateScenarioDto,
  UpdateVarianceAlertDto,
} from '../dto';
import { FpnaPlanStatus } from '../entities/fpna-plan.entity';
import { FpnaCategory } from '../entities/fpna-budget-line.entity';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('FP&A Planning & Analysis')
@ApiBearerAuth()
@Controller('api/v1/private/fpna')
@UseGuards(AuthGuard, PermissionsGuard)
export class FpnaController {
  constructor(private readonly service: FpnaService) {}

  @Post('plans')
  @RequirePermissions('fpna:write')
  @ApiOperation({ summary: 'Create an FP&A plan' })
  createPlan(@CurrentUser() user: User, @Body() dto: CreateFpnaPlanDto) {
    return this.service.createPlan(user.organization_id, dto, user.id);
  }

  @Get('plans')
  @RequirePermissions('fpna:read')
  listPlans(@CurrentUser() user: User, @Query() query: ListFpnaPlansDto) {
    return this.service.listPlans(user.organization_id, query);
  }

  @Get('plans/:id')
  @RequirePermissions('fpna:read')
  getPlan(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPlan(user.organization_id, id);
  }

  @Patch('plans/:id')
  @RequirePermissions('fpna:write')
  updatePlan(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFpnaPlanDto) {
    return this.service.updatePlan(user.organization_id, id, dto);
  }

  @Delete('plans/:id')
  @RequirePermissions('fpna:delete')
  archivePlan(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archivePlan(user.organization_id, id);
  }

  @Post('plans/:id/status')
  @RequirePermissions('fpna:approve')
  transitionPlan(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body('status') status: FpnaPlanStatus) {
    return this.service.transitionPlan(user.organization_id, id, status, user.id);
  }

  @Post('plans/:id/budget-lines')
  @RequirePermissions('fpna:write')
  createBudgetLines(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateBudgetLineDto[]) {
    return this.service.createBudgetLines(user.organization_id, id, dto);
  }

  @Get('plans/:id/budget-lines')
  @RequirePermissions('fpna:read')
  listBudgetLines(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Query('costCenter') costCenter?: string, @Query('category') category?: FpnaCategory) {
    return this.service.listBudgetLines(user.organization_id, id, costCenter, category);
  }

  @Patch('plans/:id/budget-lines/:lineId')
  @RequirePermissions('fpna:write')
  updateBudgetLine(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Param('lineId', ParseUUIDPipe) lineId: string, @Body() dto: UpdateBudgetLineDto) {
    return this.service.updateBudgetLine(user.organization_id, id, lineId, dto);
  }

  @Post('plans/:id/actuals')
  @RequirePermissions('fpna:write')
  submitActuals(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitActualsDto) {
    return this.service.submitActuals(user.organization_id, id, dto);
  }

  @Post('plans/:id/recalculate')
  @RequirePermissions('fpna:write')
  recalc(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.recalcVariance(user.organization_id, id);
  }

  @Post('plans/:id/rolling-forecast')
  @RequirePermissions('fpna:read')
  rollingForecast(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RollingForecastDto) {
    return this.service.rollingForecast(user.organization_id, id, dto);
  }

  @Post('plans/:id/scenarios')
  @RequirePermissions('fpna:write')
  createScenario(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateScenarioDto) {
    return this.service.createScenario(user.organization_id, id, dto);
  }

  @Get('plans/:id/scenarios')
  @RequirePermissions('fpna:read')
  listScenarios(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listScenarios(user.organization_id, id);
  }

  @Patch('plans/:id/scenarios/:scenarioId')
  @RequirePermissions('fpna:write')
  updateScenario(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Param('scenarioId', ParseUUIDPipe) scenarioId: string, @Body() dto: UpdateScenarioDto) {
    return this.service.updateScenario(user.organization_id, id, scenarioId, dto);
  }

  @Get('plans/:id/scenario-comparison')
  @RequirePermissions('fpna:read')
  compareScenarios(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.compareScenarios(user.organization_id, id);
  }

  @Get('plans/:id/cost-centers')
  @RequirePermissions('fpna:read')
  costCenters(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.costCenters(user.organization_id, id);
  }

  @Get('alerts')
  @RequirePermissions('fpna:read')
  listAlerts(@CurrentUser() user: User, @Query('planId') planId?: string) {
    return this.service.listAlerts(user.organization_id, planId);
  }

  @Patch('alerts/:alertId')
  @RequirePermissions('fpna:write')
  updateAlert(@CurrentUser() user: User, @Param('alertId', ParseUUIDPipe) alertId: string, @Body() dto: UpdateVarianceAlertDto) {
    return this.service.updateAlert(user.organization_id, alertId, dto, user.id);
  }

  @Get('plan-comparison')
  @RequirePermissions('fpna:read')
  planComparison(@CurrentUser() user: User, @Query('planIds') planIds?: string) {
    return this.service.planComparison(user.organization_id, planIds ? planIds.split(',') : []);
  }

  @Get('summary')
  @RequirePermissions('fpna:read')
  summary(@CurrentUser() user: User) {
    return this.service.summary(user.organization_id);
  }
}
