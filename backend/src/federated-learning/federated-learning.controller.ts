import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Query,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { FederatedLearningService } from './federated-learning.service';

@ApiTags('federated-learning')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/federated-learning')
export class FederatedLearningController {
  constructor(private readonly fl: FederatedLearningService) {}

  // ------------------------------------------------------------ Federated Models

  @Post('models')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER)
  @ApiOperation({ summary: 'Create a federated model' })
  createModel(@Req() req: any, @Body() dto: any) {
    return this.fl.createModel(req.user.organization_id, dto, req.user.id);
  }

  @Get('models')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'List federated models' })
  listModels(@Req() req: any, @Query() query: any) {
    return this.fl.listModels(req.user.organization_id, query);
  }

  @Get('models/:id')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'Get a federated model' })
  getModel(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.fl.getModel(req.user.organization_id, id);
  }

  @Patch('models/:id')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER)
  @ApiOperation({ summary: 'Update a federated model' })
  updateModel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
  ) {
    return this.fl.updateModel(req.user.organization_id, id, dto, req.user.id);
  }

  @Delete('models/:id')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER)
  @ApiOperation({ summary: 'Delete a federated model' })
  deleteModel(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.fl.deleteModel(req.user.organization_id, id, req.user.id);
  }

  @Get('models/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'Get model summary' })
  getModelSummary(@Req() req: any) {
    return this.fl.getModelSummary(req.user.organization_id);
  }

  // ------------------------------------------------------------ Training Rounds

  @Post('rounds')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER)
  @ApiOperation({ summary: 'Create a training round' })
  createRound(@Req() req: any, @Body() dto: any) {
    return this.fl.createRound(req.user.organization_id, dto, req.user.id);
  }

  @Get('rounds')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'List training rounds' })
  listRounds(@Req() req: any, @Query() query: any) {
    return this.fl.listRounds(req.user.organization_id, query);
  }

  @Get('rounds/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'Get round summary' })
  getRoundSummary(@Req() req: any) {
    return this.fl.getRoundSummary(req.user.organization_id);
  }

  // ------------------------------------------------------------ Model Updates

  @Post('updates')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER, Role.PARTICIPANT_NODE)
  @ApiOperation({ summary: 'Submit a model update' })
  submitUpdate(@Req() req: any, @Body() dto: any) {
    return this.fl.submitUpdate(req.user.organization_id, dto, req.user.id);
  }

  @Get('updates')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'List model updates' })
  listUpdates(@Req() req: any, @Query() query: any) {
    return this.fl.listUpdates(req.user.organization_id, query);
  }

  @Get('updates/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'Get update summary' })
  getUpdateSummary(@Req() req: any) {
    return this.fl.getUpdateSummary(req.user.organization_id);
  }

  // ------------------------------------------------------------ Participant Nodes

  @Post('nodes')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.INFRA_ADMIN)
  @ApiOperation({ summary: 'Create a participant node' })
  createNode(@Req() req: any, @Body() dto: any) {
    return this.fl.createNode(req.user.organization_id, dto, req.user.id);
  }

  @Get('nodes')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.INFRA_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'List participant nodes' })
  listNodes(@Req() req: any, @Query() query: any) {
    return this.fl.listNodes(req.user.organization_id, query);
  }

  @Get('nodes/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.INFRA_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'Get node summary' })
  getNodeSummary(@Req() req: any) {
    return this.fl.getNodeSummary(req.user.organization_id);
  }

  // ------------------------------------------------------------ Aggregation Jobs

  @Post('aggregation-jobs')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER)
  @ApiOperation({ summary: 'Create an aggregation job' })
  createAggregationJob(@Req() req: any, @Body() dto: any) {
    return this.fl.createAggregationJob(req.user.organization_id, dto, req.user.id);
  }

  @Get('aggregation-jobs')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'List aggregation jobs' })
  listAggregationJobs(@Req() req: any, @Query() query: any) {
    return this.fl.listAggregationJobs(req.user.organization_id, query);
  }

  @Get('aggregation-jobs/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.DATA_SCIENTIST, Role.ML_ENGINEER, Role.VIEWER)
  @ApiOperation({ summary: 'Get aggregation summary' })
  getAggregationSummary(@Req() req: any) {
    return this.fl.getAggregationSummary(req.user.organization_id);
  }
}
