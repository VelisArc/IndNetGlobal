import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { MLFeatureStoreService } from '../services/ml-feature-store.service';
import {
  CreateMLFeatureGroupDto,
  CreateMLFeatureDto,
  GetFeatureValuesDto,
} from '../dto/create-ml-model.dto';
import { CurrentUser } from '../../auth/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { User } from '../../iam/entities/user.entity';

@ApiTags('AI/ML Platform - Feature Store')
@ApiBearerAuth()
@Controller(['api/v1/ai-ml-platform/feature-store', 'api/v1/private/ai-ml-platform/feature-store', 'ai-ml-platform/feature-store'])
@UseGuards(JwtAuthGuard)
export class MLFeatureController {
  constructor(private readonly featureService: MLFeatureStoreService) {}

  // ==================== Feature Groups ====================

  @Post('feature-groups')
  @ApiOperation({ summary: 'Create a new feature group' })
  @ApiResponse({ status: 201, description: 'Feature group created successfully' })
  async createFeatureGroup(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createFeatureGroupDto: CreateMLFeatureGroupDto,
  ) {
    return this.featureService.createFeatureGroup(organizationId, user.id, createFeatureGroupDto as any);
  }

  @Get('feature-groups')
  @ApiOperation({ summary: 'List feature groups' })
  @ApiResponse({ status: 200, description: 'List of feature groups' })
  async listFeatureGroups(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('entityType') entityType?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.featureService.listFeatureGroups(organizationId, {
      status: status as any,
      entityType,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('feature-groups/:groupId')
  @ApiOperation({ summary: 'Get feature group by ID' })
  @ApiResponse({ status: 200, description: 'Feature group details' })
  async getFeatureGroup(
    @OrganizationContext() organizationId: string,
    @Param('groupId') groupId: string,
  ) {
    return this.featureService.findFeatureGroupById(organizationId, groupId);
  }

  @Put('feature-groups/:groupId')
  @ApiOperation({ summary: 'Update feature group' })
  @ApiResponse({ status: 200, description: 'Feature group updated' })
  async updateFeatureGroup(
    @OrganizationContext() organizationId: string,
    @Param('groupId') groupId: string,
    @Body() updateDto: Partial<CreateMLFeatureGroupDto>,
  ) {
    return this.featureService.updateFeatureGroup(organizationId, groupId, updateDto as any);
  }

  @Delete('feature-groups/:groupId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete feature group' })
  @ApiResponse({ status: 204, description: 'Feature group deleted' })
  async deleteFeatureGroup(
    @OrganizationContext() organizationId: string,
    @Param('groupId') groupId: string,
  ) {
    return this.featureService.deleteFeatureGroup(organizationId, groupId);
  }

  // ==================== Features ====================

  @Post('features')
  @ApiOperation({ summary: 'Create a new feature' })
  @ApiResponse({ status: 201, description: 'Feature created successfully' })
  async createFeature(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createFeatureDto: CreateMLFeatureDto,
  ) {
    return this.featureService.createFeature(organizationId, user.id, createFeatureDto as any);
  }

  @Get('features')
  @ApiOperation({ summary: 'List features' })
  @ApiResponse({ status: 200, description: 'List of features' })
  async listFeatures(
    @OrganizationContext() organizationId: string,
    @Query('featureGroupId') featureGroupId?: string,
    @Query('entityType') entityType?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('sourceType') sourceType?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.featureService.listFeatures(organizationId, {
      featureGroupId,
      entityType,
      status: status as any,
      type: type as any,
      sourceType: sourceType as any,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('features/:featureId')
  @ApiOperation({ summary: 'Get feature by ID' })
  @ApiResponse({ status: 200, description: 'Feature details' })
  async getFeature(
    @OrganizationContext() organizationId: string,
    @Param('featureId') featureId: string,
  ) {
    return this.featureService.findFeatureById(organizationId, featureId);
  }

  @Put('features/:featureId')
  @ApiOperation({ summary: 'Update feature' })
  @ApiResponse({ status: 200, description: 'Feature updated' })
  async updateFeature(
    @OrganizationContext() organizationId: string,
    @Param('featureId') featureId: string,
    @Body() updateDto: Partial<CreateMLFeatureDto>,
  ) {
    return this.featureService.updateFeature(organizationId, featureId, updateDto as any);
  }

  @Delete('features/:featureId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete feature' })
  @ApiResponse({ status: 204, description: 'Feature deleted' })
  async deleteFeature(
    @OrganizationContext() organizationId: string,
    @Param('featureId') featureId: string,
  ) {
    return this.featureService.deleteFeature(organizationId, featureId);
  }

  // ==================== Feature Values ====================

  @Post('feature-groups/:groupId/values')
  @ApiOperation({ summary: 'Upsert feature values' })
  @ApiResponse({ status: 200, description: 'Feature values upserted' })
  async upsertFeatureValues(
    @OrganizationContext() organizationId: string,
    @Param('groupId') groupId: string,
    @Body() body: { values: Array<{ entityId: string; timestamp: Date; value: Record<string, any> }> },
  ) {
    return this.featureService.upsertFeatureValues(
      organizationId,
      groupId,
      body.values,
    );
  }

  @Post('values')
  @ApiOperation({ summary: 'Get feature values' })
  @ApiResponse({ status: 200, description: 'Feature values retrieved' })
  async getFeatureValues(
    @OrganizationContext() organizationId: string,
    @Body() getFeatureValuesDto: GetFeatureValuesDto,
  ) {
    return this.featureService.getFeatureValues(organizationId, undefined, {
      entityIds: getFeatureValuesDto.entityIds,
      timestampBefore: getFeatureValuesDto.eventTimestamp
        ? new Date(getFeatureValuesDto.eventTimestamp.getTime() - 86400000)
        : undefined,
      timestampAfter: getFeatureValuesDto.eventTimestamp
        ? new Date(getFeatureValuesDto.eventTimestamp.getTime() + 86400000)
        : undefined,
    });
  }

  // ==================== Serving Endpoints ====================

  @Post('endpoints')
  @ApiOperation({ summary: 'Create serving endpoint' })
  @ApiResponse({ status: 201, description: 'Endpoint created' })
  async createEndpoint(
    @OrganizationContext() organizationId: string,
    @Body() body: { featureGroupId: string; endpointUrl: string; isHealthy?: boolean },
  ) {
    return this.featureService.createServingEndpoint(organizationId, body);
  }

  @Get('endpoints')
  @ApiOperation({ summary: 'List serving endpoints' })
  @ApiResponse({ status: 200, description: 'List of endpoints' })
  async listEndpoints(
    @OrganizationContext() organizationId: string,
    @Query('isHealthy') isHealthy?: boolean,
  ) {
    return this.featureService.listServingEndpoints(organizationId, {
      isHealthy: isHealthy !== undefined ? isHealthy === 'true' : undefined,
    });
  }

  @Post('endpoints/:endpointId/health-check')
  @ApiOperation({ summary: 'Health check endpoint' })
  @ApiResponse({ status: 200, description: 'Health check result' })
  async healthCheckEndpoint(
    @OrganizationContext() organizationId: string,
    @Param('endpointId', ParseUUIDPipe) endpointId: string,
  ) {
    return this.featureService.healthCheckEndpoint(organizationId, endpointId);
  }
}