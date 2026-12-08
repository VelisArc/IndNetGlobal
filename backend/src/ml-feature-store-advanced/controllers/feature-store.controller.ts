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
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { FeatureStoreService } from '../services/feature-store.service';
import {
  CreateFeatureStoreDto,
  UpdateFeatureStoreDto,
  FeatureStoreQueryDto,
  CreateFeatureDto,
  UpdateFeatureDto,
  CreateFeatureSetDto,
  UpdateFeatureSetDto,
  CreateFeatureViewDto,
  UpdateFeatureViewDto,
  CreateTransformationDto,
  UpdateTransformationDto,
  OnlineFeatureRequestDto,
  BatchFeatureRequestDto,
  FeatureIngestionDto,
  BulkFeatureIngestionDto,
} from '../dto/feature-store.dto';

@ApiTags('ML Feature Store Advanced')
@ApiBearerAuth()
@Controller('ml/feature-store')
export class FeatureStoreController {
  constructor(private readonly featureStoreService: FeatureStoreService) {}

  // ==================== FEATURE STORE ENDPOINTS ====================

  @Post()
  @ApiOperation({ summary: 'Create a new feature store' })
  @ApiResponse({ status: 201, description: 'Feature store created successfully' })
  @ApiResponse({ status: 409, description: 'Feature store with this name already exists' })
  async createFeatureStore(@Body() dto: CreateFeatureStoreDto) {
    return this.featureStoreService.createFeatureStore(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List feature stores with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of feature stores' })
  async listFeatureStores(@Query() query: FeatureStoreQueryDto) {
    return this.featureStoreService.listFeatureStores(query);
  }

  @Get('statistics/:id')
  @ApiOperation({ summary: 'Get feature store statistics' })
  @ApiParam({ name: 'id', description: 'Feature store ID' })
  @ApiResponse({ status: 200, description: 'Feature store statistics' })
  async getFeatureStoreStatistics(@Param('id', ParseUUIDPipe) id: string) {
    return this.featureStoreService.getFeatureStoreStatistics(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a feature store by ID' })
  @ApiParam({ name: 'id', description: 'Feature store ID' })
  @ApiResponse({ status: 200, description: 'Feature store details' })
  @ApiResponse({ status: 404, description: 'Feature store not found' })
  async getFeatureStore(@Param('id', ParseUUIDPipe) id: string) {
    return this.featureStoreService.getFeatureStore(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a feature store' })
  @ApiParam({ name: 'id', description: 'Feature store ID' })
  @ApiResponse({ status: 200, description: 'Feature store updated successfully' })
  @ApiResponse({ status: 404, description: 'Feature store not found' })
  async updateFeatureStore(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFeatureStoreDto
  ) {
    return this.featureStoreService.updateFeatureStore(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a feature store (soft delete by default)' })
  @ApiParam({ name: 'id', description: 'Feature store ID' })
  @ApiQuery({ name: 'hardDelete', required: false, type: Boolean, description: 'Permanently delete' })
  @ApiResponse({ status: 204, description: 'Feature store deleted successfully' })
  @ApiResponse({ status: 404, description: 'Feature store not found' })
  async deleteFeatureStore(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('hardDelete', new DefaultValuePipe(false), ParseIntPipe) hardDelete: boolean
  ) {
    return this.featureStoreService.deleteFeatureStore(id, hardDelete);
  }

  // ==================== FEATURE ENDPOINTS ====================

  @Post('features')
  @ApiOperation({ summary: 'Create a new feature' })
  @ApiResponse({ status: 201, description: 'Feature created successfully' })
  @ApiResponse({ status: 409, description: 'Feature with this name already exists in the store' })
  async createFeature(@Body() dto: CreateFeatureDto) {
    return this.featureStoreService.createFeature(dto);
  }

  @Get('stores/:storeId/features')
  @ApiOperation({ summary: 'List features in a feature store' })
  @ApiParam({ name: 'storeId', description: 'Feature store ID' })
  @ApiQuery({ name: 'entityType', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'active', 'deprecated', 'archived'] })
  @ApiQuery({ name: 'sourceType', required: false, enum: ['raw', 'derived', 'aggregated', 'embedding', 'external', 'computed'] })
  @ApiResponse({ status: 200, description: 'List of features' })
  async listFeatures(
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('entityType') entityType?: string,
    @Query('status') status?: string,
    @Query('sourceType') sourceType?: string,
    @Query('tags') tags?: string,
  ) {
    return this.featureStoreService.listFeatures(storeId, {
      entityType,
      status: status as any,
      sourceType: sourceType as any,
      tags: tags?.split(',') || [],
    });
  }

  @Get('features/:id')
  @ApiOperation({ summary: 'Get a feature by ID' })
  @ApiParam({ name: 'id', description: 'Feature ID' })
  @ApiResponse({ status: 200, description: 'Feature details' })
  @ApiResponse({ status: 404, description: 'Feature not found' })
  async getFeature(@Param('id', ParseUUIDPipe) id: string) {
    return this.featureStoreService.getFeature(id);
  }

  @Put('features/:id')
  @ApiOperation({ summary: 'Update a feature' })
  @ApiParam({ name: 'id', description: 'Feature ID' })
  @ApiResponse({ status: 200, description: 'Feature updated successfully' })
  @ApiResponse({ status: 404, description: 'Feature not found' })
  async updateFeature(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFeatureDto
  ) {
    return this.featureStoreService.updateFeature(id, dto);
  }

  @Delete('features/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a feature (soft delete by default)' })
  @ApiParam({ name: 'id', description: 'Feature ID' })
  @ApiQuery({ name: 'hardDelete', required: false, type: Boolean })
  @ApiResponse({ status: 204, description: 'Feature deleted successfully' })
  @ApiResponse({ status: 404, description: 'Feature not found' })
  async deleteFeature(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('hardDelete', new DefaultValuePipe(false), ParseIntPipe) hardDelete: boolean
  ) {
    return this.featureStoreService.deleteFeature(id, hardDelete);
  }

  // ==================== FEATURE SET ENDPOINTS ====================

  @Post('feature-sets')
  @ApiOperation({ summary: 'Create a new feature set' })
  @ApiResponse({ status: 201, description: 'Feature set created successfully' })
  @ApiResponse({ status: 409, description: 'Feature set with this name already exists in the store' })
  async createFeatureSet(@Body() dto: CreateFeatureSetDto) {
    return this.featureStoreService.createFeatureSet(dto);
  }

  @Get('stores/:storeId/feature-sets')
  @ApiOperation({ summary: 'List feature sets in a feature store' })
  @ApiParam({ name: 'storeId', description: 'Feature store ID' })
  @ApiQuery({ name: 'entityType', required: false })
  @ApiQuery({ name: 'type', required: false, enum: ['training', 'inference', 'monitoring', 'experimentation', 'production'] })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'active', 'deprecated', 'archived'] })
  @ApiResponse({ status: 200, description: 'List of feature sets' })
  async listFeatureSets(
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('entityType') entityType?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
  ) {
    return this.featureStoreService.listFeatureSets(storeId, {
      entityType,
      type: type as any,
      status: status as any,
    });
  }

  @Get('feature-sets/:id')
  @ApiOperation({ summary: 'Get a feature set by ID' })
  @ApiParam({ name: 'id', description: 'Feature set ID' })
  @ApiResponse({ status: 200, description: 'Feature set details with features' })
  @ApiResponse({ status: 404, description: 'Feature set not found' })
  async getFeatureSet(@Param('id', ParseUUIDPipe) id: string) {
    return this.featureStoreService.getFeatureSet(id);
  }

  @Put('feature-sets/:id')
  @ApiOperation({ summary: 'Update a feature set' })
  @ApiParam({ name: 'id', description: 'Feature set ID' })
  @ApiResponse({ status: 200, description: 'Feature set updated successfully' })
  @ApiResponse({ status: 404, description: 'Feature set not found' })
  async updateFeatureSet(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFeatureSetDto
  ) {
    return this.featureStoreService.updateFeatureSet(id, dto);
  }

  @Post('feature-sets/:id/features')
  @ApiOperation({ summary: 'Add features to a feature set' })
  @ApiParam({ name: 'id', description: 'Feature set ID' })
  @ApiResponse({ status: 200, description: 'Features added successfully' })
  async addFeaturesToFeatureSet(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { featureIds: string[] }
  ) {
    return this.featureStoreService.addFeaturesToFeatureSet(id, body.featureIds);
  }

  @Delete('feature-sets/:id/features')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove features from a feature set' })
  @ApiParam({ name: 'id', description: 'Feature set ID' })
  @ApiResponse({ status: 204, description: 'Features removed successfully' })
  async removeFeaturesFromFeatureSet(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { featureIds: string[] }
  ) {
    return this.featureStoreService.removeFeaturesFromFeatureSet(id, body.featureIds);
  }

  @Delete('feature-sets/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a feature set (soft delete by default)' })
  @ApiParam({ name: 'id', description: 'Feature set ID' })
  @ApiQuery({ name: 'hardDelete', required: false, type: Boolean })
  @ApiResponse({ status: 204, description: 'Feature set deleted successfully' })
  @ApiResponse({ status: 404, description: 'Feature set not found' })
  async deleteFeatureSet(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('hardDelete', new DefaultValuePipe(false), ParseIntPipe) hardDelete: boolean
  ) {
    return this.featureStoreService.deleteFeatureSet(id, hardDelete);
  }

  // ==================== FEATURE VIEW ENDPOINTS ====================

  @Post('feature-views')
  @ApiOperation({ summary: 'Create a new feature view' })
  @ApiResponse({ status: 201, description: 'Feature view created successfully' })
  @ApiResponse({ status: 409, description: 'Feature view with this name already exists in the store' })
  async createFeatureView(@Body() dto: CreateFeatureViewDto) {
    return this.featureStoreService.createFeatureView(dto);
  }

  @Get('feature-sets/:featureSetId/feature-views')
  @ApiOperation({ summary: 'List feature views for a feature set' })
  @ApiParam({ name: 'featureSetId', description: 'Feature set ID' })
  @ApiQuery({ name: 'type', required: false, enum: ['real_time', 'batch', 'streaming', 'hybrid'] })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'active', 'deprecated', 'archived'] })
  @ApiResponse({ status: 200, description: 'List of feature views' })
  async listFeatureViews(
    @Param('featureSetId', ParseUUIDPipe) featureSetId: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
  ) {
    return this.featureStoreService.listFeatureViews(featureSetId, {
      type: type as any,
      status: status as any,
    });
  }

  @Get('feature-views/:id')
  @ApiOperation({ summary: 'Get a feature view by ID' })
  @ApiParam({ name: 'id', description: 'Feature view ID' })
  @ApiResponse({ status: 200, description: 'Feature view details' })
  @ApiResponse({ status: 404, description: 'Feature view not found' })
  async getFeatureView(@Param('id', ParseUUIDPipe) id: string) {
    return this.featureStoreService.getFeatureView(id);
  }

  @Put('feature-views/:id')
  @ApiOperation({ summary: 'Update a feature view' })
  @ApiParam({ name: 'id', description: 'Feature view ID' })
  @ApiResponse({ status: 200, description: 'Feature view updated successfully' })
  @ApiResponse({ status: 404, description: 'Feature view not found' })
  async updateFeatureView(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFeatureViewDto
  ) {
    return this.featureStoreService.updateFeatureView(id, dto);
  }

  @Delete('feature-views/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a feature view (soft delete by default)' })
  @ApiParam({ name: 'id', description: 'Feature view ID' })
  @ApiQuery({ name: 'hardDelete', required: false, type: Boolean })
  @ApiResponse({ status: 204, description: 'Feature view deleted successfully' })
  @ApiResponse({ status: 404, description: 'Feature view not found' })
  async deleteFeatureView(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('hardDelete', new DefaultValuePipe(false), ParseIntPipe) hardDelete: boolean
  ) {
    return this.featureStoreService.deleteFeatureView(id, hardDelete);
  }

  // ==================== ONLINE/BATCH SERVING ENDPOINTS ====================

  @Post('features/online')
  @ApiOperation({ summary: 'Get online features for a single entity' })
  @ApiResponse({ status: 200, description: 'Feature values for the entity' })
  @ApiResponse({ status: 400, description: 'Invalid request or online serving not enabled' })
  async getOnlineFeatures(@Body() dto: OnlineFeatureRequestDto) {
    return this.featureStoreService.getOnlineFeatures(dto);
  }

  @Post('features/batch')
  @ApiOperation({ summary: 'Get batch features for multiple entities' })
  @ApiResponse({ status: 200, description: 'Feature values for all entities' })
  @ApiResponse({ status: 400, description: 'Invalid request or offline serving not enabled' })
  async getBatchFeatures(@Body() dto: BatchFeatureRequestDto) {
    return this.featureStoreService.getBatchFeatures(dto);
  }

  // ==================== FEATURE INGESTION ENDPOINTS ====================

  @Post('features/ingest')
  @ApiOperation({ summary: 'Ingest a single feature value' })
  @ApiResponse({ status: 201, description: 'Feature value ingested successfully' })
  async ingestFeature(@Body() dto: FeatureIngestionDto) {
    return this.featureStoreService.ingestFeature(dto);
  }

  @Post('features/ingest/bulk')
  @ApiOperation({ summary: 'Bulk ingest feature values' })
  @ApiResponse({ status: 200, description: 'Bulk ingestion results' })
  async bulkIngestFeatures(@Body() dto: BulkFeatureIngestionDto) {
    return this.featureStoreService.bulkIngestFeatures(dto);
  }

  // ==================== TRANSFORMATION ENDPOINTS ====================

  @Post('transformations')
  @ApiOperation({ summary: 'Create a new feature transformation' })
  @ApiResponse({ status: 201, description: 'Transformation created successfully' })
  async createTransformation(@Body() dto: CreateTransformationDto) {
    return this.featureStoreService.createTransformation(dto);
  }

  @Get('transformations')
  @ApiOperation({ summary: 'List transformations' })
  @ApiQuery({ name: 'outputFeatureId', required: false })
  @ApiQuery({ name: 'type', required: false, enum: ['sql', 'python', 'javascript', 'template', 'aggregation', 'embedding', 'custom'] })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'active', 'deprecated', 'archived', 'failed'] })
  @ApiResponse({ status: 200, description: 'List of transformations' })
  async listTransformations(
    @Query('outputFeatureId') outputFeatureId?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
  ) {
    return this.featureStoreService.listTransformations({
      outputFeatureId,
      type: type as any,
      status: status as any,
    });
  }

  @Get('transformations/:id')
  @ApiOperation({ summary: 'Get a transformation by ID' })
  @ApiParam({ name: 'id', description: 'Transformation ID' })
  @ApiResponse({ status: 200, description: 'Transformation details' })
  @ApiResponse({ status: 404, description: 'Transformation not found' })
  async getTransformation(@Param('id', ParseUUIDPipe) id: string) {
    return this.featureStoreService.getTransformation(id);
  }

  @Post('transformations/:id/execute')
  @ApiOperation({ summary: 'Execute a transformation' })
  @ApiParam({ name: 'id', description: 'Transformation ID' })
  @ApiResponse({ status: 200, description: 'Execution result' })
  @ApiResponse({ status: 400, description: 'Transformation not active or execution failed' })
  async executeTransformation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { parameters?: Record<string, any>; triggeredBy?: string }
  ) {
    return this.featureStoreService.executeTransformation(id, body.parameters, body.triggeredBy || 'api');
  }

  @Put('transformations/:id')
  @ApiOperation({ summary: 'Update a transformation' })
  @ApiParam({ name: 'id', description: 'Transformation ID' })
  @ApiResponse({ status: 200, description: 'Transformation updated successfully' })
  @ApiResponse({ status: 404, description: 'Transformation not found' })
  async updateTransformation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTransformationDto
  ) {
    return this.featureStoreService.updateTransformation(id, dto);
  }
}