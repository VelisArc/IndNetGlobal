import {
  Controller, Get, Post, Put, Body, Param, Query, HttpCode, HttpStatus,
  UseGuards, Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';

import { MLFeatureStoreService } from '../services/ml-feature-store.service';
import {
  CreateFeatureDto, SetFeatureValueDto, CreateDatasetDto, RegisterModelDto,
  TransitionStageDto, StartRunDto, LogMetricsDto, EndRunDto,
} from '../dto/ml-feature-store.dto';

@ApiTags('ML Feature Store')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard)
@Controller('api/v1/private/ml-feature-store')
export class MLFeatureStoreController {
  constructor(private readonly service: MLFeatureStoreService) {}

  private actor(req: any) {
    return { id: req.user.id, organization_id: req.user.organization_id };
  }

  @Post('features')
  @ApiOperation({ summary: 'Create a feature definition' })
  @HttpCode(HttpStatus.CREATED)
  async createFeature(@Request() req: any, @Body() dto: CreateFeatureDto) {
    return this.service.createFeature(this.actor(req), dto);
  }

  @Get('features')
  @ApiOperation({ summary: 'List feature definitions' })
  async getFeatures(@Request() req: any, @Query() filters: any) {
    return this.service.getFeatures(req.user.organization_id, filters);
  }

  @Get('features/:id')
  async getFeature(@Request() req: any, @Param('id') id: string) {
    return this.service.getFeature(req.user.organization_id, id);
  }

  @Put('features/:id/activate')
  async activateFeature(@Request() req: any, @Param('id') id: string) {
    return this.service.activateFeature(this.actor(req), id);
  }

  @Put('features/:id/values/:entityId')
  async setFeatureValue(
    @Request() req: any,
    @Param('id') id: string,
    @Param('entityId') entityId: string,
    @Body() dto: SetFeatureValueDto,
  ) {
    return this.service.setFeatureValue(this.actor(req), id, entityId, dto.value);
  }

  @Get('features/:id/values/:entityId')
  async getFeatureValue(
    @Request() req: any,
    @Param('id') id: string,
    @Param('entityId') entityId: string,
  ) {
    const value = await this.service.getFeatureValue(req.user.organization_id, id, entityId);
    return { value };
  }

  @Get('vectors/:entityId')
  async getFeatureVector(@Request() req: any, @Param('entityId') entityId: string, @Query() query: any) {
    const ids = query.feature_ids ? String(query.feature_ids).split(',') : undefined;
    return this.service.getFeatureVector(req.user.organization_id, entityId, ids);
  }

  @Post('features/:id/statistics')
  async computeStatistics(@Request() req: any, @Param('id') id: string) {
    return this.service.computeFeatureStatistics(req.user.organization_id, id);
  }

  @Post('datasets')
  @ApiOperation({ summary: 'Create and build a training dataset' })
  @HttpCode(HttpStatus.CREATED)
  async createDataset(@Request() req: any, @Body() dto: CreateDatasetDto) {
    return this.service.createDataset(this.actor(req), dto);
  }

  @Get('datasets')
  async getDatasets(@Request() req: any) {
    return this.service.getDatasets(req.user.organization_id);
  }

  @Get('datasets/:id')
  async getDataset(@Request() req: any, @Param('id') id: string) {
    return this.service.getDataset(req.user.organization_id, id);
  }

  @Post('models')
  @ApiOperation({ summary: 'Register a model' })
  @HttpCode(HttpStatus.CREATED)
  async registerModel(@Request() req: any, @Body() dto: RegisterModelDto) {
    return this.service.registerModel(this.actor(req), dto);
  }

  @Get('models')
  async getModels(@Request() req: any, @Query() filters: any) {
    return this.service.getModels(req.user.organization_id, filters);
  }

  @Get('models/:id')
  async getModel(@Request() req: any, @Param('id') id: string) {
    return this.service.getModel(req.user.organization_id, id);
  }

  @Put('models/:id/stage')
  async transitionStage(@Request() req: any, @Param('id') id: string, @Body() dto: TransitionStageDto) {
    return this.service.transitionStage(this.actor(req), id, dto.stage);
  }

  @Post('runs')
  @ApiOperation({ summary: 'Start an experiment run' })
  @HttpCode(HttpStatus.CREATED)
  async startRun(@Request() req: any, @Body() dto: StartRunDto) {
    return this.service.startRun(this.actor(req), dto);
  }

  @Put('runs/:id/metrics')
  async logMetrics(@Request() req: any, @Param('id') id: string, @Body() dto: LogMetricsDto) {
    return this.service.logMetrics(this.actor(req), id, dto.metrics);
  }

  @Put('runs/:id/end')
  async endRun(@Request() req: any, @Param('id') id: string, @Body() dto: EndRunDto) {
    return this.service.endRun(this.actor(req), id, dto.status);
  }

  @Get('runs')
  async getRuns(@Request() req: any, @Query() filters: any) {
    return this.service.getRuns(req.user.organization_id, filters);
  }
}