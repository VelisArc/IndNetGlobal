import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { IDPService } from './idp.service';
import {
  IDPDocument,
  DocumentType,
  ProcessingStatus,
  ExtractionMethod,
  ValidationStatus,
  IDPProcessingRequest,
  IDPBatchRequest,
  IDPValidationRequest,
} from './entities/document-processing.entity';
import * as __decoratedTypes0 from './entities/document-processing.entity';
import {
  IDPModel,
  ModelType,
  ModelFramework,
  ModelStatus,
  ModelCreateRequest,
  ModelTrainingRequest,
  ModelInferenceRequest,
} from './entities/model.entity';
import * as __decoratedTypes1 from './entities/model.entity';
import {
  IDPDataset,
  DatasetType,
  DatasetStatus,
  DatasetCreateRequest,
} from './entities/dataset.entity';
import * as __decoratedTypes2 from './entities/dataset.entity';

@ApiTags('IDP (Intelligent Document Processing)')
@Controller('api/v1/private/idp')
export class IDPController {
  constructor(private readonly idpService: IDPService) {}

  // ============================================================
  // Document Processing
  // ============================================================

  @Post('documents/process')
  @ApiOperation({ summary: 'Process a document' })
  @ApiResponse({ status: 201, description: 'Document queued for processing' })
  async processDocument(@Body() request: __decoratedTypes0.IDPProcessingRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.source_document_id) throw new BadRequestException('source_document_id is required');
    if (!request.document_type) throw new BadRequestException('document_type is required');
    return this.idpService.processDocument(request);
  }

  @Post('documents/batch')
  @ApiOperation({ summary: 'Process multiple documents' })
  @ApiResponse({ status: 201, description: 'Documents queued for processing' })
  async processBatch(@Body() request: __decoratedTypes0.IDPBatchRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.items || request.items.length === 0) throw new BadRequestException('items is required');
    return this.idpService.processBatch(request);
  }

  @Get('documents')
  @ApiOperation({ summary: 'List processed documents' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'document_type', required: false, enum: DocumentType })
  @ApiQuery({ name: 'status', required: false, enum: ProcessingStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listDocuments(
    @Query('organization_id') organizationId: string,
    @Query('document_type') documentType?: DocumentType,
    @Query('status') status?: ProcessingStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.idpService.listDocuments(organizationId, { document_type: documentType, status, page, limit });
  }

  @Get('documents/:id')
  @ApiOperation({ summary: 'Get document processing details' })
  @ApiParam({ name: 'id', description: 'Document ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getDocument(
    @Param('id') documentId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.idpService.getDocument(organizationId, documentId);
  }

  @Get('documents/:id/result')
  @ApiOperation({ summary: 'Get extraction results' })
  @ApiParam({ name: 'id', description: 'Document ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getExtractionResult(
    @Param('id') documentId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.idpService.getExtractionResult(organizationId, documentId);
  }

  @Post('documents/:id/validate')
  @ApiOperation({ summary: 'Validate extraction results' })
  @ApiParam({ name: 'id', description: 'Document ID' })
  async validateDocument(
    @Param('id') documentId: string,
    @Body() body: __decoratedTypes0.IDPValidationRequest,
  ) {
    if (!body.validated_by) throw new BadRequestException('validated_by is required');
    if (!body.validation_results) throw new BadRequestException('validation_results is required');
    body.document_id = documentId;
    return this.idpService.validateDocument(body);
  }

  @Get('documents/stats')
  @ApiOperation({ summary: 'Get processing statistics' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getProcessingStats(@Query('organization_id') organizationId: string) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.idpService.getProcessingStats(organizationId);
  }

  // ============================================================
  // Model Management
  // ============================================================

  @Post('models')
  @ApiOperation({ summary: 'Create a custom IDP model' })
  @ApiResponse({ status: 201, description: 'Model created' })
  async createModel(
    @Body() request: __decoratedTypes1.ModelCreateRequest,
    @Request() req: any,
  ) {
    if (!request.name) throw new BadRequestException('name is required');
    if (!request.type) throw new BadRequestException('type is required');
    if (!request.training_config) throw new BadRequestException('training_config is required');
    if (!request.dataset_config) throw new BadRequestException('dataset_config is required');
    return this.idpService.createModel({
      ...request,
      organization_id: req.user.organization_id,
      created_by: req.user.id,
    });
  }

  @Post('models/:id/train')
  @ApiOperation({ summary: 'Train a model' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  async trainModel(
    @Param('id') modelId: string,
    @Body() body: __decoratedTypes1.ModelTrainingRequest,
    @Request() req: any,
  ) {
    body.model_id = modelId;
    return this.idpService.trainModel(req.user.organization_id, body);
  }

  @Post('models/:id/infer')
  @ApiOperation({ summary: 'Run inference with a model' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  async runInference(
    @Param('id') modelId: string,
    @Body() body: __decoratedTypes1.ModelInferenceRequest,
    @Request() req: any,
  ) {
    body.model_id = modelId;
    if (!body.inputs || body.inputs.length === 0) throw new BadRequestException('inputs is required');
    return this.idpService.runInference(req.user.organization_id, body);
  }

  @Get('models')
  @ApiOperation({ summary: 'List models' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: ModelType })
  @ApiQuery({ name: 'status', required: false, enum: ModelStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listModels(
    @Query('organization_id') organizationId: string,
    @Query('type') type?: ModelType,
    @Query('status') status?: ModelStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.idpService.listModels(organizationId, { type, status, page, limit });
  }

  @Get('models/:id')
  @ApiOperation({ summary: 'Get model details' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getModel(
    @Param('id') modelId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.idpService.getModel(organizationId, modelId);
  }

  // ============================================================
  // Dataset Management
  // ============================================================

  @Post('datasets')
  @ApiOperation({ summary: 'Create a dataset' })
  @ApiResponse({ status: 201, description: 'Dataset created' })
  async createDataset(
    @Body() request: __decoratedTypes2.DatasetCreateRequest,
    @Request() req: any,
  ) {
    if (!request.name) throw new BadRequestException('name is required');
    if (!request.type) throw new BadRequestException('type is required');
    return this.idpService.createDataset({
      ...request,
      organization_id: req.user.organization_id,
      created_by: req.user.id,
    });
  }

  @Get('datasets')
  @ApiOperation({ summary: 'List datasets' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'type', required: false, enum: DatasetType })
  @ApiQuery({ name: 'status', required: false, enum: DatasetStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listDatasets(
    @Query('organization_id') organizationId: string,
    @Query('type') type?: DatasetType,
    @Query('status') status?: DatasetStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.idpService.listDatasets(organizationId, { type, status, page, limit });
  }

  @Get('datasets/:id')
  @ApiOperation({ summary: 'Get dataset details' })
  @ApiParam({ name: 'id', description: 'Dataset ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getDataset(
    @Param('id') datasetId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.idpService.getDataset(organizationId, datasetId);
  }

  // ============================================================
  // Health Check
  // ============================================================

  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  async healthCheck() {
    return {
      status: 'ok',
      module: 'idp',
      timestamp: new Date().toISOString(),
      services: {
        document_processing: 'available',
        models: 'available',
        datasets: 'available',
        ocr: 'available',
        layoutlm: 'available',
        form_recognizer: 'available',
        textract: 'available',
        document_ai: 'available',
      },
    };
  }
}
