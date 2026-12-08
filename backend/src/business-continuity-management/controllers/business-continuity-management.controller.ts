import {
  Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessContinuityManagementService } from '../services/business-continuity-management.service';
import {
  CompleteExerciseDto,
  CreateBcmPlanDto,
  CreateBiaDto,
  CreateExerciseDto,
  CreateIncidentDto,
  ListBcmPlansDto,
  ResolveIncidentDto,
  TransitionPlanDto,
  UpdateBcmPlanDto,
  UpdateBiaDto,
  UpdateIncidentDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Business Continuity Management')
@ApiBearerAuth()
@Controller('api/v1/private/business-continuity-management')
@UseGuards(AuthGuard, PermissionsGuard)
export class BusinessContinuityManagementController {
  constructor(private readonly service: BusinessContinuityManagementService) {}

  @Post('plans')
  @RequirePermissions('business_continuity:write')
  @ApiOperation({ summary: 'Create a continuity plan' })
  createPlan(@CurrentUser() user: User, @Body() dto: CreateBcmPlanDto) {
    return this.service.createPlan(user.organization_id, dto, user.id);
  }

  @Get('plans')
  @RequirePermissions('business_continuity:read')
  listPlans(@CurrentUser() user: User, @Query() query: ListBcmPlansDto) {
    return this.service.listPlans(user.organization_id, query);
  }

  @Get('plans/:id')
  @RequirePermissions('business_continuity:read')
  getPlan(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPlan(user.organization_id, id);
  }

  @Patch('plans/:id')
  @RequirePermissions('business_continuity:write')
  updatePlan(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBcmPlanDto) {
    return this.service.updatePlan(user.organization_id, id, dto);
  }

  @Delete('plans/:id')
  @RequirePermissions('business_continuity:delete')
  archivePlan(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archivePlan(user.organization_id, id);
  }

  @Post('plans/:id/transition')
  @RequirePermissions('business_continuity:write')
  transitionPlan(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TransitionPlanDto) {
    return this.service.transitionPlan(user.organization_id, id, dto, user.id);
  }

  @Post('plans/:id/impact-analyses')
  @RequirePermissions('business_continuity:write')
  createBia(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateBiaDto) {
    return this.service.createBia(user.organization_id, id, dto);
  }

  @Get('plans/:id/impact-analyses')
  @RequirePermissions('business_continuity:read')
  listBias(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listBias(user.organization_id, id);
  }

  @Patch('plans/:id/impact-analyses/:biaId')
  @RequirePermissions('business_continuity:write')
  updateBia(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Param('biaId', ParseUUIDPipe) biaId: string, @Body() dto: UpdateBiaDto) {
    return this.service.updateBia(user.organization_id, id, biaId, dto);
  }

  @Get('critical-processes')
  @RequirePermissions('business_continuity:read')
  criticalProcesses(@CurrentUser() user: User) {
    return this.service.criticalProcesses(user.organization_id);
  }

  @Post('plans/:id/exercises')
  @RequirePermissions('business_continuity:write')
  createExercise(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateExerciseDto) {
    return this.service.createExercise(user.organization_id, id, dto);
  }

  @Get('exercises')
  @RequirePermissions('business_continuity:read')
  listExercises(@CurrentUser() user: User, @Query('planId') planId?: string) {
    return this.service.listExercises(user.organization_id, planId);
  }

  @Post('plans/:id/exercises/:exerciseId/complete')
  @RequirePermissions('business_continuity:write')
  completeExercise(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Param('exerciseId', ParseUUIDPipe) exerciseId: string, @Body() dto: CompleteExerciseDto) {
    return this.service.completeExercise(user.organization_id, id, exerciseId, dto);
  }

  @Get('overdue')
  @RequirePermissions('business_continuity:read')
  overdue(@CurrentUser() user: User) {
    return this.service.overdue(user.organization_id);
  }

  @Post('plans/:id/incidents')
  @RequirePermissions('business_continuity:write')
  declareIncident(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateIncidentDto) {
    return this.service.declareIncident(user.organization_id, id, dto);
  }

  @Get('incidents')
  @RequirePermissions('business_continuity:read')
  listIncidents(@CurrentUser() user: User, @Query('planId') planId?: string) {
    return this.service.listIncidents(user.organization_id, planId);
  }

  @Patch('incidents/:incidentId')
  @RequirePermissions('business_continuity:write')
  updateIncident(@CurrentUser() user: User, @Param('incidentId', ParseUUIDPipe) incidentId: string, @Body() dto: UpdateIncidentDto) {
    return this.service.updateIncident(user.organization_id, incidentId, dto);
  }

  @Post('incidents/:incidentId/resolve')
  @RequirePermissions('business_continuity:write')
  resolveIncident(@CurrentUser() user: User, @Param('incidentId', ParseUUIDPipe) incidentId: string, @Body() dto: ResolveIncidentDto) {
    return this.service.resolveIncident(user.organization_id, incidentId, dto);
  }

  @Get('summary')
  @RequirePermissions('business_continuity:read')
  summary(@CurrentUser() user: User) {
    return this.service.summary(user.organization_id);
  }
}
