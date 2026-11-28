import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { MlPipelineService } from './ml-pipeline.service';
import { PromotionStrategy } from './entities/model-version.entity';

@Controller('api/v1/private/ml-pipeline')
export class MlPipelineController {
  constructor(private readonly mlPipeline: MlPipelineService) {}

  @Get('stats')
  getStats(@Req() req: any) {
    return this.mlPipeline.getMLStats(this.organizationId(req));
  }

  @Get('experiments')
  listExperiments(@Req() req: any, @Query() filters: any) {
    return this.mlPipeline.listExperiments(this.organizationId(req), filters);
  }

  @Post('experiments')
  createExperiment(@Req() req: any, @Body() body: any) {
    return this.mlPipeline.createExperiment({
      ...body,
      organizationId: this.organizationId(req),
      createdBy: this.userId(req),
    });
  }

  @Get('experiments/:id')
  async getExperiment(@Req() req: any, @Param('id') id: string) {
    const experiment = await this.mlPipeline.getExperiment(id, this.organizationId(req));
    if (!experiment) throw new NotFoundException('Experiment not found');
    return experiment;
  }

  @Post('experiments/:id/runs')
  startExperimentRun(@Req() req: any, @Param('id') experimentId: string, @Body() body: any) {
    return this.mlPipeline.startExperimentRun({
      ...body,
      experimentId,
      organizationId: this.organizationId(req),
      triggeredBy: this.userId(req),
    });
  }

  @Post('runs/:id/complete')
  completeExperimentRun(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.mlPipeline.completeExperimentRun(id, body, this.organizationId(req));
  }

  @Get('models')
  listModels(@Req() req: any, @Query() filters: any) {
    return this.mlPipeline.listModels(this.organizationId(req), filters);
  }

  @Get('models/:id')
  async getModel(@Req() req: any, @Param('id') id: string) {
    const model = await this.mlPipeline.getModel(id, this.organizationId(req));
    if (!model) throw new NotFoundException('Model not found');
    return model;
  }

  @Post('models')
  registerModel(@Req() req: any, @Body() body: any) {
    return this.mlPipeline.registerModel({
      ...body,
      organizationId: this.organizationId(req),
      createdBy: this.userId(req),
    });
  }

  @Post('model-versions/:id/promote')
  promoteModelVersion(@Req() req: any, @Param('id') versionId: string, @Body() body: any) {
    if (!body.targetStage) throw new BadRequestException('targetStage is required');
    return this.mlPipeline.promoteModelVersion(
      versionId,
      body.targetStage,
      this.userId(req),
      this.organizationId(req),
      body.strategy ?? PromotionStrategy.MANUAL,
    );
  }

  @Post('deployments')
  deployModel(@Req() req: any, @Body() body: any) {
    return this.mlPipeline.deployModel({
      ...body,
      organizationId: this.organizationId(req),
      deployedBy: this.userId(req),
    });
  }

  @Get('deployments/:id')
  async getDeployment(@Req() req: any, @Param('id') id: string) {
    const deployment = await this.mlPipeline.getDeployment(id, this.organizationId(req));
    if (!deployment) throw new NotFoundException('Deployment not found');
    return deployment;
  }

  @Post('feature-sets')
  createFeatureSet(@Req() req: any, @Body() body: any) {
    return this.mlPipeline.createFeatureSet({
      ...body,
      organizationId: this.organizationId(req),
      createdBy: this.userId(req),
    });
  }

  @Patch('feature-sets/:id/activate')
  activateFeatureSet(@Req() req: any, @Param('id') id: string) {
    return this.mlPipeline.activateFeatureSet(id, this.organizationId(req));
  }

  @Post('feature-vectors')
  getFeatureVector(@Req() req: any, @Body() body: any) {
    return this.mlPipeline.getFeatureVector({ ...body, organizationId: this.organizationId(req) });
  }

  @Post('pipelines')
  createPipeline(@Req() req: any, @Body() body: any) {
    return this.mlPipeline.createPipeline({
      ...body,
      organizationId: this.organizationId(req),
      createdBy: this.userId(req),
    });
  }

  @Post('pipelines/:id/runs')
  runPipeline(@Req() req: any, @Param('id') pipelineId: string, @Body() body: any) {
    return this.mlPipeline.runPipeline({
      ...body,
      pipelineId,
      organizationId: this.organizationId(req),
      triggeredBy: this.userId(req),
    });
  }

  @Post('monitors')
  createMonitor(@Req() req: any, @Body() body: any) {
    return this.mlPipeline.createMonitor({ ...body, organizationId: this.organizationId(req) });
  }

  @Post('automl')
  runAutoML(@Req() req: any, @Body() body: any) {
    return this.mlPipeline.runAutoML({
      ...body,
      organizationId: this.organizationId(req),
      createdBy: this.userId(req),
    });
  }

  private organizationId(req: any): string {
    const organizationId = req.user?.organizationId
      ?? req.user?.organization_id
      ?? req.user?.org_id
      ?? req.user?.activeOrganizationId;
    if (!organizationId) throw new BadRequestException('An active organization is required');
    return String(organizationId);
  }

  private userId(req: any): string {
    const userId = req.user?.id ?? req.user?.userId ?? req.user?.sub;
    if (!userId) throw new BadRequestException('Authenticated user ID is required');
    return String(userId);
  }
}
