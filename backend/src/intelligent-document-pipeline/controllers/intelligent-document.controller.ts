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
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { IntelligentDocumentService } from '../services/intelligent-document.service';
import {
  CreateDocumentDto,
  ProcessDocumentDto,
  ExtractionFieldDto,
  ValidationRuleDto,
  AnnotationDto,
  CreatePipelineDto,
  BatchProcessingDto,
  DocumentQueryDto,
  ModelTrainingDto,
} from '../dto/intelligent-document.dto';

@ApiTags('Intelligent Document Pipeline')
@ApiBearerAuth()
@Controller('intelligent-documents')
export class IntelligentDocumentController {
  constructor(private readonly idpService: IntelligentDocumentService) {}

  // ==================== DOCUMENT ENDPOINTS ====================

  @Post()
  @ApiOperation({ summary: 'Create a new document' })
  @ApiResponse({ status: 201, description: 'Document created successfully' })
  async createDocument(@Body() dto: CreateDocumentDto) {
    return this.idpService.createDocument(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List documents' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'type', required: false, enum: ['invoice', 'purchase_order', 'contract', 'receipt', 'shipping_document', 'customs_document', 'certificate', 'identity_document', 'financial_statement', 'legal_document', 'technical_spec', 'email', 'report', 'form', 'custom'] })
  @ApiQuery({ name: 'status', required: false, enum: ['uploaded', 'queued', 'processing', 'classified', 'extracted', 'validated', 'enriched', 'completed', 'failed', 'archived', 'requires_review'] })
  @ApiQuery({ name: 'source', required: false })
  @ApiQuery({ name: 'correlationId', required: false })
  @ApiQuery({ name: 'from', required: false, type: String })
  @ApiQuery({ name: 'to', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of documents' })
  async listDocuments(
    @Query('search') search?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('source') source?: string,
    @Query('correlationId') correlationId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
  ) {
    return this.idpService.listDocuments({ search, type: type as any, status: status as any, source, correlationId, from: from ? new Date(from) : undefined, to: to ? new Date(to) : undefined, limit, offset });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a document by ID' })
  @ApiParam({ name: 'id', description: 'Document ID' })
  @ApiResponse({ status: 200, description: 'Document details with all processing stages' })
  async getDocument(@Param('id', ParseUUIDPipe) id: string) {
    return this.idpService.getDocument(id);
  }

  @Post(':id/process')
  @ApiOperation({ summary: 'Process a document through the pipeline' })
  @ApiParam({ name: 'id', description: 'Document ID' })
  @ApiResponse({ status: 200, description: 'Processing started' })
  async processDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProcessDocumentDto
  ) {
    return this.idpService.processDocument({ ...dto, documentId: id });
  }

  // ==================== ANNOTATION ENDPOINTS ====================

  @Post(':id/annotations')
  @ApiOperation({ summary: 'Add an annotation to a document' })
  @ApiParam({ name: 'id', description: 'Document ID' })
  @ApiResponse({ status: 201, description: 'Annotation added' })
  async addAnnotation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Omit<AnnotationDto, 'documentId'>,
    @Req() req: any
  ) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    const userName = req.user?.name || req.headers['x-user-name'] || 'Anonymous';
    return this.idpService.addAnnotation({ ...dto, documentId: id }, userId, userName);
  }

  @Get(':id/annotations')
  @ApiOperation({ summary: 'Get annotations for a document' })
  @ApiParam({ name: 'id', description: 'Document ID' })
  @ApiResponse({ status: 200, description: 'List of annotations' })
  async getAnnotations(@Param('id', ParseUUIDPipe) id: string) {
    return this.idpService.getAnnotations(id);
  }

  // ==================== VERSION ENDPOINTS ====================

  @Post(':id/versions')
  @ApiOperation({ summary: 'Create a document version' })
  @ApiParam({ name: 'id', description: 'Document ID' })
  @ApiResponse({ status: 201, description: 'Version created' })
  async createVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { changeDescription: string },
    @Req() req: any
  ) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    const userName = req.user?.name || req.headers['x-user-name'] || 'Anonymous';
    return this.idpService.createVersion(id, userId, userName, body.changeDescription);
  }

  @Get(':id/versions')
  @ApiOperation({ summary: 'Get document versions' })
  @ApiParam({ name: 'id', description: 'Document ID' })
  @ApiResponse({ status: 200, description: 'List of versions' })
  async getVersions(@Param('id', ParseUUIDPipe) id: string) {
    return this.idpService.getVersions(id);
  }

  // ==================== PIPELINE ENDPOINTS ====================

  @Post('pipelines')
  @ApiOperation({ summary: 'Create a processing pipeline' })
  @ApiResponse({ status: 201, description: 'Pipeline created successfully' })
  async createPipeline(@Body() dto: CreatePipelineDto) {
    return this.idpService.createPipeline(dto);
  }

  @Get('pipelines')
  @ApiOperation({ summary: 'List processing pipelines' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'documentType', required: false })
  @ApiResponse({ status: 200, description: 'List of pipelines' })
  async listPipelines(
    @Query('status') status?: string,
    @Query('documentType') documentType?: string,
  ) {
    return this.idpService.listPipelines({ status, documentType: documentType as any });
  }

  @Get('pipelines/:id')
  @ApiOperation({ summary: 'Get a pipeline by ID' })
  @ApiParam({ name: 'id', description: 'Pipeline ID' })
  @ApiResponse({ status: 200, description: 'Pipeline details' })
  async getPipeline(@Param('id', ParseUUIDPipe) id: string) {
    return this.idpService.getPipeline(id);
  }

  // ==================== BATCH PROCESSING ====================

  @Post('batches')
  @ApiOperation({ summary: 'Process a batch of documents' })
  @ApiResponse({ status: 201, description: 'Batch processing started' })
  async processBatch(@Body() dto: BatchProcessingDto) {
    return this.idpService.processBatch(dto);
  }

  @Get('batches/:id')
  @ApiOperation({ summary: 'Get batch status' })
  @ApiParam({ name: 'id', description: 'Batch ID' })
  @ApiResponse({ status: 200, description: 'Batch status and statistics' })
  async getBatch(@Param('id', ParseUUIDPipe) id: string) {
    // Would need repository method
    return { message: 'Batch details endpoint - implement with batch repository' };
  }

  // ==================== MODEL ENDPOINTS ====================

  @Post('models')
  @ApiOperation({ summary: 'Create and train an extraction model' })
  @ApiResponse({ status: 201, description: 'Model created and training started' })
  async createModel(@Body() dto: ModelTrainingDto) {
    return this.idpService.createExtractionModel(dto);
  }

  @Get('models')
  @ApiOperation({ summary: 'List extraction models' })
  @ApiQuery({ name: 'documentType', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, description: 'List of models' })
  async listModels(
    @Query('documentType') documentType?: string,
    @Query('status') status?: string,
  ) {
    // Would need repository method
    return [];
  }

  @Get('models/:id')
  @ApiOperation({ summary: 'Get model details' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  @ApiResponse({ status: 200, description: 'Model details with performance metrics' })
  async getModel(@Param('id', ParseUUIDPipe) id: string) {
    // Would need repository method
    return { message: 'Model details endpoint - implement with model repository' };
  }
}