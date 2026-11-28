import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UploadedFile,
  UseInterceptors,
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { IntelligentDocumentProcessorService } from './services/intelligent-document-processor.service';
import {
  IDPProcessingRequest,
  IDPBatchRequest,
  IDPExtractionResult,
  IDPValidationRequest,
  IDPSearchRequest,
  IDPAnalytics,
  DocumentClassification,
  ProcessingPipeline,
  ProcessingStage,
  ValidationRule,
} from './entities/intelligent-document-processing.entity';
import * as __decoratedTypes0 from './entities/intelligent-document-processing.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrganizationRole } from '../iam/enums/organization-role.enum';

@ApiTags('Intelligent Document Processing')
@ApiBearerAuth()
// Keep the advanced processor separate from the legacy IDP document/model
// API so Nest never registers two handlers for the same method and path.
@Controller('api/v1/private/idp/intelligent')
@UseGuards(JwtAuthGuard, RolesGuard)
export class IntelligentIDPController {
  constructor(private readonly idpService: IntelligentDocumentProcessorService) {}

  // ==================== DOCUMENT PROCESSING ====================

  @Post('process')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Process a document with intelligent document processing' })
  @ApiResponse({ status: 201, description: 'Document queued for processing' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        document_classification: { type: 'string', enum: Object.values(DocumentClassification) },
        processing_pipeline: { type: 'string', enum: Object.values(ProcessingPipeline) },
        auto_validate: { type: 'boolean' },
        auto_enrich: { type: 'boolean' },
        require_human_review: { type: 'boolean' },
        review_priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
        review_deadline_hours: { type: 'number' },
        metadata: { type: 'object' },
        tags: { type: 'array', items: { type: 'string' } },
      },
    },
  })
  async processDocument(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any,
    @Request() req: any,
  ) {
    const request: IDPProcessingRequest = {
      organization_id: req.user.organization_id,
      file_buffer: file?.buffer,
      file_base64: body.file_base64,
      filename: file?.originalname || body.filename,
      mime_type: file?.mimetype || body.mime_type,
      document_classification: body.document_classification,
      processing_pipeline: body.processing_pipeline,
      auto_validate: body.auto_validate !== 'false',
      auto_enrich: body.auto_enrich !== 'false',
      require_human_review: body.require_human_review === 'true',
      review_priority: body.review_priority,
      review_deadline_hours: body.review_deadline_hours ? parseInt(body.review_deadline_hours) : undefined,
      metadata: body.metadata ? JSON.parse(body.metadata) : { user_id: req.user.id },
      tags: body.tags ? JSON.parse(body.tags) : [],
    };

    return this.idpService.processDocument(request);
  }

  @Post('process/base64')
  @ApiOperation({ summary: 'Process a document from base64 encoded content' })
  @ApiResponse({ status: 201, description: 'Document queued for processing' })
  async processDocumentBase64(
    @Body() body: __decoratedTypes0.IDPProcessingRequest,
    @Request() req: any,
  ) {
    body.organization_id = req.user.organization_id;
    body.metadata = { ...body.metadata, user_id: req.user.id };
    return this.idpService.processDocument(body);
  }

  @Post('process/batch')
  @ApiOperation({ summary: 'Process multiple documents in batch' })
  @ApiResponse({ status: 201, description: 'Batch queued for processing' })
  async processBatch(
    @Body() body: __decoratedTypes0.IDPBatchRequest,
    @Request() req: any,
  ) {
    body.organization_id = req.user.organization_id;
    return this.idpService.processBatch(body);
  }

  @Post('process/url')
  @ApiOperation({ summary: 'Process a document from a source document ID' })
  @ApiResponse({ status: 201, description: 'Document queued for processing' })
  async processFromSource(
    @Body() body: { source_document_id: string; document_classification?: DocumentClassification; processing_pipeline?: ProcessingPipeline },
    @Request() req: any,
  ) {
    const request: IDPProcessingRequest = {
      organization_id: req.user.organization_id,
      source_document_id: body.source_document_id,
      document_classification: body.document_classification,
      processing_pipeline: body.processing_pipeline,
      metadata: { user_id: req.user.id },
    };
    return this.idpService.processDocument(request);
  }

  // ==================== DOCUMENT RETRIEVAL ====================

  @Get('documents')
  @ApiOperation({ summary: 'List documents with filters' })
  @ApiResponse({ status: 200, description: 'Paginated list of documents' })
  @ApiQuery({ name: 'document_classification', required: false, enum: DocumentClassification })
  @ApiQuery({ name: 'status', required: false, enum: ProcessingStage })
  @ApiQuery({ name: 'validation_status', required: false })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  @ApiQuery({ name: 'tags', required: false })
  @ApiQuery({ name: 'min_confidence', required: false, type: Number })
  @ApiQuery({ name: 'max_confidence', required: false, type: Number })
  @ApiQuery({ name: 'has_human_review', required: false, type: Boolean })
  @ApiQuery({ name: 'reviewer_id', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sort_by', required: false })
  @ApiQuery({ name: 'sort_order', required: false, enum: ['asc', 'desc'] })
  async listDocuments(
    @Query() query: any,
    @Request() req: any,
  ) {
    const options = {
      document_classification: query.document_classification,
      status: query.status,
      validation_status: query.validation_status,
      date_from: query.date_from ? new Date(query.date_from) : undefined,
      date_to: query.date_to ? new Date(query.date_to) : undefined,
      tags: query.tags ? JSON.parse(query.tags) : undefined,
      min_confidence: query.min_confidence ? parseFloat(query.min_confidence) : undefined,
      max_confidence: query.max_confidence ? parseFloat(query.max_confidence) : undefined,
      has_human_review: query.has_human_review === 'true',
      reviewer_id: query.reviewer_id,
      page: query.page ? parseInt(query.page) : 1,
      limit: query.limit ? parseInt(query.limit) : 20,
      sort_by: query.sort_by || 'created_at',
      sort_order: query.sort_order || 'DESC',
    };

    return this.idpService.listDocuments(req.user.organization_id, options);
  }

  @Get('documents/search')
  @ApiOperation({ summary: 'Search documents with advanced query' })
  @ApiResponse({ status: 200, description: 'Search results' })
  async searchDocuments(
    @Query() query: __decoratedTypes0.IDPSearchRequest,
    @Request() req: any,
  ) {
    query.organization_id = req.user.organization_id;
    return this.idpService.searchDocuments(query);
  }

  @Get('documents/:documentId')
  @ApiOperation({ summary: 'Get document by ID' })
  @ApiResponse({ status: 200, description: 'Document details' })
  @ApiResponse({ status: 404, description: 'Document not found' })
  async getDocument(
    @Param('documentId') documentId: string,
    @Request() req: any,
  ) {
    return this.idpService.getDocument(req.user.organization_id, documentId);
  }

  @Get('documents/:documentId/result')
  @ApiOperation({ summary: 'Get extraction result for a completed document' })
  @ApiResponse({ status: 200, description: 'Extraction result' })
  @ApiResponse({ status: 400, description: 'Document processing not completed' })
  @ApiResponse({ status: 404, description: 'Document not found' })
  async getExtractionResult(
    @Param('documentId') documentId: string,
    @Request() req: any,
  ): Promise<IDPExtractionResult> {
    return this.idpService.getExtractionResult(req.user.organization_id, documentId);
  }

  @Get('documents/:documentId/export/:format')
  @ApiOperation({ summary: 'Export document in specific format' })
  @ApiResponse({ status: 200, description: 'Exported document' })
  @ApiQuery({ name: 'format', enum: ['json', 'xml', 'csv', 'excel'] })
  async exportDocument(
    @Param('documentId') documentId: string,
    @Param('format') format: 'json' | 'xml' | 'csv' | 'excel',
    @Request() req: any,
  ) {
    const document = await this.idpService.getDocument(req.user.organization_id, documentId);
    const exports = document.export_formats;

    if (!exports || !exports[format]) {
      throw new BadRequestException(`Export format ${format} not available`);
    }

    return {
      format,
      content: exports[format],
      filename: `${document.original_filename.replace(/\.[^/.]+$/, '')}.${format}`,
    };
  }

  // ==================== VALIDATION ====================

  @Post('documents/:documentId/validate')
  @ApiOperation({ summary: 'Validate a document (human review or automated)' })
  @ApiResponse({ status: 200, description: 'Document validated' })
  async validateDocument(
    @Param('documentId') documentId: string,
    @Body() body: __decoratedTypes0.IDPValidationRequest,
    @Request() req: any,
  ) {
    body.document_id = documentId;
    body.organization_id = req.user.organization_id;
    body.validated_by = req.user.id;
    return this.idpService.validateDocument(body);
  }

  @Post('documents/:documentId/review/start')
  @ApiOperation({ summary: 'Start human review for a document' })
  @ApiResponse({ status: 200, description: 'Review started' })
  async startReview(
    @Param('documentId') documentId: string,
    @Request() req: any,
  ) {
    return this.idpService.startHumanReview(req.user.organization_id, documentId, req.user.id);
  }

  @Post('documents/:documentId/review/complete')
  @ApiOperation({ summary: 'Complete human review with annotations' })
  @ApiResponse({ status: 200, description: 'Review completed' })
  async completeReview(
    @Param('documentId') documentId: string,
    @Body() body: {
      annotations: Array<{
        field_path: string;
        type: 'correction' | 'confirmation' | 'comment' | 'flag';
        original_value: any;
        corrected_value: any;
        comment?: string;
      }>;
    },
    @Request() req: any,
  ) {
    return this.idpService.completeHumanReview(
      req.user.organization_id,
      documentId,
      req.user.id,
      body.annotations,
    );
  }

  // ==================== CLASSIFICATION ====================

  @Post('classify')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Classify a document without full processing' })
  @ApiResponse({ status: 200, description: 'Classification result' })
  async classifyDocument(
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('File is required');
    }
    return this.idpService.classifyDocument(file.buffer, file.mimetype);
  }

  // ==================== ANALYTICS ====================

  @Get('analytics')
  @ApiOperation({ summary: 'Get IDP analytics for organization' })
  @ApiResponse({ status: 200, description: 'Analytics data' })
  async getAnalytics(@Request() req: any): Promise<IDPAnalytics> {
    return this.idpService.getAnalytics(req.user.organization_id);
  }

  @Get('analytics/pipeline-performance')
  @ApiOperation({ summary: 'Get pipeline performance metrics' })
  @ApiResponse({ status: 200, description: 'Pipeline performance' })
  async getPipelinePerformance(@Request() req: any) {
    const analytics = await this.idpService.getAnalytics(req.user.organization_id);
    return analytics.pipeline_performance;
  }

  @Get('analytics/classification-accuracy')
  @ApiOperation({ summary: 'Get classification accuracy metrics' })
  @ApiResponse({ status: 200, description: 'Classification accuracy' })
  async getClassificationAccuracy(@Request() req: any) {
    const analytics = await this.idpService.getAnalytics(req.user.organization_id);
    return {
      classification_accuracy: analytics.classification_accuracy,
      extraction_accuracy_by_field: analytics.extraction_accuracy_by_field,
    };
  }

  // ==================== ADMIN ENDPOINTS ====================

  @Get('admin/queue/status')
  @Roles(OrganizationRole.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Get processing queue status (platform admin)' })
  @ApiResponse({ status: 200, description: 'Queue status' })
  async getQueueStatus() {
    return this.idpService.getQueueStatus();
  }

  @Post('admin/queue/retry-failed')
  @Roles(OrganizationRole.PLATFORM_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Manually retry failed documents (platform admin)' })
  @ApiResponse({ status: 200, description: 'Retry initiated' })
  async retryFailed() {
    const retried = await this.idpService.retryFailedDocuments();
    return { message: 'Failed documents requeued', retried };
  }
}
