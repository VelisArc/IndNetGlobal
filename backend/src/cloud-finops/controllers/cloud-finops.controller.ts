import {
  Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CloudFinopsService } from '../services/cloud-finops.service';
import {
  CreateBudgetDto,
  CreateCommitmentDto,
  CreateCostRecordDto,
  CreateRecommendationDto,
  ForecastQueryDto,
  IngestCostsDto,
  ListCostRecordsDto,
  UpdateBudgetDto,
  UpdateCommitmentDto,
  UpdateRecommendationDto,
} from '../dto';
import { OptimizationStatus, OptimizationType } from '../entities/cloud-optimization-recommendation.entity';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Cloud FinOps')
@ApiBearerAuth()
@Controller('api/v1/private/cloud-finops')
@UseGuards(AuthGuard, PermissionsGuard)
export class CloudFinopsController {
  constructor(private readonly service: CloudFinopsService) {}

  @Post('costs')
  @RequirePermissions('cloud_finops:write')
  @ApiOperation({ summary: 'Record a single cloud cost record' })
  createCost(@CurrentUser() user: User, @Body() dto: CreateCostRecordDto) {
    return this.service.createCostRecord(user.organization_id, dto);
  }

  @Post('costs/ingest')
  @RequirePermissions('cloud_finops:write')
  ingestCosts(@CurrentUser() user: User, @Body() dto: IngestCostsDto) {
    return this.service.ingestCosts(user.organization_id, dto);
  }

  @Get('costs')
  @RequirePermissions('cloud_finops:read')
  listCosts(@CurrentUser() user: User, @Query() query: ListCostRecordsDto) {
    return this.service.listCostRecords(user.organization_id, query);
  }

  @Delete('costs/:id')
  @RequirePermissions('cloud_finops:delete')
  archiveCost(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archiveCostRecord(user.organization_id, id);
  }

  @Post('costs/detect-anomalies')
  @RequirePermissions('cloud_finops:write')
  detectAnomalies(@CurrentUser() user: User) {
    return this.service.detectAnomalies(user.organization_id);
  }

  @Get('anomalies')
  @RequirePermissions('cloud_finops:read')
  listAnomalies(@CurrentUser() user: User) {
    return this.service.listAnomalies(user.organization_id);
  }

  @Post('budgets')
  @RequirePermissions('cloud_finops:write')
  createBudget(@CurrentUser() user: User, @Body() dto: CreateBudgetDto) {
    return this.service.createBudget(user.organization_id, dto);
  }

  @Get('budgets')
  @RequirePermissions('cloud_finops:read')
  listBudgets(@CurrentUser() user: User) {
    return this.service.listBudgets(user.organization_id);
  }

  @Patch('budgets/:id')
  @RequirePermissions('cloud_finops:write')
  updateBudget(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBudgetDto) {
    return this.service.updateBudget(user.organization_id, id, dto);
  }

  @Get('budget-alerts')
  @RequirePermissions('cloud_finops:read')
  budgetAlerts(@CurrentUser() user: User) {
    return this.service.budgetAlerts(user.organization_id);
  }

  @Post('recommendations')
  @RequirePermissions('cloud_finops:write')
  createRecommendation(@CurrentUser() user: User, @Body() dto: CreateRecommendationDto) {
    return this.service.createRecommendation(user.organization_id, dto);
  }

  @Get('recommendations')
  @RequirePermissions('cloud_finops:read')
  listRecommendations(@CurrentUser() user: User, @Query('status') status?: OptimizationStatus, @Query('type') type?: OptimizationType) {
    return this.service.listRecommendations(user.organization_id, status, type);
  }

  @Patch('recommendations/:id')
  @RequirePermissions('cloud_finops:write')
  updateRecommendation(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRecommendationDto) {
    return this.service.updateRecommendation(user.organization_id, id, dto);
  }

  @Post('recommendations/:id/implement')
  @RequirePermissions('cloud_finops:approve')
  implement(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.implementRecommendation(user.organization_id, id);
  }

  @Post('recommendations/:id/dismiss')
  @RequirePermissions('cloud_finops:approve')
  dismiss(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.dismissRecommendation(user.organization_id, id);
  }

  @Post('commitments')
  @RequirePermissions('cloud_finops:write')
  createCommitment(@CurrentUser() user: User, @Body() dto: CreateCommitmentDto) {
    return this.service.createCommitment(user.organization_id, dto);
  }

  @Get('commitments')
  @RequirePermissions('cloud_finops:read')
  listCommitments(@CurrentUser() user: User) {
    return this.service.listCommitments(user.organization_id);
  }

  @Patch('commitments/:id')
  @RequirePermissions('cloud_finops:write')
  updateCommitment(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCommitmentDto) {
    return this.service.updateCommitment(user.organization_id, id, dto);
  }

  @Get('allocation')
  @RequirePermissions('cloud_finops:read')
  allocation(@CurrentUser() user: User, @Query('dimension') dimension?: 'team' | 'costCenter' | 'service' | 'environment') {
    return this.service.allocation(user.organization_id, dimension ?? 'team');
  }

  @Get('forecast')
  @RequirePermissions('cloud_finops:read')
  forecast(@CurrentUser() user: User, @Query() query: ForecastQueryDto) {
    return this.service.forecast(user.organization_id, query);
  }

  @Get('summary')
  @RequirePermissions('cloud_finops:read')
  summary(@CurrentUser() user: User) {
    return this.service.summary(user.organization_id);
  }
}
