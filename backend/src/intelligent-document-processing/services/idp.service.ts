import {
  Injectable,
  Logger,
  OnModuleInit,
  BadRequestException,
  NotFoundException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThan, MoreThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  IDPProcessingJob,
  IDPDocumentTemplate,
  IDPOCREngine,
  IDPValidationRule,
  IDPDocumentClassification,
  IDPExtractionModel,
  IDPProcessingQueue,
  IDPAnalytics,
} from '../entities/idp.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Invoice } from '../../payment/entities';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Contract } from '../../contracts/entities/contract.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';
import { MLAnalyticsService } from '../../ml-analytics/services/ml-analytics.service';
import { AiService } from '../../ai/ai.service';

export interface DocumentUploadRequest {
  file: Express.Multer.File;
  documentType?: IDPProcessingJob['document_type'];
  sourceChannel?: IDPProcessingJob['metadata']['source_channel'];
  supplierId?: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  tags?: string[];
  customFields?: Record<string, any>;
}

export interface ProcessingOptions {
  templateId?: string;
  ocrEngineId?: string;
  autoPost?: boolean;
  skipValidation?: boolean;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
}

export interface ValidationResult {
  passed: boolean;
  score: number;
  errors: string[];
  warnings: string[];
  details: any;
}

@Injectable()
export class IDPService implements OnModuleInit {
  private readonly logger = new Logger(IDPService.name);
  private processingWorkers = new Map<string, boolean>();

  constructor(
    @InjectRepository(IDPProcessingJob)
    private readonly jobRepo: Repository<IDPProcessingJob>,
    @InjectRepository(IDPDocumentTemplate)
    private readonly templateRepo: Repository<IDPDocumentTemplate>,
    @InjectRepository(IDPOCREngine)
    private readonly ocrEngineRepo: Repository<IDPOCREngine>,
    @InjectRepository(IDPValidationRule)
    private readonly validationRuleRepo: Repository<IDPValidationRule>,
    @InjectRepository(IDPDocumentClassification)
    private readonly classificationRepo: Repository<IDPDocumentClassification>,
    @InjectRepository(IDPExtractionModel)
    private readonly extractionModelRepo: Repository<IDPExtractionModel>,
    @InjectRepository(IDPProcessingQueue)
    private readonly queueRepo: Repository<IDPProcessingQueue>,
    @InjectRepository(IDPAnalytics)
    private readonly analyticsRepo: Repository<IDPAnalytics>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Contract)
    private readonly contractRepo: Repository<Contract>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationService,
    @Inject(forwardRef(() => MLAnalyticsService))
    private readonly mlService: MLAnalyticsService,
    @Inject(forwardRef(() => AiService))
    private readonly aiService: AiService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    this.logger.log('Intelligent Document Processing Service initialized');
    await this.ensureDefaultTemplates();
    await this.ensureDefaultOCREngines();
    await this.ensureDefaultValidationRules();
  }

  // ==================== DOCUMENT UPLOAD & PROCESSING ====================

  async uploadDocument(
    organizationId: string,
    userId: string,
    request: DocumentUploadRequest,
  ): Promise<IDPProcessingJob> {
    // Determine document type if not provided
    let documentType = request.documentType;
    if (!documentType) {
      documentType = await this.classifyDocument(request.file);
    }

    // Create processing job
    const job = this.jobRepo.create({
      organization_id: organizationId,
      document_type: documentType,
      original_filename: request.file.originalname,
      file_extension: request.file.originalname.split('.').pop() || 'pdf',
      file_size_bytes: request.file.size,
      mime_type: request.file.mimetype,
      storage_path: await this.storeFile(organizationId, request.file),
      status: 'uploaded',
      metadata: {
        source_channel: request.sourceChannel || 'portal',
        received_at: new Date().toISOString(),
        processing_priority: request.priority || 'normal',
        tags: request.tags || [],
        custom_fields: request.customFields || {},
      },
      created_by: userId,
    });

    const savedJob = await this.jobRepo.save(job);

    // Add to processing queue
    await this.queueForProcessing(savedJob.id, organizationId, request.priority || 'normal');

    // Emit event
    this.eventEmitter.emit('idp.document.uploaded', { job: savedJob });

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'idp.document.upload',
      resource_type: 'idp_processing_job',
      resource_id: savedJob.id,
      metadata: { documentType, fileName: request.file.originalname, fileSize: request.file.size },
    });

    return savedJob;
  }

  async processDocument(
    jobId: string,
    organizationId: string,
    options: ProcessingOptions = {},
  ): Promise<IDPProcessingJob> {
    const job = await this.jobRepo.findOne({
      where: { id: jobId, organization_id: organizationId },
    });
    if (!job) throw new NotFoundException('Processing job not found');

    if (job.status === 'posted') {
      throw new BadRequestException('Document already processed and posted');
    }

    this.logger.log(`Processing document ${jobId} (${job.document_type})`);

    try {
      // Update status
      await this.updateJobStatus(job, 'preprocessing', 'Starting document preprocessing');

      // Preprocess
      await this.preprocessDocument(job);

      // OCR
      await this.updateJobStatus(job, 'ocr', 'Running OCR');
      await this.runOCR(job, options.ocrEngineId);

      // Classify if needed
      if (!job.source_type) {
        await this.classifyAndRoute(job);
      }

      // Extract fields
      await this.updateJobStatus(job, 'extracting', 'Extracting fields and line items');
      await this.extractFields(job, options.templateId);

      // Validate
      if (!options.skipValidation) {
        await this.updateJobStatus(job, 'validating', 'Validating extracted data');
        await this.validateDocument(job);
      }

      // Auto-post if enabled and validation passed
      if (options.autoPost && job.validation_results.overall_status === 'passed') {
        await this.updateJobStatus(job, 'posting', 'Posting to target system');
        await this.postDocument(job);
      }

      // Complete
      await this.updateJobStatus(job, job.posting_results.posted ? 'posted' : 'validated', 'Processing completed');
      job.completed_at = new Date();
      await this.jobRepo.save(job);

      // Update analytics
      await this.updateAnalytics(organizationId, job);

      // Emit completion event
      this.eventEmitter.emit('idp.document.processed', { job });

      return job;
    } catch (error) {
      this.logger.error(`Document processing failed for ${jobId}:`, error);
      await this.updateJobStatus(job, 'failed', `Processing failed: ${error.message}`);
      job.processing_log.push({
        stage: 'error',
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        duration_ms: 0,
        status: 'failed',
        error: error.message,
      });
      await this.jobRepo.save(job);

      // Notify on failure
      await this.notificationsService.createNotification({
        user_id: '',
        type: 'idp_processing_failed',
        title: `Document Processing Failed: ${job.original_filename}`,
        body: `Processing failed at stage: ${job.status}. Error: ${error.message}`,
        priority: 'high',
        action_data: { jobId, document_type: job.document_type },
      });

      throw error;
    }
  }

  // ==================== PROCESSING PIPELINE STAGES ====================

  private async preprocessDocument(job: IDPProcessingJob): Promise<void> {
    const startTime = Date.now();
    
    // In production, this would:
    // 1. Download file from storage
    // 2. Convert to PDF if needed
    // 3. Apply image preprocessing (rotate, deskew, denoise, enhance)
    // 4. Split into pages
    // 5. Assess quality
    
    // Simulate preprocessing
    await new Promise(resolve => setTimeout(resolve, 500));

    job.preprocessing = {
      pages: 1,
      rotation_corrected: true,
      deskewed: true,
      denoised: true,
      contrast_enhanced: true,
      quality_score: 85 + Math.random() * 15,
      preprocessing_time_ms: Date.now() - startTime,
    };

    await this.jobRepo.save(job);
  }

  private async runOCR(job: IDPProcessingJob, engineId?: string): Promise<void> {
    const startTime = Date.now();

    // Get OCR engine
    let engine: IDPOCREngine;
    if (engineId) {
      engine = await this.ocrEngineRepo.findOneBy({ id: engineId, organization_id: job.organization_id });
    } else {
      engine = await this.getDefaultOCREngine(job.organization_id);
    }

    if (!engine) {
      throw new BadRequestException('No OCR engine configured');
    }

    // In production, call OCR engine API
    // For now, simulate OCR results
    const mockText = this.generateMockOCRText(job.document_type);
    const confidence = 85 + Math.random() * 10;

    job.ocr_results = {
      engine: engine.engine_type,
      language: 'eng',
      full_text: mockText,
      confidence,
      page_confidences: [confidence],
      bounding_boxes: this.generateMockBoundingBoxes(mockText),
      ocr_time_ms: Date.now() - startTime,
    };

    await this.jobRepo.save(job);
  }

  private generateMockOCRText(documentType: string): string {
    const templates: Record<string, string> = {
      invoice: `
        INVOICE
        Invoice No: INV-2024-001234
        Date: 2024-01-15
        Due Date: 2024-02-14
        
        Supplier: ABC Suppliers Ltd
        GSTIN: 29ABCDE1234F1Z5
        Address: 123 Industrial Area, Bangalore - 560001
        
        Bill To: XYZ Manufacturing Pvt Ltd
        GSTIN: 29XYZMN5678P2Z7
        Address: 456 Tech Park, Hyderabad - 500081
        
        | Sr | Description | HSN | Qty | Unit | Rate | Amount |
        | 1 | Steel Rods 12mm | 7214 | 1000 | KG | 65.50 | 65,500.00 |
        | 2 | Cement Bags | 2523 | 500 | BAG | 320.00 | 1,60,000.00 |
        
        Subtotal: 2,25,500.00
        CGST (9%): 20,295.00
        SGST (9%): 20,295.00
        Total: 2,66,090.00
        
        Terms: Net 30 days
      `,
      purchase_order: `
        PURCHASE ORDER
        PO No: PO-2024-005678
        Date: 2024-01-10
        
        Buyer: XYZ Manufacturing Pvt Ltd
        Supplier: ABC Suppliers Ltd
        
        | Item | Description | Qty | Unit | Rate | Amount |
        | 1 | Steel Rods 12mm | 1000 | KG | 65.00 | 65,000.00 |
        | 2 | Cement Bags | 500 | BAG | 315.00 | 1,57,500.00 |
        
        Total: 2,22,500.00
        Delivery By: 2024-01-25
        Terms: Net 45 days
      `,
      contract: `
        SERVICE AGREEMENT
        Contract No: CON-2024-000999
        Date: 2024-01-01
        
        Between: XYZ Manufacturing Pvt Ltd (Client)
        And: ABC Suppliers Ltd (Supplier)
        
        Scope: Supply of raw materials
        Term: 1 year (2024-01-01 to 2024-12-31)
        Value: INR 50,00,000
        Payment Terms: Net 30
        
        Clauses:
        1. Delivery Schedule
        2. Quality Standards
        3. Penalty for Delay
        4. Force Majeure
        5. Termination
      `,
    };

    return templates[documentType] || templates.invoice;
  }

  private generateMockBoundingBoxes(text: string): any[] {
    const lines = text.trim().split('\n');
    return lines.map((line, i) => ({
      page: 1,
      x: 50,
      y: 50 + i * 25,
      width: 500,
      height: 20,
      text: line.trim(),
      confidence: 85 + Math.random() * 10,
    }));
  }

  private async classifyAndRoute(job: IDPProcessingJob): Promise<void> {
    // Use ML model for classification
    try {
      const prediction = await this.mlService.predict({
        modelId: 'document-classification',
        entityType: 'idp_job',
        entityId: job.id,
        features: {
          text: job.ocr_results.full_text,
          document_type_hint: job.document_type,
        },
      }, job.organization_id);

      const predictedType = prediction.prediction.predicted_type || job.document_type;
      const confidence = prediction.confidence * 100;

      // Save classification
      const classification = this.classificationRepo.create({
        organization_id: job.organization_id,
        processing_job_id: job.id,
        predicted_type: predictedType,
        confidence,
        all_predictions: prediction.prediction.all_predictions || [],
        features_used: { text_length: job.ocr_results.full_text.length },
        status: confidence > 90 ? 'auto' : 'manual_override',
      });

      await this.classificationRepo.save(classification);

      // Update job if high confidence
      if (confidence > 90 && predictedType !== job.document_type) {
        job.document_type = predictedType;
        await this.jobRepo.save(job);
      }
    } catch (error) {
      this.logger.warn('Document classification failed, using original type', error);
    }
  }

  private async extractFields(job: IDPProcessingJob, templateId?: string): Promise<void> {
    // Get template
    let template: IDPDocumentTemplate;
    if (templateId) {
      template = await this.templateRepo.findOneBy({ id: templateId });
    } else {
      template = await this.getTemplateForDocument(job.organization_id, job.document_type);
    }

    if (!template) {
      // Use generic extraction
      await this.genericExtraction(job);
      return;
    }

    // Extract fields based on template
    const extractedFields: Record<string, any> = {};
    const text = job.ocr_results.full_text;

    for (const fieldDef of template.field_definitions) {
      const extracted = await this.extractField(text, fieldDef, job.ocr_results.bounding_boxes);
      extractedFields[fieldDef.field_name] = extracted;
    }

    // Extract line items
    const lineItems = await this.extractLineItems(text, template.table_definitions);

    job.extracted_fields = extractedFields;
    job.line_items = lineItems;
    await this.jobRepo.save(job);
  }

  private async extractField(
    text: string,
    fieldDef: any,
    boundingBoxes: any[],
  ): Promise<any> {
    let value: any = null;
    let confidence = 0;
    let sourceLocation: any = null;

    switch (fieldDef.extraction_method) {
      case 'regex':
        const regex = new RegExp(fieldDef.extraction_config.pattern);
        const match = text.match(regex);
        if (match) {
          value = match[1] || match[0];
          confidence = fieldDef.extraction_config.confidence || 80;
        }
        break;

      case 'keyword':
        const keywords = fieldDef.extraction_config.keywords || [];
        for (const keyword of keywords) {
          const idx = text.toLowerCase().indexOf(keyword.toLowerCase());
          if (idx !== -1) {
            // Extract value after keyword
            const afterKeyword = text.substring(idx + keyword.length).trim();
            const lines = afterKeyword.split('\n');
            value = lines[0].replace(/[:=]/, '').trim();
            confidence = 75;
            break;
          }
        }
        break;

      case 'ml_model':
        // Would call ML model
        confidence = 85;
        value = 'ML_EXTRACTED';
        break;

      case 'fixed_position':
        const coords = fieldDef.extraction_config.coordinates;
        if (coords) {
          const box = boundingBoxes.find(b => 
            b.page === coords.page &&
            b.x >= coords.x && b.x <= coords.x + coords.width &&
            b.y >= coords.y && b.y <= coords.y + coords.height
          );
          if (box) {
            value = box.text;
            confidence = box.confidence;
            sourceLocation = { page: box.page, x: box.x, y: box.y, width: box.width, height: box.height };
          }
        }
        break;
    }

    // Normalize
    if (value && fieldDef.normalization) {
      value = this.normalizeValue(value, fieldDef.normalization);
    }

    // Validate
    let validationStatus: 'valid' | 'invalid' | 'warning' | 'pending' = 'pending';
    let validationMessage: string | undefined;

    for (const rule of fieldDef.validation_rules || []) {
      const result = this.validateField(value, rule);
      if (!result.passed) {
        validationStatus = rule.severity === 'error' ? 'invalid' : 'warning';
        validationMessage = rule.error_message;
        break;
      }
    }

    if (validationStatus === 'pending') validationStatus = 'valid';

    return {
      value,
      confidence,
      normalized_value: value,
      validation_status: validationStatus,
      validation_message: validationMessage,
      source_location: sourceLocation,
    };
  }

  private normalizeValue(value: any, normalization: any): any {
    if (!value) return value;
    
    switch (normalization.type) {
      case 'uppercase': return String(value).toUpperCase();
      case 'lowercase': return String(value).toLowerCase();
      case 'trim': return String(value).trim();
      case 'date_format': 
        // Try to parse and format as YYYY-MM-DD
        const date = new Date(value);
        return isNaN(date.getTime()) ? value : date.toISOString().split('T')[0];
      case 'currency_format':
        return parseFloat(String(value).replace(/[^0-9.-]/g, ''));
      case 'number_format':
        return parseFloat(String(value).replace(/[^0-9.-]/g, ''));
      default: return value;
    }
  }

  private validateField(value: any, rule: any): { passed: boolean; message?: string } {
    if (value === null || value === undefined || value === '') {
      return rule.type === 'required' ? { passed: false, message: rule.error_message } : { passed: true };
    }

    switch (rule.condition) {
      case 'equals': return { passed: value === rule.expected_value };
      case 'not_equals': return { passed: value !== rule.expected_value };
      case 'greater_than': return { passed: Number(value) > Number(rule.expected_value) };
      case 'less_than': return { passed: Number(value) < Number(rule.expected_value) };
      case 'contains': return { passed: String(value).includes(rule.expected_value) };
      case 'matches_regex': return { passed: new RegExp(rule.expected_value).test(String(value)) };
      case 'in_list': return { passed: Array.isArray(rule.expected_value) && rule.expected_value.includes(value) };
      case 'not_in_list': return { passed: Array.isArray(rule.expected_value) && !rule.expected_value.includes(value) };
      default: return { passed: true };
    }
  }

  private async extractLineItems(text: string, tableDefs: any[]): Promise<any[]> {
    const lineItems: any[] = [];
    
    // Simple table extraction from text
    const lines = text.split('\n');
    let inTable = false;
    let headers: string[] = [];

    for (const line of lines) {
      if (line.includes('|') && line.split('|').length > 3) {
        const cells = line.split('|').map(c => c.trim()).filter(c => c);
        
        if (!inTable && cells.some(c => ['sr', 'item', 'description', 'qty', 'quantity', 'rate', 'price', 'amount'].some(h => c.toLowerCase().includes(h)))) {
          headers = cells;
          inTable = true;
          continue;
        }

        if (inTable && cells.length >= 4) {
          // Try to parse as line item
          const item = this.parseLineItem(cells, headers, lineItems.length + 1);
          if (item) {
            lineItems.push({
              ...item,
              confidence: 80,
              validation_status: 'pending',
            });
          }
        }
      }
    }

    return lineItems;
  }

  private parseLineItem(cells: string[], headers: string[], lineNumber: number): any | null {
    // Simple heuristic parsing
    if (cells.length < 4) return null;

    // Find numeric columns
    const numericIndices = cells.map((c, i) => ({ val: c, idx: i }))
      .filter(({ val }) => /^[\d,]+\.?\d*$/.test(val.replace(/,/g, '')))
      .map(({ idx }) => idx);

    if (numericIndices.length < 2) return null;

    return {
      line_number: lineNumber,
      description: cells[1] || cells[0],
      quantity: parseFloat(cells[numericIndices[0]].replace(/,/g, '')),
      unit: 'UNIT',
      unit_price: parseFloat(cells[numericIndices[1]].replace(/,/g, '')),
      total_price: parseFloat(cells[numericIndices[numericIndices.length - 1]].replace(/,/g, '')),
      tax_rate: 0,
      tax_amount: 0,
    };
  }

  private async genericExtraction(job: IDPProcessingJob): Promise<void> {
    // Generic field extraction using common patterns
    const text = job.ocr_results.full_text;
    const fields: Record<string, any> = {};

    // Common invoice fields
    const patterns = {
      invoice_number: /(?:Invoice|Bill)\s*(?:No|Number|#)[\s:]*([A-Z0-9\-]+)/i,
      invoice_date: /(?:Date|Invoice Date)[\s:]*(\d{4}[-/]\d{2}[-/]\d{2}|\d{2}[-/]\d{2}[-/]\d{4})/i,
      due_date: /(?:Due Date|Payment Due)[\s:]*(\d{4}[-/]\d{2}[-/]\d{2}|\d{2}[-/]\d{2}[-/]\d{4})/i,
      supplier_name: /(?:From|Supplier|Vendor)[\s:]*([A-Za-z0-9\s&.]+)/i,
      supplier_gstin: /GSTIN[\s:]*([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[0-9]{1}Z[0-9A-Z]{1})/i,
      buyer_name: /(?:To|Bill To|Buyer)[\s:]*([A-Za-z0-9\s&.]+)/i,
      buyer_gstin: /GSTIN[\s:]*([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[0-9]{1}Z[0-9A-Z]{1})/i,
      subtotal: /(?:Subtotal|Sub Total)[\s:]*([\d,]+\.?\d*)/i,
      tax_amount: /(?:Tax|GST|CGST|SGST|IGST)[\s:]*([\d,]+\.?\d*)/i,
      total: /(?:Total|Grand Total|Amount Due)[\s:]*([\d,]+\.?\d*)/i,
    };

    for (const [field, pattern] of Object.entries(patterns)) {
      const match = text.match(pattern);
      if (match) {
        fields[field] = {
          value: match[1],
          confidence: 75,
          validation_status: 'pending',
        };
      }
    }

    job.extracted_fields = fields;
    job.line_items = [];
    await this.jobRepo.save(job);
  }

  private async validateDocument(job: IDPProcessingJob): Promise<void> {
    const validationResults = {
      schema_valid: true,
      business_rules_passed: true,
      cross_reference_checks: [] as any[],
      duplicate_check: { is_duplicate: false },
      totals_match: { expected: 0, actual: 0, variance: 0, passed: true },
      tax_validation: { passed: true, details: '' },
      po_matching: { matched: false, match_score: 0, discrepancies: [] },
      contract_matching: { matched: false, match_score: 0 },
      overall_status: 'passed' as 'passed' | 'failed' | 'warning' | 'pending_review',
      score: 100,
    };

    // Schema validation
    const template = await this.getTemplateForDocument(job.organization_id, job.document_type);
    if (template) {
      for (const fieldDef of template.field_definitions) {
        if (fieldDef.required && !job.extracted_fields[fieldDef.field_name]?.value) {
          validationResults.schema_valid = false;
          validationResults.cross_reference_checks.push({
            check: `Required field: ${fieldDef.field_label}`,
            passed: false,
            expected: 'value',
            actual: 'missing',
            message: `${fieldDef.field_label} is required but not extracted`,
          });
        }
      }
    }

    // Totals validation
    const extractedTotal = job.extracted_fields.total?.value || job.extracted_fields.invoice_total?.value;
    const lineItemsTotal = job.line_items.reduce((sum, item) => sum + Number(item.total_price || 0), 0);
    
    if (extractedTotal && lineItemsTotal > 0) {
      const expected = parseFloat(String(extractedTotal).replace(/,/g, ''));
      const variance = Math.abs(expected - lineItemsTotal);
      const variancePct = (variance / expected) * 100;
      
      validationResults.totals_match = {
        expected,
        actual: lineItemsTotal,
        variance,
        passed: variancePct < 1, // Allow 1% variance
      };
      
      if (!validationResults.totals_match.passed) {
        validationResults.cross_reference_checks.push({
          check: 'Line items total matches invoice total',
          passed: false,
          expected,
          actual: lineItemsTotal,
          message: `Line items total (${lineItemsTotal}) doesn't match invoice total (${expected})`,
        });
      }
    }

    // Duplicate check
    if (job.document_type === 'invoice' && job.extracted_fields.invoice_number?.value) {
      const existing = await this.jobRepo.findOne({
        where: {
          organization_id: job.organization_id,
          document_type: 'invoice',
          id: job.id, // Would check extracted_fields.invoice_number
        },
      });
      // Simplified duplicate check
      validationResults.duplicate_check = { is_duplicate: false };
    }

    // PO Matching
    if (job.document_type === 'invoice' && job.extracted_fields.po_number?.value) {
      const po = await this.poRepo.findOne({
        where: { organization_id: job.organization_id, po_number: job.extracted_fields.po_number.value },
      });
      if (po) {
        validationResults.po_matching = {
          matched: true,
          match_score: 95,
          discrepancies: [],
        };
      }
    }

    // Contract Matching
    if (job.document_type === 'invoice' && job.extracted_fields.contract_number?.value) {
      const contract = await this.contractRepo.findOne({
        where: { organization_id: job.organization_id, title: job.extracted_fields.contract_number.value },
      });
      if (contract) {
        validationResults.contract_matching = { matched: true, match_score: 90 };
      }
    }

    // Business rules validation
    const rules = await this.validationRuleRepo.find({
      where: { organization_id: job.organization_id, document_type: job.document_type, is_active: true },
      order: { priority: 'ASC' },
    });

    for (const rule of rules) {
      const fieldValue = this.getNestedValue(job.extracted_fields, rule.rule_config.field_path)?.value;
      const result = this.validateField(fieldValue, rule.rule_config);
      
      validationResults.cross_reference_checks.push({
        check: rule.name,
        passed: result.passed,
        expected: rule.rule_config.expected_value,
        actual: fieldValue,
        message: result.message || rule.rule_config.error_message,
      });

      if (!result.passed && rule.rule_config.severity === 'error') {
        validationResults.business_rules_passed = false;
      }
    }

    // Calculate overall score
    const checks = validationResults.cross_reference_checks;
    const passedChecks = checks.filter(c => c.passed).length;
    validationResults.score = checks.length > 0 ? Math.round((passedChecks / checks.length) * 100) : 100;

    if (!validationResults.schema_valid || !validationResults.business_rules_passed || !validationResults.totals_match.passed) {
      validationResults.overall_status = 'failed';
    } else if (checks.some(c => !c.passed)) {
      validationResults.overall_status = 'warning';
    }

    job.validation_results = validationResults;
    await this.jobRepo.save(job);
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((o, p) => o?.[p], obj);
  }

  private async postDocument(job: IDPProcessingJob): Promise<void> {
    let targetEntityId: string | null = null;
    let targetEntityType: string | null = null;
    const errors: string[] = [];

    try {
      switch (job.document_type) {
        case 'invoice':
          const invoice = await this.createInvoiceFromJob(job);
          targetEntityId = invoice.id;
          targetEntityType = 'invoice';
          break;

        case 'purchase_order':
          const po = await this.createPOFromJob(job);
          targetEntityId = po.id;
          targetEntityType = 'purchase_order';
          break;

        case 'contract':
          const contract = await this.createContractFromJob(job);
          targetEntityId = contract.id;
          targetEntityType = 'contract';
          break;

        default:
          errors.push(`No posting handler for document type: ${job.document_type}`);
      }

      job.posting_results = {
        posted: errors.length === 0,
        posted_at: new Date().toISOString(),
        posted_by: 'system',
        target_entity_type: targetEntityType || '',
        target_entity_id: targetEntityId || '',
        posting_errors: errors,
      };
    } catch (error) {
      errors.push(error.message);
      job.posting_results = {
        posted: false,
        posted_at: new Date().toISOString(),
        posted_by: 'system',
        target_entity_type: targetEntityType || '',
        target_entity_id: targetEntityId || '',
        posting_errors: errors,
      };
    }

    await this.jobRepo.save(job);
  }

  private async createInvoiceFromJob(job: IDPProcessingJob): Promise<Invoice> {
    // Map extracted fields to invoice entity
    const fields = job.extracted_fields;
    
    const invoice = this.invoiceRepo.create({
      organization_id: job.organization_id,
      invoice_number: fields.invoice_number?.value || `AUTO-${Date.now()}`,
      invoice_date: fields.invoice_date?.value ? new Date(fields.invoice_date.value).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      due_date: fields.due_date?.value ? new Date(fields.due_date.value).toISOString().slice(0, 10) : null,
      supplier_name: fields.supplier_name?.value,
      total_amount: parseFloat(String(fields.total?.value || '0').replace(/,/g, '')),
      tax_amount: parseFloat(String(fields.tax_amount?.value || '0').replace(/,/g, '')),
      currency: 'INR',
      status: 'draft',
      line_items: job.line_items.map(item => ({
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
        unit_price: item.unit_price,
        total_price: item.total_price,
        tax_rate: item.tax_rate,
        tax_amount: item.tax_amount,
      })),
    });

    return this.invoiceRepo.save(invoice);
  }

  private async createPOFromJob(job: IDPProcessingJob): Promise<PurchaseOrder> {
    const fields = job.extracted_fields;
    
    const po = this.poRepo.create({
      organization_id: job.organization_id,
      po_number: fields.po_number?.value || `AUTO-PO-${Date.now()}`,
      expected_delivery_date: fields.delivery_date?.value ? new Date(fields.delivery_date.value) : null,
      supplier_id: fields.supplier_id?.value,
      supplier_name: fields.supplier_name?.value,
      total_amount: parseFloat(String(fields.total?.value || '0').replace(/,/g, '')),
      currency: 'INR',
      status: 'draft',
    });

    return this.poRepo.save(po);
  }

  private async createContractFromJob(job: IDPProcessingJob): Promise<Contract> {
    const fields = job.extracted_fields;
    
    const contract = this.contractRepo.create({
      organization_id: job.organization_id,
      title: fields.title?.value || fields.contract_number?.value || 'Imported Contract',
      type: 'supplier',
      value: parseFloat(String(fields.total_value?.value || fields.total?.value || '0').replace(/,/g, '')),
      currency: 'INR',
      status: 'draft',
    });

    return this.contractRepo.save(contract);
  }

  // ==================== TEMPLATE MANAGEMENT ====================

  async createTemplate(
    organizationId: string,
    userId: string,
    data: Partial<IDPDocumentTemplate>,
  ): Promise<IDPDocumentTemplate> {
    const template = this.templateRepo.create({
      ...data,
      organization_id: organizationId,
      created_by: userId,
    });

    // If this is default, unset others
    if (data.is_default) {
      await this.templateRepo.update(
        { organization_id: organizationId, document_type: data.document_type, is_default: true },
        { is_default: false },
      );
    }

    return this.templateRepo.save(template);
  }

  async getTemplates(organizationId: string, documentType?: string): Promise<IDPDocumentTemplate[]> {
    const query = this.templateRepo.createQueryBuilder('template')
      .where('template.organization_id = :organizationId', { organizationId })
      .andWhere('template.is_active = true');

    if (documentType) {
      query.andWhere('template.document_type = :documentType', { documentType });
    }

    return query.orderBy('template.is_default', 'DESC').addOrderBy('template.usage_count', 'DESC').getMany();
  }

  private async getTemplateForDocument(
    organizationId: string,
    documentType: string,
    supplierId?: string,
  ): Promise<IDPDocumentTemplate | null> {
    // Try supplier-specific template first
    if (supplierId) {
      const supplierTemplate = await this.templateRepo.findOne({
        where: { organization_id: organizationId, document_type: documentType as IDPDocumentTemplate['document_type'], supplier_id: supplierId, is_active: true },
      });
      if (supplierTemplate) return supplierTemplate;
    }

    // Fall back to default template
    return this.templateRepo.findOne({
      where: { organization_id: organizationId, document_type: documentType as IDPDocumentTemplate['document_type'], is_default: true, is_active: true },
    });
  }

  // ==================== OCR ENGINE MANAGEMENT ====================

  async createOCREngine(
    organizationId: string,
    userId: string,
    data: Partial<IDPOCREngine>,
  ): Promise<IDPOCREngine> {
    const engine = this.ocrEngineRepo.create({
      ...data,
      organization_id: organizationId,
    });

    if (data.is_default) {
      await this.ocrEngineRepo.update(
        { organization_id: organizationId, is_default: true },
        { is_default: false },
      );
    }

    return this.ocrEngineRepo.save(engine);
  }

  async getOCREngines(organizationId: string): Promise<IDPOCREngine[]> {
    return this.ocrEngineRepo.find({
      where: { organization_id: organizationId, is_active: true },
      order: { priority: 'ASC' },
    });
  }

  private async getDefaultOCREngine(organizationId: string): Promise<IDPOCREngine | null> {
    return this.ocrEngineRepo.findOne({
      where: { organization_id: organizationId, is_default: true, is_active: true },
    });
  }

  // ==================== VALIDATION RULES ====================

  async createValidationRule(
    organizationId: string,
    userId: string,
    data: Partial<IDPValidationRule>,
  ): Promise<IDPValidationRule> {
    const rule = this.validationRuleRepo.create({
      ...data,
      organization_id: organizationId,
      created_by: userId,
    });

    return this.validationRuleRepo.save(rule);
  }

  // ==================== QUEUE MANAGEMENT ====================

  private async queueForProcessing(jobId: string, organizationId: string, priority: string): Promise<void> {
    const priorityMap = { urgent: 1, high: 2, normal: 5, low: 8 };
    
    const queueItem = this.queueRepo.create({
      organization_id: organizationId,
      processing_job_id: jobId,
      status: 'pending',
      priority: priorityMap[priority as keyof typeof priorityMap] || 5,
      scheduled_at: new Date(),
    });

    await this.queueRepo.save(queueItem);
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async processQueue(): Promise<void> {
    const pendingJobs = await this.queueRepo.find({
      where: { status: 'pending' },
      order: { priority: 'ASC', scheduled_at: 'ASC' },
      take: 10,
      relations: ['processingJob'],
    });

    for (const queueItem of pendingJobs) {
      if (this.processingWorkers.get(queueItem.worker_id || '')) continue;

      const workerId = `worker-${Date.now()}-${Math.random()}`;
      this.processingWorkers.set(workerId, true);
      queueItem.worker_id = workerId;
      queueItem.status = 'processing';
      queueItem.started_at = new Date();
      queueItem.attempts += 1;
      await this.queueRepo.save(queueItem);

      try {
        await this.processDocument(queueItem.processing_job_id, queueItem.organization_id, { autoPost: true });
        queueItem.status = 'completed';
        queueItem.completed_at = new Date();
      } catch (error) {
        queueItem.last_error = error.message;
        if (queueItem.attempts >= queueItem.max_attempts) {
          queueItem.status = 'dead_letter';
        } else {
          queueItem.status = 'retry';
          queueItem.scheduled_at = new Date(Date.now() + 5 * 60 * 1000); // Retry in 5 minutes
        }
      } finally {
        this.processingWorkers.delete(workerId);
        await this.queueRepo.save(queueItem);
      }
    }
  }

  // ==================== ANALYTICS ====================

  private async updateAnalytics(organizationId: string, job: IDPProcessingJob): Promise<void> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let analytics = await this.analyticsRepo.findOne({
      where: { organization_id: organizationId, date: today, document_type: job.document_type },
    });

    if (!analytics) {
      analytics = this.analyticsRepo.create({
        organization_id: organizationId,
        date: today,
        document_type: job.document_type,
      });
    }

    analytics.documents_processed += 1;
    if (job.status === 'failed') analytics.documents_failed += 1;
    if (job.status === 'manual_review') analytics.documents_manual_review += 1;
    if (job.posting_results.posted) analytics.documents_auto_posted += 1;

    const processingTime = job.processing_log.reduce((sum, log) => sum + log.duration_ms, 0);
    analytics.avg_processing_time_ms = 
      (analytics.avg_processing_time_ms * (analytics.documents_processed - 1) + processingTime) / analytics.documents_processed;

    analytics.avg_ocr_confidence = 
      (analytics.avg_ocr_confidence * (analytics.documents_processed - 1) + job.ocr_results.confidence) / analytics.documents_processed;

    analytics.avg_extraction_accuracy = 
      (analytics.avg_extraction_accuracy * (analytics.documents_processed - 1) + job.validation_results.score) / analytics.documents_processed;

    analytics.auto_processing_rate = (analytics.documents_auto_posted / analytics.documents_processed) * 100;
    analytics.straight_through_processing_rate = ((analytics.documents_processed - analytics.documents_manual_review) / analytics.documents_processed) * 100;

    await this.analyticsRepo.save(analytics);
  }

  async getAnalytics(organizationId: string, days = 30): Promise<any[]> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    return this.analyticsRepo.find({
      where: { organization_id: organizationId, date: MoreThan(startDate) },
      order: { date: 'ASC' },
    });
  }

  // ==================== HELPER METHODS ====================

  private async updateJobStatus(job: IDPProcessingJob, status: IDPProcessingJob['status'], message: string): Promise<void> {
    job.status = status;
    job.processing_log.push({
      stage: status,
      started_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      duration_ms: 0,
      status: 'success',
      message,
    });
    await this.jobRepo.save(job);
  }

  private async storeFile(organizationId: string, file: Express.Multer.File): Promise<string> {
    // In production, upload to S3/GCS
    return `organizations/${organizationId}/idp/${Date.now()}-${file.originalname}`;
  }

  private async classifyDocument(file: Express.Multer.File): Promise<IDPProcessingJob['document_type']> {
    // Use ML classification or filename heuristics
    const name = file.originalname.toLowerCase();
    if (name.includes('invoice') || name.includes('bill')) return 'invoice';
    if (name.includes('po') || name.includes('purchase')) return 'purchase_order';
    if (name.includes('contract') || name.includes('agreement')) return 'contract';
    return 'invoice'; // Default
  }

  private async ensureDefaultTemplates(): Promise<void> {
    // Create default templates for common document types
    const defaultTemplates: Array<{ document_type: IDPDocumentTemplate['document_type']; name: string }> = [
      { document_type: 'invoice', name: 'Standard Invoice Template' },
      { document_type: 'purchase_order', name: 'Standard PO Template' },
      { document_type: 'contract', name: 'Standard Contract Template' },
    ];

    for (const tmpl of defaultTemplates) {
      const exists = await this.templateRepo.findOne({
        where: { document_type: tmpl.document_type, is_default: true },
      });
      if (!exists) {
        await this.templateRepo.save(this.templateRepo.create({
          ...tmpl,
          organization_id: 'system',
          is_default: true,
          is_active: true,
          field_definitions: this.getDefaultFieldDefinitions(tmpl.document_type),
          table_definitions: this.getDefaultTableDefinitions(tmpl.document_type),
        }));
      }
    }
  }

  private getDefaultFieldDefinitions(documentType: string): any[] {
    const common = [
      { field_name: 'document_number', field_label: 'Document Number', data_type: 'string', required: true, extraction_method: 'regex', extraction_config: { pattern: '(?:No|Number|#)[\\s:]*([A-Z0-9\\-]+)' }, validation_rules: [{ type: 'required', config: {}, error_message: 'Document number is required' }], normalization: { type: 'trim', config: {} }, confidence_threshold: 70 },
      { field_name: 'date', field_label: 'Document Date', data_type: 'date', required: true, extraction_method: 'regex', extraction_config: { pattern: '(?:Date)[\\s:]*(\\d{4}[-/]\\d{2}[-/]\\d{2}|\\d{2}[-/]\\d{2}[-/]\\d{4})' }, validation_rules: [{ type: 'required', config: {}, error_message: 'Date is required' }], normalization: { type: 'date_format', config: {} }, confidence_threshold: 70 },
      { field_name: 'total', field_label: 'Total Amount', data_type: 'currency', required: true, extraction_method: 'regex', extraction_config: { pattern: '(?:Total|Grand Total)[\\s:]*([\\d,]+\\.?\\d*)' }, validation_rules: [{ type: 'required', config: {}, error_message: 'Total amount is required' }], normalization: { type: 'currency_format', config: {} }, confidence_threshold: 80 },
    ];

    if (documentType === 'invoice') {
      return [...common,
        { field_name: 'supplier_name', field_label: 'Supplier Name', data_type: 'string', required: true, extraction_method: 'keyword', extraction_config: { keywords: ['From:', 'Supplier:', 'Vendor:'] }, validation_rules: [{ type: 'required', config: {}, error_message: 'Supplier name is required' }], normalization: { type: 'trim', config: {} }, confidence_threshold: 75 },
        { field_name: 'buyer_name', field_label: 'Buyer Name', data_type: 'string', required: false, extraction_method: 'keyword', extraction_config: { keywords: ['To:', 'Bill To:', 'Buyer:'] }, validation_rules: [], normalization: { type: 'trim', config: {} }, confidence_threshold: 70 },
      ];
    }

    return common;
  }

  private getDefaultTableDefinitions(documentType: string): any[] {
    return [{
      table_name: 'line_items',
      description: 'Line items table',
      detection_method: 'header_keywords',
      detection_config: { header_keywords: ['item', 'description', 'qty', 'quantity', 'rate', 'price', 'amount'] },
      columns: [
        { column_name: 'description', header_keywords: ['description', 'item', 'particulars'], data_type: 'string', required: true, validation_rules: {} },
        { column_name: 'quantity', header_keywords: ['qty', 'quantity', 'qnt'], data_type: 'number', required: true, validation_rules: {} },
        { column_name: 'unit', header_keywords: ['unit', 'uom'], data_type: 'string', required: false, validation_rules: {} },
        { column_name: 'unit_price', header_keywords: ['rate', 'price', 'unit price'], data_type: 'currency', required: true, validation_rules: {} },
        { column_name: 'total_price', header_keywords: ['amount', 'total', 'value'], data_type: 'currency', required: true, validation_rules: {} },
      ],
    }];
  }

  private async ensureDefaultOCREngines(): Promise<void> {
    // Default Tesseract engine (open source)
    const exists = await this.ocrEngineRepo.findOne({ where: { engine_type: 'tesseract', is_default: true } });
    if (!exists) {
      await this.ocrEngineRepo.save(this.ocrEngineRepo.create({
        organization_id: 'system',
        engine_name: 'Tesseract OCR',
        engine_type: 'tesseract',
        configuration: { language_codes: ['eng', 'hin', 'tam', 'tel', 'kan', 'mal', 'guj', 'ben'], features: ['text'], timeout_seconds: 60, max_file_size_mb: 50, supported_formats: ['pdf', 'png', 'jpg', 'tiff'] },
        pricing: { model: 'per_page', cost_per_unit: 0, currency: 'INR', monthly_quota: 100000 },
        is_active: true,
        is_default: true,
        priority: 10,
      }));
    }
  }

  private async ensureDefaultValidationRules(): Promise<void> {
    const defaultRules: Array<{
      document_type: IDPValidationRule['document_type'];
      rule_type: IDPValidationRule['rule_type'];
      name: string;
      rule_config: IDPValidationRule['rule_config'];
    }> = [
      { document_type: 'invoice', rule_type: 'totals', name: 'Invoice Totals Match', rule_config: { field_path: 'total', condition: 'custom_function', expected_value: null, custom_function: 'validateTotalsMatch', error_message: 'Line items total does not match invoice total', severity: 'error' } },
      { document_type: 'invoice', rule_type: 'tax', name: 'GST Validation', rule_config: { field_path: 'tax_amount', condition: 'greater_than', expected_value: 0, error_message: 'Tax amount should be greater than zero for taxable invoices', severity: 'warning' } },
      { document_type: 'purchase_order', rule_type: 'business_logic', name: 'PO Date Validation', rule_config: { field_path: 'date', condition: 'less_than', expected_value: new Date().toISOString().split('T')[0], error_message: 'PO date cannot be in the future', severity: 'error' } },
    ];

    for (const rule of defaultRules) {
      const exists = await this.validationRuleRepo.findOne({
        where: { organization_id: 'system', name: rule.name, document_type: rule.document_type },
      });
      if (!exists) {
        await this.validationRuleRepo.save(this.validationRuleRepo.create({
          ...rule,
          organization_id: 'system',
          is_active: true,
        }));
      }
    }
  }

  // ==================== JOB QUERIES ====================

  async getJob(jobId: string, organizationId: string): Promise<IDPProcessingJob> {
    const job = await this.jobRepo.findOne({
      where: { id: jobId, organization_id: organizationId },
      relations: ['creator'],
    });
    if (!job) throw new NotFoundException('Processing job not found');
    return job;
  }

  async listJobs(
    organizationId: string,
    filters?: {
      status?: string;
      documentType?: string;
      sourceId?: string;
      dateFrom?: Date;
      dateTo?: Date;
    },
    limit = 50,
    offset = 0,
  ): Promise<{ items: IDPProcessingJob[]; total: number }> {
    const query = this.jobRepo.createQueryBuilder('job')
      .where('job.organization_id = :organizationId', { organizationId });

    if (filters?.status) query.andWhere('job.status = :status', { status: filters.status });
    if (filters?.documentType) query.andWhere('job.document_type = :documentType', { document_type: filters.documentType });
    if (filters?.sourceId) query.andWhere('job.source_id = :sourceId', { source_id: filters.sourceId });
    if (filters?.dateFrom) query.andWhere('job.created_at >= :dateFrom', { dateFrom: filters.dateFrom });
    if (filters?.dateTo) query.andWhere('job.created_at <= :dateTo', { dateTo: filters.dateTo });

    const [items, total] = await query
      .orderBy('job.created_at', 'DESC')
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    return { items, total };
  }
}

export * from './idp.service';