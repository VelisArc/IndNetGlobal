import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
  UseInterceptors,
  UploadedFile,
  UploadedFiles,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { DocumentIntelligenceService } from './document-intelligence.service';
import { Document } from './entities/document-processing.entity';
import {
  DocumentType,
  DocumentCategory,
  ProcessingStatus,
  DocumentSource,
} from './entities/document-processing.entity';
import type {
  ProcessingConfig,
  DocumentSearchQuery,
  DocumentSearchResult,
  DocumentTemplate,
} from './entities/document-processing.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Document Intelligence')
@ApiBearerAuth()
@Controller('api/v1/private/document-intelligence')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DocumentIntelligenceController {
  constructor(private readonly documentIntelligenceService: DocumentIntelligenceService) {}

  // ==================== DOCUMENT UPLOAD ====================

  @Post('documents/upload')
  @Roles('owner', 'admin', 'member')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a single document for processing' })
  @ApiResponse({ status: 201, type: Document })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        type: { type: 'string', enum: Object.values(DocumentType) },
        category: { type: 'string', enum: Object.values(DocumentCategory) },
        source: { type: 'string', enum: Object.values(DocumentSource) },
        external_id: { type: 'string' },
        templateId: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
      },
    },
  })
  async uploadDocument(
    @Req() req: any,
    @CurrentUser() user: User,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: {
      type?: DocumentType;
      category?: DocumentCategory;
      source?: DocumentSource;
      externalId?: string;
      templateId?: string;
      tags?: string;
    },
  ): Promise<Document> {
    const tags = body.tags ? JSON.parse(body.tags) : [];
    return this.documentIntelligenceService.uploadDocument(req.orgId, user.id, file, {
      type: body.type,
      category: body.category,
      source: body.source,
      externalId: body.externalId,
      templateId: body.templateId,
      tags,
    });
  }

  @Post('documents/upload/batch')
  @Roles('owner', 'admin', 'member')
  @UseInterceptors(FilesInterceptor('files', 50))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload multiple documents for batch processing' })
  @ApiResponse({ status: 201, description: 'Batch upload result' })
  async uploadDocumentsBatch(
    @Req() req: any,
    @CurrentUser() user: User,
    @UploadedFiles() files: Express.Multer.File[],
    @Body() body: {
      type?: DocumentType;
      category?: DocumentCategory;
      source?: DocumentSource;
      tags?: string;
    },
  ) {
    const tags = body.tags ? JSON.parse(body.tags) : [];
    return this.documentIntelligenceService.uploadDocumentsBatch(req.orgId, user.id, files, {
      type: body.type,
      category: body.category,
      source: body.source,
      tags,
    });
  }

  // ==================== DOCUMENT QUERIES ====================

  @Get('documents')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List documents' })
  @ApiQuery({ name: 'type', required: false, enum: Object.values(DocumentType) })
  @ApiQuery({ name: 'category', required: false, enum: Object.values(DocumentCategory) })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(ProcessingStatus) })
  @ApiQuery({ name: 'source', required: false, enum: Object.values(DocumentSource) })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'tags', required: false, type: String })
  @ApiQuery({ name: 'dateFrom', required: false, type: String })
  @ApiQuery({ name: 'dateTo', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, enum: ['created_at', 'updated_at', 'processed_at', 'filename'] })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'] })
  async getDocuments(
    @Req() req: any,
    @CurrentUser() user: User,
    @Query('type') type?: DocumentType,
    @Query('category') category?: DocumentCategory,
    @Query('status') status?: ProcessingStatus,
    @Query('source') source?: DocumentSource,
    @Query('search') search?: string,
    @Query('tags') tags?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('sortBy') sortBy?: 'created_at' | 'updated_at' | 'processed_at' | 'filename',
    @Query('sortOrder') sortOrder?: 'ASC' | 'DESC',
  ) {
    return this.documentIntelligenceService.getDocuments(req.orgId, user.id, {
      type,
      category,
      status,
      source,
      search,
      tags: tags ? JSON.parse(tags) : undefined,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
      page,
      limit,
      sortBy,
      sortOrder,
    });
  }

  @Get('documents/search')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Search documents with advanced query' })
  @ApiResponse({ status: 200, description: 'Search results with facets' })
  async searchDocuments(
    @Req() req: any,
    @CurrentUser() user: User,
    @Query() query: DocumentSearchQuery,
  ): Promise<DocumentSearchResult> {
    return this.documentIntelligenceService.searchDocuments(req.orgId, user.id, query);
  }

  @Get('documents/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a document by ID' })
  @ApiResponse({ status: 200, type: Document })
  async getDocument(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Document> {
    return this.documentIntelligenceService.getDocumentById(req.orgId, id, user.id);
  }

  @Get('documents/:id/download')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Download a document' })
  @ApiResponse({ status: 200, description: 'Document file' })
  async downloadDocument(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const result = await this.documentIntelligenceService.downloadDocument(req.orgId, id, user.id);
    // In a real implementation, this would return a file stream
    return { message: 'File download initiated', filename: result.filename, size: result.buffer.length };
  }

  @Put('documents/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update document metadata' })
  @ApiResponse({ status: 200, type: Document })
  async updateDocument(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Document>,
  ): Promise<Document> {
    return this.documentIntelligenceService.updateDocument(req.orgId, id, user.id, body);
  }

  @Delete('documents/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a document' })
  async deleteDocument(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.documentIntelligenceService.deleteDocument(req.orgId, id, user.id);
  }

  @Post('documents/:id/reprocess')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Reprocess a document' })
  @ApiResponse({ status: 200, type: Document })
  async reprocessDocument(
    @Req() req: any,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { force?: boolean; config?: Partial<ProcessingConfig> } = {},
  ): Promise<Document> {
    return this.documentIntelligenceService.reprocessDocument(req.orgId, id, user.id, body);
  }

  // ==================== TEMPLATE MANAGEMENT ====================

  @Post('templates')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a document processing template' })
  @ApiResponse({ status: 201, description: 'Created document processing template' })
  async createTemplate(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      description?: string;
      documentType: DocumentType;
      category: DocumentCategory;
      ocrConfig?: any;
      extractionConfig?: any;
      validationRules?: any[];
      classificationConfig?: any;
      isDefault?: boolean;
    },
  ): Promise<DocumentTemplate> {
    return this.documentIntelligenceService.createTemplate(req.orgId, user.id, body);
  }

  @Get('templates')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List document processing templates' })
  @ApiResponse({ status: 200, description: 'List of templates' })
  async getTemplates(
    @Req() req: any,
    @CurrentUser() user: User,
  ): Promise<DocumentTemplate[]> {
    return this.documentIntelligenceService.getTemplates(req.orgId, user.id);
  }

  // ==================== WORKFLOW MANAGEMENT ====================

  @Post('workflows')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a document workflow' })
  @ApiResponse({ status: 201, description: 'Created workflow' })
  async createWorkflow(
    @Req() req: any,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      description?: string;
      trigger: any;
      steps: any[];
    },
  ) {
    return this.documentIntelligenceService.createWorkflow(req.orgId, user.id, body);
  }

  @Get('workflows')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List document workflows' })
  @ApiResponse({ status: 200, description: 'List of workflows' })
  async getWorkflows(
    @Req() req: any,
    @CurrentUser() user: User,
  ) {
    return this.documentIntelligenceService.getWorkflows(req.orgId, user.id);
  }

  // ==================== UTILITY ENDPOINTS ====================

  @Get('document-types')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get available document types' })
  getDocumentTypes(): { value: DocumentType; label: string; category: DocumentCategory; description: string }[] {
    return [
      // Procurement
      { value: DocumentType.PURCHASE_ORDER, label: 'Purchase Order', category: DocumentCategory.PROCUREMENT, description: 'Purchase order documents' },
      { value: DocumentType.RFQ, label: 'Request for Quote (RFQ)', category: DocumentCategory.PROCUREMENT, description: 'Request for quotation documents' },
      { value: DocumentType.QUOTE, label: 'Quote/Quotation', category: DocumentCategory.PROCUREMENT, description: 'Supplier quotes and quotations' },
      { value: DocumentType.CATALOG, label: 'Product Catalog', category: DocumentCategory.PROCUREMENT, description: 'Product and service catalogs' },
      { value: DocumentType.PRODUCT_SPEC, label: 'Product Specification', category: DocumentCategory.PROCUREMENT, description: 'Technical product specifications' },

      // Logistics
      { value: DocumentType.DELIVERY_NOTE, label: 'Delivery Note', category: DocumentCategory.LOGISTICS, description: 'Delivery confirmation documents' },
      { value: DocumentType.PACKING_LIST, label: 'Packing List', category: DocumentCategory.LOGISTICS, description: 'Packing and shipping lists' },
      { value: DocumentType.BILL_OF_LADING, label: 'Bill of Lading', category: DocumentCategory.LOGISTICS, description: 'Shipping bills of lading' },
      { value: DocumentType.CUSTOMS_DECLARATION, label: 'Customs Declaration', category: DocumentCategory.LOGISTICS, description: 'Customs documentation' },
      { value: DocumentType.CERTIFICATE_OF_ORIGIN, label: 'Certificate of Origin', category: DocumentCategory.LOGISTICS, description: 'Country of origin certificates' },

      // Finance
      { value: DocumentType.INVOICE, label: 'Invoice', category: DocumentCategory.FINANCE, description: 'Supplier and customer invoices' },
      { value: DocumentType.CREDIT_NOTE, label: 'Credit Note', category: DocumentCategory.FINANCE, description: 'Credit memorandums' },
      { value: DocumentType.DEBIT_NOTE, label: 'Debit Note', category: DocumentCategory.FINANCE, description: 'Debit memorandums' },
      { value: DocumentType.RECEIPT, label: 'Receipt', category: DocumentCategory.FINANCE, description: 'Payment receipts' },
      { value: DocumentType.PAYMENT_ADVICE, label: 'Payment Advice', category: DocumentCategory.FINANCE, description: 'Payment notifications' },
      { value: DocumentType.FINANCIAL_STATEMENT, label: 'Financial Statement', category: DocumentCategory.FINANCE, description: 'Financial reports and statements' },
      { value: DocumentType.BANK_STATEMENT, label: 'Bank Statement', category: DocumentCategory.FINANCE, description: 'Bank account statements' },
      { value: DocumentType.EXPENSE_REPORT, label: 'Expense Report', category: DocumentCategory.FINANCE, description: 'Employee expense reports' },

      // Legal
      { value: DocumentType.CONTRACT, label: 'Contract', category: DocumentCategory.LEGAL, description: 'Legal contracts and agreements' },
      { value: DocumentType.NDA, label: 'Non-Disclosure Agreement', category: DocumentCategory.LEGAL, description: 'NDA documents' },
      { value: DocumentType.SLA, label: 'Service Level Agreement', category: DocumentCategory.LEGAL, description: 'SLA documents' },

      // Quality
      { value: DocumentType.QUALITY_CERTIFICATE, label: 'Quality Certificate', category: DocumentCategory.QUALITY, description: 'Quality assurance certificates' },
      { value: DocumentType.INSURANCE_CERTIFICATE, label: 'Insurance Certificate', category: DocumentCategory.QUALITY, description: 'Insurance documentation' },
      { value: DocumentType.MSDS, label: 'Material Safety Data Sheet', category: DocumentCategory.QUALITY, description: 'MSDS/SDS documents' },

      // Compliance
      { value: DocumentType.COMPLIANCE, label: 'Compliance Document', category: DocumentCategory.COMPLIANCE, description: 'Regulatory compliance documents' },
      { value: DocumentType.BUSINESS_LICENSE, label: 'Business License', category: DocumentCategory.COMPLIANCE, description: 'Business licenses and permits' },
      { value: DocumentType.TAX_CERTIFICATE, label: 'Tax Certificate', category: DocumentCategory.COMPLIANCE, description: 'Tax registration certificates' },

      // HR
      { value: DocumentType.IDENTITY, label: 'Identity Document', category: DocumentCategory.HR, description: 'Personal identity documents' },
      { value: DocumentType.TIMESHEET, label: 'Timesheet', category: DocumentCategory.HR, description: 'Employee timesheets' },

      // Custom
      { value: DocumentType.CUSTOM, label: 'Custom Document', category: DocumentCategory.CUSTOM, description: 'Custom document type' },
    ];
  }

  @Get('categories')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get document categories' })
  getCategories(): { value: DocumentCategory; label: string; description: string; types: DocumentType[] }[] {
    return [
      { value: DocumentCategory.PROCUREMENT, label: 'Procurement', description: 'Procurement and sourcing documents', types: [DocumentType.PURCHASE_ORDER, DocumentType.RFQ, DocumentType.QUOTE, DocumentType.CATALOG, DocumentType.PRODUCT_SPEC] },
      { value: DocumentCategory.LOGISTICS, label: 'Logistics', description: 'Shipping and logistics documents', types: [DocumentType.DELIVERY_NOTE, DocumentType.PACKING_LIST, DocumentType.BILL_OF_LADING, DocumentType.CUSTOMS_DECLARATION, DocumentType.CERTIFICATE_OF_ORIGIN] },
      { value: DocumentCategory.FINANCE, label: 'Finance', description: 'Financial and accounting documents', types: [DocumentType.INVOICE, DocumentType.CREDIT_NOTE, DocumentType.DEBIT_NOTE, DocumentType.RECEIPT, DocumentType.PAYMENT_ADVICE, DocumentType.FINANCIAL_STATEMENT, DocumentType.BANK_STATEMENT, DocumentType.EXPENSE_REPORT] },
      { value: DocumentCategory.LEGAL, label: 'Legal', description: 'Legal and contractual documents', types: [DocumentType.CONTRACT, DocumentType.NDA, DocumentType.SLA] },
      { value: DocumentCategory.QUALITY, label: 'Quality', description: 'Quality and safety documents', types: [DocumentType.QUALITY_CERTIFICATE, DocumentType.INSURANCE_CERTIFICATE, DocumentType.MSDS] },
      { value: DocumentCategory.COMPLIANCE, label: 'Compliance', description: 'Regulatory compliance documents', types: [DocumentType.COMPLIANCE, DocumentType.BUSINESS_LICENSE, DocumentType.TAX_CERTIFICATE] },
      { value: DocumentCategory.HR, label: 'Human Resources', description: 'HR and personnel documents', types: [DocumentType.IDENTITY, DocumentType.TIMESHEET] },
      { value: DocumentCategory.CUSTOM, label: 'Custom', description: 'Custom document categories', types: [DocumentType.CUSTOM] },
    ];
  }

  @Get('ocr-engines')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get available OCR engines' })
  getOCREngines(): { value: string; label: string; description: string; features: string[] }[] {
    return [
      { value: 'tesseract', label: 'Tesseract OCR', description: 'Open-source OCR engine', features: ['Free', 'Multi-language', 'Offline'] },
      { value: 'aws_textract', label: 'AWS Textract', description: 'Amazon Textract ML service', features: ['Tables', 'Forms', 'Key-value pairs', 'Signatures', 'High accuracy'] },
      { value: 'google_vision', label: 'Google Cloud Vision', description: 'Google Vision API', features: ['OCR', 'Document understanding', 'Handwriting', 'Multi-language'] },
      { value: 'azure_form_recognizer', label: 'Azure Form Recognizer', description: 'Microsoft Azure Form Recognizer', features: ['Custom models', 'Tables', 'Key-value pairs', 'Invoices', 'Receipts', 'ID documents'] },
      { value: 'abbyy', label: 'ABBYY FineReader', description: 'ABBYY OCR SDK', features: ['High accuracy', 'Layout retention', 'Multi-format', 'Enterprise-grade'] },
    ];
  }

  @Get('extraction-methods')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get available extraction methods' })
  getExtractionMethods(): { value: string; label: string; description: string; useCases: string[] }[] {
    return [
      { value: 'rule_based', label: 'Rule-Based', description: 'Regex and pattern-based extraction', useCases: ['Structured documents', 'Fixed formats', 'High precision needs'] },
      { value: 'ml_based', label: 'ML-Based', description: 'Machine learning model extraction', useCases: ['Variable layouts', 'Semi-structured', 'Medium volume'] },
      { value: 'llm_based', label: 'LLM-Based', description: 'Large language model extraction', useCases: ['Unstructured text', 'Complex reasoning', 'Natural language'] },
      { value: 'hybrid', label: 'Hybrid', description: 'Combined rule + ML + LLM approach', useCases: ['Production systems', 'High accuracy', 'Mixed document types'] },
      { value: 'template', label: 'Template-Based', description: 'Fixed template matching', useCases: ['Standard forms', 'Known layouts', 'High volume'] },
    ];
  }

  @Get('processing-statuses')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get document processing statuses' })
  getProcessingStatuses(): { value: ProcessingStatus; label: string; description: string }[] {
    return [
      { value: ProcessingStatus.PENDING, label: 'Pending', description: 'Waiting to be processed' },
      { value: ProcessingStatus.QUEUED, label: 'Queued', description: 'In processing queue' },
      { value: ProcessingStatus.PROCESSING, label: 'Processing', description: 'Currently being processed' },
      { value: ProcessingStatus.OCR_COMPLETE, label: 'OCR Complete', description: 'OCR finished, awaiting extraction' },
      { value: ProcessingStatus.EXTRACTION_COMPLETE, label: 'Extraction Complete', description: 'Data extracted, awaiting validation' },
      { value: ProcessingStatus.VALIDATION_COMPLETE, label: 'Validation Complete', description: 'Validated, awaiting finalization' },
      { value: ProcessingStatus.COMPLETED, label: 'Completed', description: 'Fully processed successfully' },
      { value: ProcessingStatus.FAILED, label: 'Failed', description: 'Processing failed' },
      { value: ProcessingStatus.MANUAL_REVIEW, label: 'Manual Review', description: 'Requires human review' },
      { value: ProcessingStatus.REJECTED, label: 'Rejected', description: 'Document rejected' },
    ];
  }
}
