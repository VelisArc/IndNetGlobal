import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { PredictiveMaintenanceService } from '../services/predictive-maintenance.service';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Predictive Maintenance')
@ApiBearerAuth()
@Controller('api/v1/private/predictive-maintenance')
@UseGuards(AuthGuard, PermissionsGuard)
export class PredictiveMaintenanceController {
  constructor(private readonly pmService: PredictiveMaintenanceService) {}

  // ==================== ASSET HEALTH MONITORING ====================

  @Post('health/record')
  @RequirePermissions('predictive_maintenance:write')
  @ApiOperation({ summary: 'Record asset health reading' })
  @ApiResponse({ status: 201, description: 'Health reading recorded' })
  async recordHealthReading(
    @CurrentUser() user: User,
    @Body() reading: {
      assetId: string;
      parameterName: string;
      value: number;
      unit: string;
      sensorId?: string;
      sensorLocation?: string;
      readingType?: 'continuous' | 'periodic' | 'event_based';
      quality?: 'good' | 'uncertain' | 'bad';
    },
  ): Promise<any> {
    return this.pmService.recordHealthReading(user.organization_id, user.id, reading);
  }

  @Get('health/:assetId')
  @RequirePermissions('predictive_maintenance:read')
  @ApiOperation({ summary: 'Get asset health history' })
  @ApiResponse({ status: 200, description: 'Health history' })
  @ApiParam({ name: 'assetId', description: 'Asset ID' })
  @ApiQuery({ name: 'parameterName', required: false, type: String })
  @ApiQuery({ name: 'hours', required: false, type: Number, example: 168 })
  async getHealthHistory(
    @CurrentUser() user: User,
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Query('parameterName') parameterName?: string,
    @Query('hours') hours?: number,
  ): Promise<any[]> {
    return this.pmService.getHealthHistory(user.organization_id, assetId, parameterName, hours);
  }

  @Get('health/:assetId/current')
  @RequirePermissions('predictive_maintenance:read')
  @ApiOperation({ summary: 'Get current asset health status' })
  @ApiResponse({ status: 200, description: 'Current health status' })
  @ApiParam({ name: 'assetId', description: 'Asset ID' })
  async getCurrentHealth(
    @CurrentUser() user: User,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ): Promise<any[]> {
    return this.pmService.getCurrentHealthStatus(user.organization_id, assetId);
  }

  // ==================== FAILURE PREDICTIONS ====================

  @Post('predictions/failure')
  @RequirePermissions('predictive_maintenance:write')
  @ApiOperation({ summary: 'Predict asset failure' })
  @ApiResponse({ status: 200, description: 'Failure prediction' })
  async predictFailure(
    @CurrentUser() user: User,
    @Body() data: {
      assetId: string;
      failureMode?: string;
    },
  ): Promise<any> {
    return this.pmService.predictFailure(user.organization_id, user.id, data);
  }

  @Get('predictions')
  @RequirePermissions('predictive_maintenance:read')
  @ApiOperation({ summary: 'Get active failure predictions' })
  @ApiResponse({ status: 200, description: 'Active predictions' })
  @ApiQuery({ name: 'assetId', required: false, type: String })
  async getActivePredictions(
    @CurrentUser() user: User,
    @Query('assetId') assetId?: string,
  ): Promise<any[]> {
    return this.pmService.getActivePredictions(user.organization_id, assetId);
  }

  @Post('predictions/:predictionId/acknowledge')
  @RequirePermissions('predictive_maintenance:write')
  @ApiOperation({ summary: 'Acknowledge failure prediction' })
  @ApiResponse({ status: 200, description: 'Prediction acknowledged' })
  @ApiParam({ name: 'predictionId', description: 'Prediction ID' })
  async acknowledgePrediction(
    @CurrentUser() user: User,
    @Param('predictionId', ParseUUIDPipe) predictionId: string,
  ): Promise<any> {
    return this.pmService.acknowledgePrediction(predictionId, user.organization_id, user.id);
  }

  @Post('predictions/:predictionId/resolve')
  @RequirePermissions('predictive_maintenance:write')
  @ApiOperation({ summary: 'Resolve failure prediction' })
  @ApiResponse({ status: 200, description: 'Prediction resolved' })
  @ApiParam({ name: 'predictionId', description: 'Prediction ID' })
  async resolvePrediction(
    @CurrentUser() user: User,
    @Param('predictionId', ParseUUIDPipe) predictionId: string,
    @Body() data: {
      resolutionNotes: string;
      status?: 'resolved' | 'false_positive' | 'superseded';
    },
  ): Promise<any> {
    return this.pmService.resolvePrediction(
      predictionId,
      user.organization_id,
      user.id,
      data.resolutionNotes,
      data.status,
    );
  }

  // ==================== MAINTENANCE OPTIMIZATION ====================

  @Post('optimization')
  @RequirePermissions('predictive_maintenance:write')
  @ApiOperation({ summary: 'Optimize maintenance strategy' })
  @ApiResponse({ status: 200, description: 'Maintenance optimization' })
  async optimizeMaintenance(
    @CurrentUser() user: User,
    @Body() data: {
      assetId: string;
      optimizationType: 'predictive' | 'condition_based' | 'reliability_centered' | 'total_productive' | 'risk_based';
    },
  ): Promise<any> {
    return this.pmService.optimizeMaintenance(user.organization_id, user.id, data);
  }

  @Get('optimization')
  @RequirePermissions('predictive_maintenance:read')
  @ApiOperation({ summary: 'Get maintenance optimizations' })
  @ApiResponse({ status: 200, description: 'Maintenance optimizations' })
  @ApiQuery({ name: 'assetId', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  async getOptimizations(
    @CurrentUser() user: User,
    @Query('assetId') assetId?: string,
    @Query('status') status?: string,
  ): Promise<any[]> {
    return this.pmService.getMaintenanceOptimizations(user.organization_id, assetId, status);
  }

  // ==================== SPARE PARTS OPTIMIZATION ====================

  @Post('spare-parts/optimize')
  @RequirePermissions('predictive_maintenance:write')
  @ApiOperation({ summary: 'Optimize spare parts inventory' })
  @ApiResponse({ status: 200, description: 'Spare parts optimization' })
  async optimizeSpareParts(
    @CurrentUser() user: User,
    @Body() data: {
      assetId: string;
    },
  ): Promise<any[]> {
    return this.pmService.optimizeSpareParts(user.organization_id, user.id, data.assetId);
  }

  // ==================== WORK ORDERS ====================

  @Post('work-orders')
  @RequirePermissions('predictive_maintenance:write')
  @ApiOperation({ summary: 'Create predictive work order' })
  @ApiResponse({ status: 201, description: 'Work order created' })
  async createWorkOrder(
    @CurrentUser() user: User,
    @Body() data: {
      assetId: string;
      title: string;
      description?: string;
      workType: 'predictive' | 'condition_based' | 'preventive' | 'corrective' | 'improvement' | 'inspection';
      priority: 'low' | 'medium' | 'high' | 'urgent' | 'emergency';
      predictedFailureId?: string;
      tasks: any;
      scheduling: any;
      costEstimate: any;
      assignedTo?: string;
    },
  ): Promise<any> {
    return this.pmService.createPredictiveWorkOrder(user.organization_id, user.id, data);
  }

  @Get('work-orders')
  @RequirePermissions('predictive_maintenance:read')
  @ApiOperation({ summary: 'Get predictive work orders' })
  @ApiResponse({ status: 200, description: 'Work orders' })
  @ApiQuery({ name: 'assetId', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'priority', required: false, type: String })
  async getWorkOrders(
    @CurrentUser() user: User,
    @Query() filters: any,
  ): Promise<any[]> {
    return this.pmService.getPredictiveWorkOrders(user.organization_id, filters);
  }

  // ==================== RELIABILITY ANALYSIS ====================

  @Post('reliability/analyze')
  @RequirePermissions('predictive_maintenance:write')
  @ApiOperation({ summary: 'Run reliability analysis' })
  @ApiResponse({ status: 200, description: 'Reliability analysis' })
  async runReliabilityAnalysis(
    @CurrentUser() user: User,
    @Body() data: {
      assetId: string;
      period?: 'monthly' | 'quarterly' | 'annual';
    },
  ): Promise<any> {
    return this.pmService.runReliabilityAnalysis(user.organization_id, user.id, data.assetId, data.period);
  }
}

export * from './predictive-maintenance.controller';