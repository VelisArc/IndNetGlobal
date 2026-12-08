import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../auth/dto/login.dto';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { User } from '../../iam/entities/user.entity';
import { AIMLPlatformAdvancedService } from '../services/ai-ml-platform-advanced.service';
import {
  AssignABTestUnitDto,
  CompleteExplainabilityJobDto,
  CreateABTestDto,
  CreateAutoMLExperimentDto,
  CreateDistributedTrainingJobDto,
  CreateExplainabilityJobDto,
  CreateFeatureServiceDto,
  CreateFeatureStoreDto,
  CreateFeatureViewDto,
  CreateModelMonitoringJobDto,
  CreateTrainingClusterDto,
  ListAutoMLExperimentsDto,
  ListABTestsDto,
  ListExplainabilityJobsDto,
  ListMonitoringAlertsDto,
  ListMonitoringJobsDto,
  ListTrainingJobsDto,
  RecordABTestMetricDto,
  RecordAutoMLTrialDto,
  RecordMonitoringRunDto,
  RegisterWorkerJobDto,
  ResolveMonitoringAlertDto,
  StopABTestDto,
  UpdateABTestDto,
  UpdateAutoMLExperimentDto,
  UpdateAutoMLTrialDto,
  UpdateFeatureViewDto,
  UpdateTrainingJobStatusDto,
  UpdateWorkerJobDto,
} from '../dto/ai-ml-platform-advanced.dto';

const READ_ROLES = [
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PLATFORM_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PLATFORM_ADMIN,
];

@ApiTags('AI/ML Platform - Advanced')
@ApiBearerAuth()
@Controller('api/v1/private/ai-ml-platform-advanced')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AIMLPlatformAdvancedController {
  constructor(private readonly service: AIMLPlatformAdvancedService) {}

  // ==================== AutoML ====================

  @Post('automl/experiments')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create an AutoML experiment' })
  createExperiment(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateAutoMLExperimentDto,
  ) {
    return this.service.createAutoMLExperiment(organizationId, user.id, dto);
  }

  @Get('automl/experiments')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List AutoML experiments' })
  listExperiments(
    @OrganizationContext() organizationId: string,
    @Query() query: ListAutoMLExperimentsDto,
  ) {
    return this.service.listAutoMLExperiments(organizationId, query);
  }

  @Get('automl/experiments/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get an AutoML experiment with its trials' })
  getExperiment(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getAutoMLExperiment(organizationId, id);
  }

  @Patch('automl/experiments/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update an AutoML experiment' })
  updateExperiment(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAutoMLExperimentDto,
  ) {
    return this.service.updateAutoMLExperiment(organizationId, id, user.id, dto);
  }

  @Post('automl/experiments/:id/start')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Start an AutoML experiment search' })
  startExperiment(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.startAutoMLExperiment(organizationId, id);
  }

  @Post('automl/experiments/:id/trials')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Record an AutoML trial against an experiment' })
  recordTrial(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordAutoMLTrialDto,
  ) {
    return this.service.recordAutoMLTrial(organizationId, id, user.id, dto);
  }

  @Get('automl/experiments/:id/trials')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List the trials of an AutoML experiment' })
  listTrials(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.listAutoMLTrials(organizationId, id);
  }

  @Patch('automl/experiments/:experimentId/trials/:trialId')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Complete an AutoML trial' })
  completeTrial(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Param('experimentId', ParseUUIDPipe) experimentId: string,
    @Param('trialId', ParseUUIDPipe) trialId: string,
    @Body() dto: UpdateAutoMLTrialDto,
  ) {
    return this.service.completeAutoMLTrial(organizationId, experimentId, trialId, user.id, dto);
  }

  // ==================== Model explainability ====================

  @Post('explainability/jobs')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a model explainability job' })
  createExplainabilityJob(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateExplainabilityJobDto,
  ) {
    return this.service.createExplainabilityJob(organizationId, user.id, dto);
  }

  @Get('explainability/jobs')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List model explainability jobs' })
  listExplainabilityJobs(
    @OrganizationContext() organizationId: string,
    @Query() query: ListExplainabilityJobsDto,
  ) {
    return this.service.listExplainabilityJobs(organizationId, query);
  }

  @Get('explainability/jobs/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a model explainability job' })
  getExplainabilityJob(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getExplainabilityJob(id);
  }

  @Post('explainability/jobs/:id/complete')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Record the results of an explainability job' })
  completeExplainabilityJob(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteExplainabilityJobDto,
  ) {
    return this.service.completeExplainabilityJob(organizationId, id, user.id, dto);
  }

  // ==================== A/B testing ====================

  @Post('ab-tests')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create an A/B test with its variants' })
  createABTest(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateABTestDto,
  ) {
    return this.service.createABTest(organizationId, user.id, dto);
  }

  @Get('ab-tests')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List A/B tests' })
  listABTests(
    @OrganizationContext() organizationId: string,
    @Query() query: ListABTestsDto,
  ) {
    return this.service.listABTests(organizationId, query);
  }

  @Get('ab-tests/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get an A/B test with its variants' })
  getABTest(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getABTest(organizationId, id);
  }

  @Patch('ab-tests/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update an A/B test' })
  updateABTest(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateABTestDto,
  ) {
    return this.service.updateABTest(organizationId, id, user.id, dto);
  }

  @Post('ab-tests/:id/assignments')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Assign a unit to an A/B test variant' })
  assignUnit(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignABTestUnitDto,
  ) {
    return this.service.assignABTestUnit(organizationId, id, dto);
  }

  @Post('ab-tests/:id/metrics')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Record an A/B test metric observation' })
  recordMetric(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordABTestMetricDto,
  ) {
    return this.service.recordABTestMetric(organizationId, id, dto);
  }

  @Get('ab-tests/:id/results')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get the running results of an A/B test' })
  getResults(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getABTestResults(organizationId, id);
  }

  @Post('ab-tests/:id/stop')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Stop an A/B test and conclude the results' })
  stopABTest(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StopABTestDto,
  ) {
    return this.service.stopABTest(organizationId, id, user.id, dto);
  }

  // ==================== Distributed training ====================

  @Post('training/clusters')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Register a training cluster' })
  createCluster(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateTrainingClusterDto,
  ) {
    return this.service.createTrainingCluster(organizationId, user.id, dto);
  }

  @Get('training/clusters')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List training clusters' })
  listClusters(@OrganizationContext() organizationId: string) {
    return this.service.listTrainingClusters(organizationId);
  }

  @Get('training/clusters/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a training cluster' })
  getCluster(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getTrainingCluster(organizationId, id);
  }

  @Post('training/jobs')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Submit a distributed training job' })
  createTrainingJob(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateDistributedTrainingJobDto,
  ) {
    return this.service.createDistributedTrainingJob(organizationId, user.id, dto);
  }

  @Get('training/jobs')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List distributed training jobs' })
  listTrainingJobs(
    @OrganizationContext() organizationId: string,
    @Query() query: ListTrainingJobsDto,
  ) {
    return this.service.listDistributedTrainingJobs(organizationId, query);
  }

  @Get('training/jobs/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a distributed training job with its workers' })
  getTrainingJob(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getDistributedTrainingJob(organizationId, id);
  }

  @Patch('training/jobs/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update distributed training job status' })
  updateTrainingJob(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTrainingJobStatusDto,
  ) {
    return this.service.updateDistributedTrainingJob(organizationId, id, user.id, dto);
  }

  @Post('training/jobs/:id/workers')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Register a worker for a distributed training job' })
  registerWorker(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RegisterWorkerJobDto,
  ) {
    return this.service.registerWorkerJob(organizationId, id, dto);
  }

  @Get('training/jobs/:id/workers')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List the workers of a distributed training job' })
  listWorkers(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.listWorkerJobs(organizationId, id);
  }

  @Patch('training/jobs/:id/workers/:workerId')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update a worker of a distributed training job' })
  updateWorker(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('workerId') workerId: string,
    @Body() dto: UpdateWorkerJobDto,
  ) {
    return this.service.updateWorkerJob(organizationId, id, workerId, dto);
  }

  // ==================== Feature store ====================

  @Post('feature-stores')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a feature store' })
  createFeatureStore(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateFeatureStoreDto,
  ) {
    return this.service.createFeatureStore(organizationId, user.id, dto);
  }

  @Get('feature-stores')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List feature stores' })
  listFeatureStores(@OrganizationContext() organizationId: string) {
    return this.service.listFeatureStores(organizationId);
  }

  @Get('feature-stores/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a feature store with its views and services' })
  getFeatureStore(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getFeatureStore(organizationId, id);
  }

  @Post('feature-stores/:id/feature-views')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a feature view in a feature store' })
  createFeatureView(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateFeatureViewDto,
  ) {
    return this.service.createFeatureView(organizationId, id, user.id, dto);
  }

  @Get('feature-views')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List feature views' })
  listFeatureViews(
    @OrganizationContext() organizationId: string,
    @Query('featureStoreId') featureStoreId?: string,
  ) {
    return this.service.listFeatureViews(organizationId, featureStoreId);
  }

  @Patch('feature-views/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update a feature view' })
  updateFeatureView(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFeatureViewDto,
  ) {
    return this.service.updateFeatureView(organizationId, id, user.id, dto);
  }

  @Post('feature-stores/:id/feature-services')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a feature service in a feature store' })
  createFeatureService(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateFeatureServiceDto,
  ) {
    return this.service.createFeatureService(organizationId, id, user.id, dto);
  }

  @Get('feature-services')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List feature services' })
  listFeatureServices(
    @OrganizationContext() organizationId: string,
    @Query('featureStoreId') featureStoreId?: string,
  ) {
    return this.service.listFeatureServices(organizationId, featureStoreId);
  }

  // ==================== Model monitoring ====================

  @Post('monitoring/jobs')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a model monitoring job' })
  createMonitoringJob(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateModelMonitoringJobDto,
  ) {
    return this.service.createMonitoringJob(organizationId, user.id, dto);
  }

  @Get('monitoring/jobs')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List model monitoring jobs' })
  listMonitoringJobs(@Query() query: ListMonitoringJobsDto) {
    return this.service.listMonitoringJobs(query);
  }

  @Get('monitoring/jobs/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a model monitoring job' })
  getMonitoringJob(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getMonitoringJob(id);
  }

  @Post('monitoring/jobs/:id/runs')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Record the result of a monitoring run' })
  recordMonitoringRun(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordMonitoringRunDto,
  ) {
    return this.service.recordMonitoringRun(organizationId, id, user.id, dto);
  }

  @Get('monitoring/alerts')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List model monitoring alerts' })
  listMonitoringAlerts(@Query() query: ListMonitoringAlertsDto) {
    return this.service.listMonitoringAlerts(query);
  }

  @Post('monitoring/alerts/:id/acknowledge')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Acknowledge a monitoring alert' })
  acknowledgeAlert(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.acknowledgeMonitoringAlert(id, user.id);
  }

  @Post('monitoring/alerts/:id/resolve')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Resolve a monitoring alert' })
  resolveAlert(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveMonitoringAlertDto,
  ) {
    return this.service.resolveMonitoringAlert(id, user.id, dto);
  }

  @Delete('monitoring/alerts/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Resolve a monitoring alert (DELETE alias)' })
  resolveAlertViaDelete(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveMonitoringAlertDto,
  ) {
    return this.service.resolveMonitoringAlert(id, user.id, dto);
  }
}