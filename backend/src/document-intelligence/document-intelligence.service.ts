import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, Between } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as mime from 'mime-types';

import { Document } from './entities/document-processing.entity';
import {
  DocumentType,
  DocumentCategory,
  ProcessingStatus,
  OCREngine,
  ExtractionMethod,
  ValidationStatus,
  DocumentSource,
  ProcessingConfig,
  OCRResult,
  ExtractionResult,
  ValidationResult,
  DocumentMetadata,
  DocumentMetrics,
  ProcessingError,
  DocumentProcessingJob,
  DocumentBatch,
  DocumentTemplate,
  DocumentSearchQuery,
  DocumentSearchResult,
  DocumentFacets,
} from './entities/document-processing.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ActivityService } from '../activity/activity.service';
import { EncryptionService } from '../utils/crypto.util';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class DocumentIntelligenceService {
  private readonly uploadDir = process.env.DOCUMENT_UPLOAD_DIR || '/opt/indnetglobal/uploads/documents';
  private readonly processedDir = process.env.DOCUMENT_PROCESSED_DIR || '/opt/indnetglobal/processed/documents';
  private readonly maxFileSize = parseInt(process.env.DOCUMENT_MAX_FILE_SIZE || '52428800'); // 50MB
  private readonly allowedMimeTypes = [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/tiff',
    'image/bmp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'application/xml',
    'text/xml',
    'application/edi',
    'application/edi-x12',
    'application/edi-fact',
  ];
  private readonly maxConcurrentJobs = parseInt(process.env.DOCUMENT_MAX_CONCURRENT_JOBS || '10');
  private readonly runningJobs = new Map<string, AbortController>();
  private readonly jobQueue: DocumentProcessingJob[] = [];

  constructor(
    @InjectRepository(Document)
    private readonly documentRepo: Repository<Document>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    private readonly encryptionService: EncryptionService,
    private readonly storageService: StorageService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.ensureDirectories();
  }

  private ensureDirectories(): void {
    [this.uploadDir, this.processedDir].forEach((dir) => {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    });
  }

  private async uploadToStorage(
    filePath: string,
    organizationId: string,
    userId: string,
    documentId: string,
    originalFilename: string,
    mimeType: string,
  ): Promise<string> {
    let bucket = await this.storageService.getDefaultBucket(organizationId);
    if (!bucket) {
      try {
        bucket = await this.storageService.createBucket(organizationId, userId, {
          name: 'Documents',
          slug: `documents-${organizationId.slice(0, 8)}`,
          provider: 'local',
          is_default: true,
        });
      } catch (error) {
        bucket = await this.storageService.getDefaultBucket(organizationId);
        if (!bucket) throw error;
      }
    }

    const stored = await this.storageService.uploadObject({
      organization_id: organizationId,
      bucket_id: bucket.id,
      storage_key: `documents/${documentId}/${path.basename(filePath)}`,
      original_filename: originalFilename,
      mime_type: mimeType,
      size: fs.statSync(filePath).size,
      stream: fs.createReadStream(filePath),
      uploaded_by: userId,
      metadata: { document_id: documentId },
    });
    return `storage://${stored.id}`;
  }

  // ==================== DOCUMENT UPLOAD & PROCESSING ====================

  async uploadDocument(
    organizationId: string,
    userId: string,
    file: Express.Multer.File,
    options: {
      type?: DocumentType;
      category?: DocumentCategory;
      source?: DocumentSource;
      externalId?: string;
      sourceMetadata?: Record<string, any>;
      processingConfig?: Partial<ProcessingConfig>;
      templateId?: string;
      tags?: string[];
      permissions?: Partial<Document['permissions']>;
    } = {},
  ): Promise<Document> {
    // Validate file
    this.validateFile(file);

    // Determine document type and category
    const type = options.type || await this.classifyDocumentType(file, options.sourceMetadata);
    const category = options.category || this.getCategoryFromType(type);

    // Generate unique filename
    const ext = path.extname(file.originalname);
    const filename = `${crypto.randomUUID()}${ext}`;
    const filePath = path.join(this.uploadDir, organizationId, filename);
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Save file
    fs.writeFileSync(filePath, file.buffer);

    // Upload to storage service (S3, etc.)
    const storageUrl = await this.uploadToStorage(
      filePath,
      organizationId,
      userId,
      crypto.randomUUID(),
      file.originalname,
      file.mimetype,
    );

    // Extract metadata
    const metadata = await this.extractMetadata(filePath, file.mimetype);

    // Create document record
    const document = this.documentRepo.create({
      organization_id: organizationId,
      filename,
      original_filename: file.originalname,
      type,
      category,
      status: ProcessingStatus.PENDING,
      source: options.source || DocumentSource.UPLOAD,
      mime_type: file.mimetype,
      file_size: file.size,
      file_path: filePath,
      storage_url: storageUrl,
      external_id: options.externalId,
      source_metadata: options.sourceMetadata,
      processing_config: this.getDefaultProcessingConfig(type, options.processingConfig),
      metadata,
      created_by: userId,
      tags: options.tags || [],
      permissions: {
        view: options.permissions?.view || ['owner', 'admin', 'member', 'viewer'],
        edit: options.permissions?.edit || ['owner', 'admin'],
        delete: options.permissions?.delete || ['owner', 'admin'],
        process: options.permissions?.process || ['owner', 'admin'],
        admin: options.permissions?.admin || ['owner'],
      },
      metrics: this.getDefaultMetrics(),
    });

    const saved = await this.documentRepo.save(document);

    // Queue for processing
    await this.queueProcessing(saved.id, organizationId, userId);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'document.upload',
      resource_type: 'document',
      resource_id: saved.id,
      metadata: { filename: file.originalname, type, category, size: file.size },
    });

    await this.activityService.record({
      organization_id: organizationId,
      actor_user_id: userId,
      method: 'POST',
      path: '/api/v1/private/document-intelligence/documents',
      action: 'document_uploaded',
      resource_type: 'document',
      resource_id: saved.id,
      status_code: 201,
    });

    this.eventEmitter.emit('document.uploaded', { document: saved, userId });

    return saved;
  }

  async uploadDocumentsBatch(
    organizationId: string,
    userId: string,
    files: Express.Multer.File[],
    options: {
      type?: DocumentType;
      category?: DocumentCategory;
      source?: DocumentSource;
      tags?: string[];
    } = {},
  ): Promise<DocumentBatch> {
    const batchId = crypto.randomUUID();
    const documents: string[] = [];

    for (const file of files) {
      try {
        const doc = await this.uploadDocument(organizationId, userId, file, options);
        documents.push(doc.id);
      } catch (error) {
        console.error(`Failed to upload ${file.originalname}:`, error);
      }
    }

    const batch: DocumentBatch = {
      id: batchId,
      organization_id: organizationId,
      name: options.type ? `${options.type} batch` : 'Document batch',
      documents,
      status: 'pending',
      totalDocuments: documents.length,
      processedDocuments: 0,
      successfulDocuments: 0,
      failedDocuments: 0,
      created_by: userId,
      created_at: new Date(),
    };

    // Store batch (would need a batch entity/table)
    this.eventEmitter.emit('document.batch.created', { batch, userId });

    return batch;
  }

  private validateFile(file: Express.Multer.File): void {
    if (file.size > this.maxFileSize) {
      throw new BadRequestException(`File size exceeds maximum allowed (${this.maxFileSize / 1024 / 1024}MB)`);
    }

    if (!this.allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException(`File type ${file.mimetype} is not allowed`);
    }
  }

  private async classifyDocumentType(
    file: Express.Multer.File,
    metadata?: Record<string, any>,
  ): Promise<DocumentType> {
    // Simple classification based on filename and metadata
    const filename = file.originalname.toLowerCase();

    if (filename.includes('invoice') || filename.includes('inv-')) return DocumentType.INVOICE;
    if (filename.includes('po') || filename.includes('purchase-order')) return DocumentType.PURCHASE_ORDER;
    if (filename.includes('delivery') || filename.includes('dnote')) return DocumentType.DELIVERY_NOTE;
    if (filename.includes('packing') || filename.includes('plist')) return DocumentType.PACKING_LIST;
    if (filename.includes('bol') || filename.includes('bill-of-lading')) return DocumentType.BILL_OF_LADING;
    if (filename.includes('customs') || filename.includes('custom')) return DocumentType.CUSTOMS_DECLARATION;
    if (filename.includes('certificate') || filename.includes('cert')) return DocumentType.QUALITY_CERTIFICATE;
    if (filename.includes('contract') || filename.includes('agreement')) return DocumentType.CONTRACT;
    if (filename.includes('nda')) return DocumentType.NDA;
    if (filename.includes('quote') || filename.includes('quotation')) return DocumentType.QUOTE;
    if (filename.includes('rfq') || filename.includes('request-for-quote')) return DocumentType.RFQ;
    if (filename.includes('catalog') || filename.includes('product')) return DocumentType.CATALOG;
    if (filename.includes('msds') || filename.includes('safety')) return DocumentType.MSDS;
    if (filename.includes('receipt')) return DocumentType.RECEIPT;
    if (filename.includes('expense')) return DocumentType.EXPENSE_REPORT;

    // Default based on mime type
    if (file.mimetype === 'application/pdf') return DocumentType.CUSTOM;
    if (file.mimetype.startsWith('image/')) return DocumentType.CUSTOM;

    return DocumentType.CUSTOM;
  }

  private getCategoryFromType(type: DocumentType): DocumentCategory {
    const procurementTypes = [DocumentType.PURCHASE_ORDER, DocumentType.RFQ, DocumentType.QUOTE, DocumentType.CATALOG, DocumentType.PRODUCT_SPEC];
    const logisticsTypes = [DocumentType.DELIVERY_NOTE, DocumentType.PACKING_LIST, DocumentType.BILL_OF_LADING, DocumentType.CUSTOMS_DECLARATION, DocumentType.CERTIFICATE_OF_ORIGIN];
    const financeTypes = [DocumentType.INVOICE, DocumentType.CREDIT_NOTE, DocumentType.DEBIT_NOTE, DocumentType.RECEIPT, DocumentType.PAYMENT_ADVICE, DocumentType.FINANCIAL_STATEMENT, DocumentType.BANK_STATEMENT, DocumentType.EXPENSE_REPORT];
    const legalTypes = [DocumentType.CONTRACT, DocumentType.NDA, DocumentType.SLA];
    const qualityTypes = [DocumentType.QUALITY_CERTIFICATE, DocumentType.INSURANCE_CERTIFICATE, DocumentType.MSDS];
    const complianceTypes = [DocumentType.COMPLIANCE, DocumentType.BUSINESS_LICENSE, DocumentType.TAX_CERTIFICATE];
    const hrTypes = [DocumentType.IDENTITY, DocumentType.TIMESHEET];

    if (procurementTypes.includes(type)) return DocumentCategory.PROCUREMENT;
    if (logisticsTypes.includes(type)) return DocumentCategory.LOGISTICS;
    if (financeTypes.includes(type)) return DocumentCategory.FINANCE;
    if (legalTypes.includes(type)) return DocumentCategory.LEGAL;
    if (qualityTypes.includes(type)) return DocumentCategory.QUALITY;
    if (complianceTypes.includes(type)) return DocumentCategory.COMPLIANCE;
    if (hrTypes.includes(type)) return DocumentCategory.HR;

    return DocumentCategory.CUSTOM;
  }

  private getDefaultProcessingConfig(type: DocumentType, overrides?: Partial<ProcessingConfig>): ProcessingConfig {
    const baseConfig: ProcessingConfig = {
      ocrEngine: OCREngine.TESSERACT,
      ocrConfig: {
        engine: OCREngine.TESSERACT,
        language: ['eng'],
        detectOrientation: true,
        detectHandwriting: false,
        detectTables: true,
        detectForms: true,
        detectKeyValuePairs: true,
        detectSignatures: false,
        detectBarcodes: true,
        detectCheckboxes: false,
        detectRadioButtons: false,
      },
      extractionMethod: ExtractionMethod.RULE_BASED,
      extractionConfig: {
        method: ExtractionMethod.RULE_BASED,
        fields: this.getDefaultExtractionFields(type),
        tables: this.getDefaultExtractionTables(type),
        keyValuePairs: this.getDefaultKeyValuePairs(type),
        lineItems: { enabled: true, fields: this.getDefaultLineItemFields(type) },
      },
      validationRules: this.getDefaultValidationRules(type),
      classificationEnabled: true,
      language: ['eng'],
      preprocessing: {
        deskew: true,
        denoise: true,
        binarize: false,
        enhanceContrast: true,
        removeBorders: false,
        rotate: true,
        crop: false,
      },
      postprocessing: {
        mergeFields: [],
        calculateFields: [],
        normalizeData: [
          { field: 'date', type: 'standardize_date' },
          { field: 'currency', type: 'standardize_currency' },
          { field: 'phone', type: 'standardize_phone' },
        ],
        enrichData: [],
      },
      confidenceThreshold: 0.7,
      autoApproveThreshold: 0.9,
      manualReviewThreshold: 0.5,
    };

    return { ...baseConfig, ...overrides };
  }

  private getDefaultExtractionFields(type: DocumentType): any[] {
    const commonFields = [
      { name: 'document_number', label: 'Document Number', type: 'string', required: true },
      { name: 'document_date', label: 'Document Date', type: 'date', required: true },
      { name: 'supplier_name', label: 'Supplier Name', type: 'string', required: true },
      { name: 'supplier_address', label: 'Supplier Address', type: 'address', required: false },
      { name: 'supplier_vat', label: 'Supplier VAT', type: 'vat_number', required: false },
      { name: 'buyer_name', label: 'Buyer Name', type: 'string', required: true },
      { name: 'buyer_address', label: 'Buyer Address', type: 'address', required: false },
      { name: 'buyer_vat', label: 'Buyer VAT', type: 'vat_number', required: false },
      { name: 'currency', label: 'Currency', type: 'currency', required: true },
      { name: 'total_amount', label: 'Total Amount', type: 'currency', required: true },
      { name: 'tax_amount', label: 'Tax Amount', type: 'currency', required: false },
      { name: 'payment_terms', label: 'Payment Terms', type: 'string', required: false },
      { name: 'due_date', label: 'Due Date', type: 'date', required: false },
    ];

    const typeSpecificFields: Partial<Record<DocumentType, any[]>> = {
      [DocumentType.INVOICE]: [
        ...commonFields,
        { name: 'invoice_number', label: 'Invoice Number', type: 'string', required: true },
        { name: 'po_number', label: 'PO Number', type: 'string', required: false },
        { name: 'line_items', label: 'Line Items', type: 'custom', required: false },
      ],
      [DocumentType.PURCHASE_ORDER]: [
        ...commonFields,
        { name: 'po_number', label: 'PO Number', type: 'string', required: true },
        { name: 'delivery_date', label: 'Delivery Date', type: 'date', required: false },
        { name: 'shipping_address', label: 'Shipping Address', type: 'address', required: false },
      ],
      [DocumentType.DELIVERY_NOTE]: [
        ...commonFields,
        { name: 'delivery_note_number', label: 'Delivery Note Number', type: 'string', required: true },
        { name: 'po_number', label: 'PO Number', type: 'string', required: false },
        { name: 'items_delivered', label: 'Items Delivered', type: 'custom', required: false },
      ],
      [DocumentType.CONTRACT]: [
        { name: 'contract_number', label: 'Contract Number', type: 'string', required: true },
        { name: 'contract_title', label: 'Contract Title', type: 'string', required: true },
        { name: 'effective_date', label: 'Effective Date', type: 'date', required: true },
        { name: 'expiration_date', label: 'Expiration Date', type: 'date', required: false },
        { name: 'parties', label: 'Parties', type: 'custom', required: true },
        { name: 'value', label: 'Contract Value', type: 'currency', required: false },
      ],
    };

    return typeSpecificFields[type] || commonFields;
  }

  private getDefaultExtractionTables(type: DocumentType): any[] {
    if ([DocumentType.INVOICE, DocumentType.PURCHASE_ORDER, DocumentType.DELIVERY_NOTE, DocumentType.QUOTE].includes(type)) {
      return [{
        name: 'line_items',
        label: 'Line Items',
        required: true,
        columns: [
          { name: 'line_number', label: 'Line #', type: 'string', required: true },
          { name: 'description', label: 'Description', type: 'description', required: true },
          { name: 'sku', label: 'SKU', type: 'sku', required: false },
          { name: 'quantity', label: 'Quantity', type: 'quantity', required: true },
          { name: 'unit', label: 'Unit', type: 'unit', required: false },
          { name: 'unit_price', label: 'Unit Price', type: 'currency', required: true },
          { name: 'discount', label: 'Discount', type: 'percentage', required: false },
          { name: 'tax_rate', label: 'Tax Rate', type: 'percentage', required: false },
          { name: 'line_total', label: 'Line Total', type: 'currency', required: true },
        ],
        detection: { method: 'ml', headerRows: 1, footerRows: 0, minRows: 1, maxRows: 100, columnDetection: 'auto' },
      }];
    }
    return [];
  }

  private getDefaultKeyValuePairs(type: DocumentType): any[] {
    return [
      { key: 'payment_method', label: 'Payment Method', required: false, valueType: 'string' },
      { key: 'bank_account', label: 'Bank Account', required: false, valueType: 'string' },
      { key: 'reference', label: 'Reference', required: false, valueType: 'string' },
      { key: 'notes', label: 'Notes', required: false, valueType: 'string' },
    ];
  }

  private getDefaultLineItemFields(type: DocumentType): any[] {
    return [
      { name: 'description', label: 'Description', type: 'description', required: true },
      { name: 'quantity', label: 'Quantity', type: 'quantity', required: true },
      { name: 'unit_price', label: 'Unit Price', type: 'currency', required: true },
      { name: 'line_total', label: 'Line Total', type: 'currency', required: true },
    ];
  }

  private getDefaultValidationRules(type: DocumentType): any[] {
    return [
      { id: 'total_amount_required', name: 'Total Amount Required', type: 'required', field: 'total_amount', config: {}, severity: 'error', message: 'Total amount is required', is_active: true },
      { id: 'date_format', name: 'Date Format Valid', type: 'format', field: 'document_date', config: { format: 'date' }, severity: 'error', message: 'Invalid date format', is_active: true },
      { id: 'currency_valid', name: 'Currency Valid', type: 'format', field: 'currency', config: { format: 'currency' }, severity: 'error', message: 'Invalid currency code', is_active: true },
      { id: 'amounts_positive', name: 'Amounts Positive', type: 'range', field: 'total_amount', config: { min: 0 }, severity: 'error', message: 'Amount must be positive', is_active: true },
      { id: 'due_after_document', name: 'Due Date After Document Date', type: 'cross_field', field: 'due_date', config: { compareField: 'document_date', operator: 'gte' }, severity: 'warning', message: 'Due date should be after document date', is_active: true },
    ];
  }

  private getDefaultMetrics(): DocumentMetrics {
    return {
      ocrConfidence: 0,
      extractionConfidence: 0,
      validationScore: 0,
      classificationConfidence: 0,
      processingTimeMs: 0,
      ocrTimeMs: 0,
      extractionTimeMs: 0,
      validationTimeMs: 0,
      fileSize: 0,
      pageCount: 0,
      wordCount: 0,
      characterCount: 0,
      tableCount: 0,
      formFieldCount: 0,
      signatureCount: 0,
      barcodeCount: 0,
      entityCount: 0,
      annotationCount: 0,
    };
  }

  private async extractMetadata(filePath: string, mime_type: string): Promise<DocumentMetadata> {
    // Extract metadata from file
    // This would use libraries like pdf-parse, exifr, etc.
    return {
      isEncrypted: false,
      isSigned: false,
      pages: 1,
    };
  }

  // ==================== PROCESSING PIPELINE ====================

  private async queueProcessing(documentId: string, organization_id: string, userId: string): Promise<void> {
    const job: DocumentProcessingJob = {
      id: crypto.randomUUID(),
      organization_id: organization_id,
      document_id: documentId,
      status: 'pending',
      priority: 0,
      stages: [
        { name: 'preprocessing', status: 'pending', duration: 0 },
        { name: 'ocr', status: 'pending', duration: 0 },
        { name: 'extraction', status: 'pending', duration: 0 },
        { name: 'validation', status: 'pending', duration: 0 },
        { name: 'classification', status: 'pending', duration: 0 },
        { name: 'postprocessing', status: 'pending', duration: 0 },
        { name: 'storage', status: 'pending', duration: 0 },
      ],
      currentStage: 0,
      startedAt: new Date(),
      created_at: new Date(),
    };

    this.jobQueue.push(job);
    this.jobQueue.sort((a, b) => b.priority - a.priority);
    this.processQueue();
  }

  private async processQueue(): Promise<void> {
    if (this.runningJobs.size >= this.maxConcurrentJobs) return;
    if (this.jobQueue.length === 0) return;

    const job = this.jobQueue.shift();
    if (!job) return;

    const abortController = new AbortController();
    this.runningJobs.set(job.id, abortController);

    try {
      await this.executeJob(job, abortController.signal);
    } catch (error) {
      console.error(`Job ${job.id} failed:`, error);
    } finally {
      this.runningJobs.delete(job.id);
      this.processQueue();
    }
  }

  private async executeJob(job: DocumentProcessingJob, signal: AbortSignal): Promise<void> {
    const document = await this.documentRepo.findOne({ where: { id: job.document_id } });
    if (!document) throw new Error('Document not found');

    const startTime = Date.now();
    document.status = ProcessingStatus.PROCESSING;
    await this.documentRepo.save(document);

    for (let i = 0; i < job.stages.length; i++) {
      if (signal.aborted) throw new Error('Job cancelled');

      const stage = job.stages[i];
      job.currentStage = i;
      stage.status = 'running';
      stage.startedAt = new Date();
      const stageStart = Date.now();

      try {
        switch (stage.name) {
          case 'preprocessing':
            stage.output = await this.preprocessDocument(document);
            break;
          case 'ocr':
            stage.output = await this.performOCR(document);
            break;
          case 'extraction':
            stage.output = await this.extractData(document);
            break;
          case 'validation':
            stage.output = await this.validateData(document);
            break;
          case 'classification':
            stage.output = await this.classifyDocument(document);
            break;
          case 'postprocessing':
            stage.output = await this.postProcess(document);
            break;
          case 'storage':
            stage.output = await this.storeResults(document);
            break;
        }
        stage.status = 'completed';
      } catch (error) {
        stage.status = 'failed';
        stage.error = {
          code: 'STAGE_FAILED',
          message: error.message,
          stage: stage.name as ProcessingError['stage'],
          timestamp: new Date(),
          recoverable: true,
          retryCount: 0,
        };
        throw error;
      } finally {
        stage.completedAt = new Date();
        stage.duration = Date.now() - stageStart;
      }
    }

    document.status = ProcessingStatus.COMPLETED;
    document.processed_at = new Date();
    document.processing_time_ms = Date.now() - startTime;
    await this.documentRepo.save(document);

    job.status = 'completed';
    job.completedAt = new Date();

    await this.auditService.log({
      organization_id: job.organization_id,
      actor_user_id: 'system',
      action: 'document.processed',
      resource_type: 'document',
      resource_id: job.document_id,
      metadata: { processing_time_ms: document.processing_time_ms },
    });

    this.eventEmitter.emit('document.processed', { document, job });
  }

  private async preprocessDocument(document: Document): Promise<any> {
    // Image preprocessing: deskew, denoise, enhance contrast, etc.
    const config = document.processing_config.preprocessing;
    // Implementation would use sharp, opencv, etc.
    return { processed: true, steps: Object.keys(config).filter(k => config[k]) };
  }

  private async performOCR(document: Document): Promise<OCRResult> {
    const config = document.processing_config.ocrConfig;
    const engine = config.engine;

    // Implementation would call OCR engine (Tesseract, AWS Textract, etc.)
    // For now, return mock result
    return {
      engine,
      version: '1.0',
      pages: [],
      fullText: 'Sample extracted text from document',
      confidence: 0.95,
      language: 'eng',
      processingTimeMs: 1000,
      warnings: [],
    };
  }

  private async extractData(document: Document): Promise<ExtractionResult> {
    const config = document.processing_config.extractionConfig;
    const ocrResult = document.ocr_result;

    // Implementation would use ML/LLM for extraction
    // For now, return mock result
    return {
      method: config.method,
      fields: config.fields.map(f => ({
        name: f.name,
        label: f.label,
        value: `extracted_${f.name}`,
        confidence: 0.9,
        validationStatus: ValidationStatus.PASSED,
        validationMessages: [],
        source: 'ml' as const,
      })),
      tables: config.tables.map(t => ({
        name: t.name,
        label: t.label,
        rows: [],
        columns: t.columns,
        confidence: 0.85,
        validationStatus: ValidationStatus.PASSED,
        validationMessages: [],
      })),
      keyValuePairs: config.keyValuePairs.map(kvp => ({
        key: kvp.key,
        label: kvp.label,
        value: `extracted_${kvp.key}`,
        confidence: 0.88,
        validationStatus: ValidationStatus.PASSED,
      })),
      lineItems: [],
      confidence: 0.88,
      processingTimeMs: 500,
      warnings: [],
    };
  }

  private async validateData(document: Document): Promise<ValidationResult> {
    const rules = document.processing_config.validationRules;
    const extractionResult = document.extraction_result;

    const results = rules.map((rule) => {
      const fieldValue = extractionResult?.fields?.find((field) => field.name === rule.field)?.value;
      const fields = new Map((extractionResult?.fields ?? []).map((field) => [field.name, field.value]));
      let status: ValidationStatus = ValidationStatus.PASSED;
      let message = '';

      if (!rule.isActive) {
        status = ValidationStatus.SKIPPED;
        message = 'Rule is inactive';
      } else {
        let valid = true;
        let skipped = false;
        switch (rule.type) {
          case 'required':
            valid = fieldValue !== undefined && fieldValue !== null && fieldValue !== '';
            break;
          case 'format': {
            const pattern = rule.config?.pattern;
            if (typeof pattern !== 'string' || !pattern) {
              skipped = true;
              message = 'Format rule has no pattern';
            } else {
              try {
                valid = new RegExp(pattern).test(String(fieldValue ?? ''));
              } catch {
                skipped = true;
                message = 'Format rule contains an invalid pattern';
              }
            }
            break;
          }
          case 'range': {
            const value = Number(fieldValue);
            if (!Number.isFinite(value)) {
              valid = false;
            } else {
              const min = rule.config?.min;
              const max = rule.config?.max;
              valid = (min === undefined || value >= Number(min)) &&
                (max === undefined || value <= Number(max));
            }
            break;
          }
          case 'cross_field': {
            const otherValue = fields.get(rule.config?.compareField);
            const left = Number(fieldValue);
            const right = Number(otherValue);
            const operator = rule.config?.operator || 'equals';
            if (otherValue === undefined) {
              skipped = true;
              message = 'Cross-field rule references a missing field';
            } else {
              switch (operator) {
                case 'equals': valid = String(fieldValue) === String(otherValue); break;
                case 'not_equals': valid = String(fieldValue) !== String(otherValue); break;
                case 'less_than': valid = left < right; break;
                case 'less_than_or_equal': valid = left <= right; break;
                case 'greater_than': valid = left > right; break;
                case 'greater_than_or_equal': valid = left >= right; break;
                default:
                  skipped = true;
                  message = 'Cross-field rule uses an unsupported operator';
              }
            }
            break;
          }
          case 'business_rule':
          case 'custom':
            skipped = true;
            message = 'This validation rule needs a configured evaluator';
            break;
        }

        if (skipped) {
          status = ValidationStatus.SKIPPED;
        } else if (!valid) {
          status = rule.severity === 'error'
            ? ValidationStatus.FAILED
            : rule.severity === 'warning'
              ? ValidationStatus.WARNING
              : ValidationStatus.SKIPPED;
          message = rule.message;
        }
      }

      return {
        ruleId: rule.id,
        ruleName: rule.name,
        field: rule.field,
        status,
        message,
        severity: rule.severity,
      };
    });

    const failed = results.filter(r => r.status === ValidationStatus.FAILED).length;
    const warnings = results.filter(r => r.status === ValidationStatus.WARNING).length;

    return {
      overallStatus: failed > 0 ? ValidationStatus.FAILED : warnings > 0 ? ValidationStatus.WARNING : ValidationStatus.PASSED,
      rules: results,
      summary: {
        totalRules: rules.length,
        passed: results.filter(r => r.status === ValidationStatus.PASSED).length,
        failed,
        warnings,
        skipped: results.filter(r => r.status === ValidationStatus.SKIPPED).length,
        criticalFailures: results.filter(r => r.status === ValidationStatus.FAILED && r.severity === 'error').length,
      },
      processingTimeMs: 100,
    };
  }

  private async classifyDocument(document: Document): Promise<any> {
    // Document classification using ML
    return {
      documentType: document.type,
      category: document.category,
      confidence: 0.95,
      language: 'eng',
      page_count: document.page_count,
      hasTables: false,
      hasForms: false,
      hasSignatures: false,
      hasBarcodes: false,
      entities: [],
      topics: [],
    };
  }

  private async postProcess(document: Document): Promise<any> {
    // Apply post-processing: merge fields, calculate, normalize, enrich
    return { processed: true };
  }

  private async storeResults(document: Document): Promise<any> {
    // Store processed results
    return { stored: true };
  }

  // ==================== DOCUMENT QUERIES ====================

  async getDocuments(
    organizationId: string,
    userId: string,
    options: {
      type?: DocumentType;
      category?: DocumentCategory;
      status?: ProcessingStatus;
      source?: DocumentSource;
      search?: string;
      tags?: string[];
      dateFrom?: Date;
      dateTo?: Date;
      page?: number;
      limit?: number;
      sortBy?: 'created_at' | 'updated_at' | 'processed_at' | 'filename';
      sortOrder?: 'ASC' | 'DESC';
    } = {},
  ): Promise<{ data: Document[]; total: number; page: number; limit: number }> {
    const {
      type,
      category,
      status,
      source,
      search,
      tags,
      dateFrom,
      dateTo,
      page = 1,
      limit = 20,
      sortBy = 'created_at',
      sortOrder = 'DESC',
    } = options;

    const qb = this.documentRepo.createQueryBuilder('doc')
      .where('doc.organization_id = :organizationId', { organizationId });

    if (type) qb.andWhere('doc.type = :type', { type });
    if (category) qb.andWhere('doc.category = :category', { category });
    if (status) qb.andWhere('doc.status = :status', { status });
    if (source) qb.andWhere('doc.source = :source', { source });
    if (search) {
      qb.andWhere('(doc.original_filename ILIKE :search OR doc.filename ILIKE :search)', {
        search: `%${search}%`,
      });
    }
    if (tags && tags.length > 0) {
      qb.andWhere('doc.tags && :tags', { tags });
    }
    if (dateFrom) qb.andWhere('doc.created_at >= :dateFrom', { dateFrom });
    if (dateTo) qb.andWhere('doc.created_at <= :dateTo', { dateTo });

    const total = await qb.getCount();

    qb.orderBy(`doc.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const data = await qb.getMany();

    return { data, total, page, limit };
  }

  async getDocumentById(
    organizationId: string,
    documentId: string,
    userId: string,
  ): Promise<Document> {
    const document = await this.documentRepo.findOne({
      where: { id: documentId, organization_id: organizationId },
      relations: ['organization', 'creator'],
    });

    if (!document) {
      throw new NotFoundException('Document not found');
    }

    if (!this.checkPermission(document, userId, 'view')) {
      throw new ForbiddenException('Insufficient permissions to view this document');
    }

    return document;
  }

  async downloadDocument(
    organizationId: string,
    documentId: string,
    userId: string,
  ): Promise<{ buffer: Buffer; filename: string; mimeType: string }> {
    const document = await this.getDocumentById(organizationId, documentId, userId);

    if (!this.checkPermission(document, userId, 'view')) {
      throw new ForbiddenException('Insufficient permissions to download this document');
    }

    // Download from storage
    let buffer: Buffer;
    if (document.storage_url?.startsWith('storage://')) {
      const objectId = document.storage_url.slice('storage://'.length);
      const { stream } = await this.storageService.getObjectStream(organizationId, objectId);
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(Buffer.from(chunk));
      buffer = Buffer.concat(chunks);
    } else if (document.file_path && fs.existsSync(document.file_path)) {
      buffer = fs.readFileSync(document.file_path);
    } else {
      throw new NotFoundException('Document file is missing from storage');
    }

    return {
      buffer,
      filename: document.original_filename,
      mimeType: document.mime_type || 'application/octet-stream',
    };
  }

  async updateDocument(
    organizationId: string,
    documentId: string,
    userId: string,
    data: Partial<Document>,
  ): Promise<Document> {
    const document = await this.getDocumentById(organizationId, documentId, userId);

    if (!this.checkPermission(document, userId, 'edit')) {
      throw new ForbiddenException('Insufficient permissions to edit this document');
    }

    const allowedFields = ['type', 'category', 'tags', 'metadata', 'permissions'];
    const updateData: Partial<Document> = {};

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        updateData[field] = data[field];
      }
    }

    Object.assign(document, updateData);
    const saved = await this.documentRepo.save(document);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'document.update',
      resource_type: 'document',
      resource_id: saved.id,
      metadata: { changes: Object.keys(updateData) },
    });

    return saved;
  }

  async deleteDocument(
    organizationId: string,
    documentId: string,
    userId: string,
  ): Promise<void> {
    const document = await this.getDocumentById(organizationId, documentId, userId);

    if (!this.checkPermission(document, userId, 'delete')) {
      throw new ForbiddenException('Insufficient permissions to delete this document');
    }

    // Delete from storage
    if (document.storage_url?.startsWith('storage://')) {
      await this.storageService.deleteObject(
        organizationId,
        document.storage_url.slice('storage://'.length),
        userId,
      );
    }

    // Delete local file
    if (document.file_path && fs.existsSync(document.file_path)) {
      fs.unlinkSync(document.file_path);
    }

    await this.documentRepo.remove(document);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'document.delete',
      resource_type: 'document',
      resource_id: documentId,
      metadata: { filename: document.original_filename },
    });

    this.eventEmitter.emit('document.deleted', { documentId, userId });
  }

  async reprocessDocument(
    organizationId: string,
    documentId: string,
    userId: string,
    options: { force?: boolean; config?: Partial<ProcessingConfig> } = {},
  ): Promise<Document> {
    const document = await this.getDocumentById(organizationId, documentId, userId);

    if (!this.checkPermission(document, userId, 'process')) {
      throw new ForbiddenException('Insufficient permissions to reprocess this document');
    }

    if (options.config) {
      document.processing_config = { ...document.processing_config, ...options.config };
    }

    document.status = ProcessingStatus.PENDING;
    document.retry_count += 1;
    document.error = undefined;
    await this.documentRepo.save(document);

    await this.queueProcessing(documentId, organizationId, userId);

    return document;
  }

  async searchDocuments(
    organizationId: string,
    userId: string,
    query: DocumentSearchQuery,
  ): Promise<DocumentSearchResult> {
    // Implementation would use full-text search (Elasticsearch, PostgreSQL tsvector, etc.)
    const { data, total } = await this.getDocuments(organizationId, userId, {
      search: query.query,
      type: query.types?.[0],
      category: query.categories?.[0],
      status: query.statuses?.[0],
      tags: query.tags,
      dateFrom: query.dateRange?.from,
      dateTo: query.dateRange?.to,
      page: query.page,
      limit: query.limit,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });

    // Calculate facets
    const facets = await this.calculateFacets(organizationId, query);

    return { documents: data, total, facets, suggestions: [] };
  }

  private async calculateFacets(organizationId: string, query: DocumentSearchQuery): Promise<DocumentFacets> {
    // Calculate facets for search results
    return {
      types: [],
      categories: [],
      statuses: [],
      tags: [],
      dateHistogram: [],
      confidenceHistogram: [],
    };
  }

  // ==================== TEMPLATE MANAGEMENT ====================

  async createTemplate(
    organizationId: string,
    userId: string,
    data: {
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
    // Implementation would save to template table
    const defaultConfig = this.getDefaultProcessingConfig(data.documentType);
    return {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      documentType: data.documentType,
      category: data.category,
      ocrConfig: data.ocrConfig ?? defaultConfig.ocrConfig,
      extractionConfig: data.extractionConfig ?? defaultConfig.extractionConfig,
      validationRules: data.validationRules ?? defaultConfig.validationRules,
      classificationConfig: data.classificationConfig ?? {
        enabled: defaultConfig.classificationEnabled,
        confidenceThreshold: defaultConfig.confidenceThreshold,
        fallbackToRules: true,
        rules: [],
      },
      isActive: true,
      isDefault: data.isDefault || false,
      created_by: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };
  }

  async getTemplates(
    organizationId: string,
    userId: string,
  ): Promise<DocumentTemplate[]> {
    // Implementation would query template table
    return [];
  }

  // ==================== WORKFLOW MANAGEMENT ====================

  async createWorkflow(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      trigger: any;
      steps: any[];
    },
  ): Promise<any> {
    // Implementation would save to workflow table
    return { id: crypto.randomUUID(), ...data, is_active: true, created_by: userId };
  }

  async getWorkflows(
    organizationId: string,
    userId: string,
  ): Promise<any[]> {
    // Implementation would query workflow table
    return [];
  }

  // ==================== PERMISSIONS ====================

  private checkPermission(
    resource: { permissions: { view: string[]; edit: string[]; delete: string[]; process: string[]; admin: string[] } },
    userId: string,
    action: 'view' | 'edit' | 'delete' | 'process' | 'admin',
  ): boolean {
    // In a real implementation, check user's roles against permissions
    return true;
  }

  // ==================== CRON JOBS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupStaleJobs(): Promise<void> {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const staleDocuments = await this.documentRepo.find({
      where: {
        status: In([ProcessingStatus.PROCESSING, ProcessingStatus.QUEUED]),
        updated_at: LessThan(cutoff),
      },
    });

    for (const doc of staleDocuments) {
      doc.status = ProcessingStatus.FAILED;
      doc.error = {
        code: 'TIMEOUT',
        message: 'Processing timed out',
        stage: 'unknown',
        timestamp: new Date(),
        recoverable: true,
        retryCount: doc.retry_count,
      };
      await this.documentRepo.save(doc);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldFiles(): Promise<void> {
    // Clean up old temporary files
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    // Implementation would scan upload directory and remove old files
  }
}
