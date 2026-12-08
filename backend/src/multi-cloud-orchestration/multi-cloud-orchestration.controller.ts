import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { MultiCloudOrchestrationService } from './services/multi-cloud.service';
import { CreateCloudProviderDto, UpdateCloudProviderDto } from './dto/create-cloud-provider.dto';
import { CreateDeploymentStrategyDto } from './dto/create-deployment-strategy.dto';
import { DeploymentStatus, CloudProviderType } from './entities';

@ApiTags('multi-cloud-orchestration')
@Controller('api/v1/multi-cloud')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class MultiCloudOrchestrationController {
  constructor(private readonly service: MultiCloudOrchestrationService) {}

  // Cloud Provider Management
  @Post('providers')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new cloud provider' })
  async createProvider(
    @Request() req,
    @Body() data: CreateCloudProviderDto,
  ) {
    return this.service.createCloudProvider(req.user.organizationId, data);
  }

  @Get('providers')
  @ApiOperation({ summary: 'List cloud providers' })
  async getProviders(
    @Request() req,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.getCloudProviders(req.user.organizationId, {
      status,
      type: type as CloudProviderType,
      page: parseInt(page, 10) || 1,
      limit: parseInt(limit, 10) || 20,
    });
  }

  @Get('providers/:id')
  @ApiOperation({ summary: 'Get cloud provider details' })
  async getProvider(@Request() req, @Param('id') id: string) {
    return this.service.getCloudProvider(req.user.organizationId, id);
  }

  @Put('providers/:id')
  @ApiOperation({ summary: 'Update cloud provider' })
  async updateProvider(
    @Request() req,
    @Param('id') id: string,
    @Body() data: UpdateCloudProviderDto,
  ) {
    return this.service.updateCloudProvider(req.user.organizationId, id, data);
  }

  @Delete('providers/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete cloud provider' })
  async deleteProvider(@Request() req, @Param('id') id: string) {
    return this.service.deleteCloudProvider(req.user.organizationId, id);
  }

  @Post('providers/:id/test-connectivity')
  @ApiOperation({ summary: 'Test connectivity to cloud provider' })
  async testConnectivity(@Request() req, @Param('id') id: string) {
    return this.service.testProviderConnectivity(req.user.organizationId, id);
  }

  @Get('providers/cost-analysis')
  @ApiOperation({ summary: 'Get cost analysis for providers' })
  async getCostAnalysis(
    @Request() req,
    @Query('providerIds') providerIds: string,
  ) {
    return this.service.getProviderCostAnalysis(
      req.user.organizationId,
      providerIds?.split(',') || [],
    );
  }

  @Get('providers/recommendations')
  @ApiOperation({ summary: 'Get multi-cloud optimization recommendations' })
  async getRecommendations(@Request() req) {
    return this.service.getOptimizationRecommendations(req.user.organizationId);
  }

  // Deployment Strategy Management
  @Post('deployments')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a deployment strategy' })
  async createDeployment(
    @Request() req,
    @Body() data: CreateDeploymentStrategyDto,
  ) {
    return this.service.createDeploymentStrategy(req.user.organizationId, data);
  }

  @Get('deployments')
  @ApiOperation({ summary: 'List deployment strategies' })
  async getDeployments(
    @Request() req,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.getDeploymentStrategies(req.user.organizationId, {
      status: status as any,
      type,
      page: parseInt(page, 10) || 1,
      limit: parseInt(limit, 10) || 20,
    });
  }

  @Get('deployments/:id')
  @ApiOperation({ summary: 'Get deployment strategy by ID' })
  async getDeployment(@Request() req, @Param('id') id: string) {
    return this.service.getDeploymentStrategy(req.user.organizationId, id);
  }

  @Put('deployments/:id')
  @ApiOperation({ summary: 'Update deployment strategy' })
  async updateDeployment(
    @Request() req,
    @Param('id') id: string,
    @Body() data: Partial<{ status: DeploymentStatus; name: string; description: string }>,
  ) {
    return this.service.updateDeploymentStrategy(req.user.organizationId, id, data);
  }

  @Delete('deployments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete deployment strategy' })
  async deleteDeployment(@Request() req, @Param('id') id: string) {
    return this.service.deleteDeploymentStrategy(req.user.organizationId, id);
  }

  @Post('deployments/:id/execute')
  @ApiOperation({ summary: 'Execute a deployment strategy' })
  async executeDeployment(
    @Request() req,
    @Param('id') id: string,
  ) {
    return this.service.executeDeployment(
      req.user.organizationId,
      id,
      req.user.id,
    );
  }

  @Post('deployments/:id/rollback')
  @ApiOperation({ summary: 'Rollback a deployment strategy' })
  async rollbackDeployment(
    @Request() req,
    @Param('id') id: string,
    @Body('targetVersion') targetVersion?: string,
  ) {
    return this.service.rollbackDeployment(req.user.organizationId, id, targetVersion);
  }
}