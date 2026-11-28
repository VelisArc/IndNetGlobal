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
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { CurrentOrganization } from '../../auth/decorators/current-organization.decorator';

import { DemandPlanningService } from '../services/demand-planning.service';
import {
  DemandForecastModelEntity,
  ForecastModelType,
  ForecastStatus,
  ForecastGranularity,
} from '../entities/demand-planning.entity';
import {
  DemandForecastEntity,
} from '../entities/demand-planning.entity';
import {
  DemandPlanEntity,
  PlanStatus,
  ScenarioType,
} from '../entities/demand-planning.entity';
import {
  DemandPlanningScenarioEntity,
} from '../entities/demand-planning.entity';
import {
  DemandSensingSignalEntity,
} from '../entities/demand-planning.entity';
import {
  DemandExternalFactorEntity,
} from '../entities/demand-planning.entity';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Demand Planning')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/demand-planning')
export class DemandPlanningController {
  constructor(private readonly demandPlanningService: DemandPlanningService) {}

  // ==================== MODEL ENDPOINTS ====================

  @Post('models')
  @ApiOperation({ summary: 'Create a forecast model' })
  @ApiResponse({ status: 201, description: 'Model created successfully' })
  async createModel(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      key: string;
      name: string;
      description?: string;
      modelType: ForecastModelType;
      configuration: any;
      trainingData: any;
    },
  ): Promise<DemandForecastModelEntity> {
    return this.demandPlanningService.createModel(organizationId, user.id, body);
  }

  @Get('models')
  @ApiOperation({ summary: 'List forecast models' })
  @ApiResponse({ status: 200, description: 'List of models' })
  async getModels(
    @CurrentOrganization() organizationId: string,
    @Query('modelType') modelType?: ForecastModelType,
    @Query('status') status?: ForecastStatus,
    @Query('search') search?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ data: DemandForecastModelEntity[]; total: number }> {
    return this.demandPlanningService.getModels(organizationId, { modelType, status, search, page, limit });
  }

  @Get('models/:id')
  @ApiOperation({ summary: 'Get model by ID' })
  @ApiResponse({ status: 200, description: 'Model details' })
  async getModel(
    @CurrentOrganization() organizationId: string,
    @Param('id') modelId: string,
  ): Promise<DemandForecastModelEntity> {
    return this.demandPlanningService.getModel(organizationId, modelId);
  }

  @Post('models/:id/train')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Train a model' })
  @ApiResponse({ status: 200, description: 'Training started' })
  async trainModel(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') modelId: string,
  ): Promise<DemandForecastModelEntity> {
    return this.demandPlanningService.trainModel(organizationId, user.id, modelId);
  }

  @Post('models/:id/deploy')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deploy a trained model' })
  @ApiResponse({ status: 200, description: 'Model deployed' })
  async deployModel(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') modelId: string,
  ): Promise<DemandForecastModelEntity> {
    return this.demandPlanningService.deployModel(organizationId, user.id, modelId);
  }

  // ==================== FORECAST ENDPOINTS ====================

  @Post('forecasts')
  @ApiOperation({ summary: 'Generate a forecast' })
  @ApiResponse({ status: 201, description: 'Forecast generated' })
  async generateForecast(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      modelId: string;
      entityType: string;
      entityIds: string[];
      startDate: Date;
      endDate: Date;
      granularity: ForecastGranularity;
      scenarios?: string[];
    },
  ): Promise<DemandForecastEntity[]> {
    return this.demandPlanningService.generateForecast(organizationId, user.id, body);
  }

  @Get('forecasts')
  @ApiOperation({ summary: 'List forecasts' })
  @ApiResponse({ status: 200, description: 'List of forecasts' })
  async getForecasts(
    @CurrentOrganization() organizationId: string,
    @Query('modelId') modelId?: string,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('granularity') granularity?: ForecastGranularity,
    @Query('startDate') startDate?: Date,
    @Query('endDate') endDate?: Date,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ data: DemandForecastEntity[]; total: number }> {
    return this.demandPlanningService.getForecasts(organizationId, { modelId, entityType, entityId, granularity, startDate, endDate, page, limit });
  }

  @Post('forecasts/:id/actuals')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update forecast with actuals' })
  @ApiResponse({ status: 200, description: 'Actuals updated' })
  async updateForecastActuals(
    @CurrentOrganization() organizationId: string,
    @Param('id') forecastId: string,
    @Body() body: { actuals: Array<{ date: string; actualValue: number }> },
  ): Promise<DemandForecastEntity> {
    return this.demandPlanningService.updateForecastActuals(organizationId, forecastId, body.actuals);
  }

  // ==================== PLAN ENDPOINTS ====================

  @Post('plans')
  @ApiOperation({ summary: 'Create a demand plan' })
  @ApiResponse({ status: 201, description: 'Plan created successfully' })
  async createPlan(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      key: string;
      name: string;
      description?: string;
      planPeriodStart: Date;
      planPeriodEnd: Date;
      granularity: ForecastGranularity;
      baselineForecastId?: string;
      scenarios?: Record<string, any>;
      constraints?: any;
      collaboration?: any;
    },
  ): Promise<DemandPlanEntity> {
    return this.demandPlanningService.createPlan(organizationId, user.id, body);
  }

  @Get('plans')
  @ApiOperation({ summary: 'List demand plans' })
  @ApiResponse({ status: 200, description: 'List of plans' })
  async getPlans(
    @CurrentOrganization() organizationId: string,
    @Query('status') status?: PlanStatus,
    @Query('search') search?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ data: DemandPlanEntity[]; total: number }> {
    return this.demandPlanningService.getPlans(organizationId, { status, search, page, limit });
  }

  @Get('plans/:id')
  @ApiOperation({ summary: 'Get demand plan by ID' })
  @ApiResponse({ status: 200, description: 'Plan details' })
  async getPlan(
    @CurrentOrganization() organizationId: string,
    @Param('id') planId: string,
  ): Promise<DemandPlanEntity> {
    return this.demandPlanningService.getPlan(organizationId, planId);
  }

  @Post('plans/:id/adjust')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Adjust forecast in a plan' })
  @ApiResponse({ status: 200, description: 'Forecast adjusted' })
  async adjustForecast(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') planId: string,
    @Body() body: {
      adjustments: Array<{
        entityType: string;
        entityId: string;
        date: string;
        adjustedValue: number;
        adjustmentReason: string;
      }>;
    },
  ): Promise<DemandPlanEntity> {
    return this.demandPlanningService.adjustForecast(organizationId, user.id, planId, body.adjustments);
  }

  @Post('plans/:id/submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit plan for approval' })
  @ApiResponse({ status: 200, description: 'Plan submitted' })
  async submitPlan(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') planId: string,
  ): Promise<DemandPlanEntity> {
    return this.demandPlanningService.submitPlan(organizationId, user.id, planId);
  }

  @Post('plans/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a demand plan' })
  @ApiResponse({ status: 200, description: 'Plan approved' })
  async approvePlan(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') planId: string,
  ): Promise<DemandPlanEntity> {
    return this.demandPlanningService.approvePlan(organizationId, user.id, planId);
  }

  // ==================== SCENARIO ENDPOINTS ====================

  @Post('scenarios')
  @ApiOperation({ summary: 'Create a scenario' })
  @ApiResponse({ status: 201, description: 'Scenario created' })
  async createScenario(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      planId?: string;
      key: string;
      name: string;
      description?: string;
      type: ScenarioType;
      assumptions: Record<string, any>;
      adjustments: Array<{
        entityType: string;
        entityId: string;
        dateRange: { start: string; end: string };
        adjustmentType: 'multiplier' | 'absolute' | 'percentage';
        value: number;
        reason: string;
      }>;
    },
  ): Promise<DemandPlanningScenarioEntity> {
    return this.demandPlanningService.createScenario(organizationId, user.id, body);
  }

  // ==================== SENSING ENDPOINTS ====================

  @Post('signals')
  @ApiOperation({ summary: 'Ingest a demand sensing signal' })
  @ApiResponse({ status: 201, description: 'Signal ingested' })
  async ingestSignal(
    @CurrentOrganization() organizationId: string,
    @Body() body: {
      signalType: string;
      entityType: string;
      entityId: string;
      date: Date;
      value: number;
      metadata?: Record<string, any>;
      source?: any;
    },
  ): Promise<DemandSensingSignalEntity> {
    return this.demandPlanningService.ingestSignal(organizationId, body);
  }

  @Get('signals')
  @ApiOperation({ summary: 'List demand sensing signals' })
  @ApiResponse({ status: 200, description: 'List of signals' })
  async getSignals(
    @CurrentOrganization() organizationId: string,
    @Query('signalType') signalType?: string,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('startDate') startDate?: Date,
    @Query('endDate') endDate?: Date,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ): Promise<{ data: DemandSensingSignalEntity[]; total: number }> {
    return this.demandPlanningService.getSignals(organizationId, { signalType, entityType, entityId, startDate, endDate, page, limit });
  }

  // ==================== EXTERNAL FACTORS ENDPOINTS ====================

  @Post('external-factors')
  @ApiOperation({ summary: 'Create an external factor' })
  @ApiResponse({ status: 201, description: 'External factor created' })
  async createExternalFactor(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      factorType: string;
      name: string;
      description?: string;
      startDate: Date;
      endDate?: Date;
      impact: any;
      metadata?: Record<string, any>;
    },
  ): Promise<DemandExternalFactorEntity> {
    return this.demandPlanningService.createExternalFactor(organizationId, user.id, body);
  }
}
