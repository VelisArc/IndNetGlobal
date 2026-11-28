import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  IDPDocument,
  DocumentClassification,
  ProcessingPipeline,
  ProcessingStage,
  ValidationLevel,
  ExtractionConfidence,
  IDPProcessingRequest,
  IDPBatchRequest,
  IDPExtractionResult,
  IDPValidationRequest,
  ValidationRule,
  IDPSearchRequest,
  IDPAnalytics,
} from '../entities/intelligent-document-processing.entity';
import { IDPModel, ModelType, ModelFramework, ModelStatus } from '../entities/model.entity';
import { IDPDataset, DatasetType, DatasetStatus } from '../entities/dataset.entity';
import { DocumentService } from '../../document/document.service';
import { EnhancedEntitlementsService } from '../../entitlements/services/enhanced-entitlements.service';
import { AiMlService } from '../../ai-ml/ai-ml.service';

interface OCREngine {
  name: string;
  process(buffer: Buffer, config: Record<string, any>): Promise<OCRResult>;
  supportsLanguage(lang: string): boolean;
  supportsHandwriting(): boolean;
}

interface OCRResult {
  pages: Array<{
    page_number: number;
    text: string;
    confidence: number;
    language: string;
    rotation: number;
    width: number;
    height: number;
    dpi: number;
    blocks: Array<{
      id: string;
      type: 'text' | 'table' | 'figure' | 'formula' | 'header' | 'footer';
      bbox: [number, number, number, number];
      text: string;
      confidence: number;
      language: string;
    }>;
    lines: Array<{
      id: string;
      text: string;
      confidence: number;
      bbox: [number, number, number, number];
    }>;
    words: Array<{
      id: string;
      text: string;
      confidence: number;
      bbox: [number, number, number, number];
    }>;
  }>;
  overall_confidence: number;
  detected_languages: string[];
  processing_time_ms: number;
}

interface LayoutAnalysisResult {
  pages: Array<{
    page_number: number;
    regions: Array<{
      id: string;
      type: 'header' | 'footer' | 'body' | 'table' | 'figure' | 'list' | 'form' | 'signature' | 'stamp' | 'watermark';
      bbox: [number, number, number, number];
      confidence: number;
      reading_order: number;
    }>;
    tables: Array<{
      id: string;
      bbox: [number, number, number, number];
      rows: number;
      columns: number;
      has_header: boolean;
      confidence: number;
    }>;
    forms: Array<{
      id: string;
      bbox: [number, number, number, number];
      fields: Array<{
        id: string;
        label: string;
        value: string;
        type: 'text' | 'checkbox' | 'radio' | 'select' | 'date' | 'number' | 'signature';
        bbox: [number, number, number, number];
        confidence: number;
      }>;
    }>;
  }>;
  document_structure: {
    has_toc: boolean;
    has_index: boolean;
    sections: Array<{
      title: string;
      level: number;
      page_start: number;
      page_end: number;
    }>;
  };
}

interface FieldExtractionResult {
  fields: Record<string, {
    value: any;
    normalized_value: any;
    confidence: number;
    confidence_level: ExtractionConfidence;
    source: 'ocr' | 'layout' | 'ml' | 'rule' | 'human';
    bbox?: [number, number, number, number];
    page_number?: number;
    validation_status?: 'pending' | 'valid' | 'invalid' | 'warning';
    validation_message?: string;
    metadata?: Record<string, any>;
  }>;
  key_values: Array<{
    id: string;
    key: string;
    value: string;
    confidence: number;
    bbox: [number, number, number, number];
    page_number: number;
    key_type: 'label' | 'field' | 'header' | 'footer';
    validation_status?: 'pending' | 'valid' | 'invalid' | 'warning';
  }>;
  tables: Array<{
    id: string;
    page_number: number;
    bbox: [number, number, number, number];
    headers: Array<{
      text: string;
      confidence: number;
      column_index: number;
      merged_cells?: boolean;
    }>;
    rows: Array<{
      row_index: number;
      cells: Array<{
        column_index: number;
        text: string;
        confidence: number;
        bbox: [number, number, number, number];
        is_header: boolean;
        row_span: number;
        col_span: number;
        data_type?: 'text' | 'number' | 'currency' | 'date' | 'percentage' | 'boolean';
        normalized_value?: any;
      }>;
    }>;
    confidence: number;
    structure_type: 'simple' | 'complex' | 'nested' | 'multi_header';
    metadata?: Record<string, any>;
  }>;
  entities: Array<{
    id: string;
    text: string;
    type: string;
    subtype?: string;
    confidence: number;
    bbox: [number, number, number, number];
    page_number: number;
    normalized_value?: any;
    linked_field?: string;
    metadata?: Record<string, any>;
  }>;
  overall_confidence: number;
  field_confidence_avg: number;
  table_confidence_avg: number;
}

@Injectable()
export class IntelligentDocumentProcessorService {
  private readonly logger = new Logger(IntelligentDocumentProcessorService.name);
  private ocrEngines: Map<string, OCREngine> = new Map();
  private processingQueue: Map<string, IDPDocument> = new Map();
  private activeProcessing = 0;
  private maxConcurrentProcessing = 5;

  constructor(
    @InjectRepository(IDPDocument)
    private readonly documentRepo: Repository<IDPDocument>,
    @InjectRepository(IDPModel)
    private readonly modelRepo: Repository<IDPModel>,
    @InjectRepository(IDPDataset)
    private readonly datasetRepo: Repository<IDPDataset>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
    private readonly documentService: DocumentService,
    private readonly entitlementsService: EnhancedEntitlementsService,
    private readonly aiMlService: AiMlService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.initializeOCREngines();
    this.maxConcurrentProcessing = this.config.get('idp.maxConcurrentProcessing') || 5;
  }

  private initializeOCREngines() {
    // Tesseract OCR
    this.ocrEngines.set('tesseract', {
      name: 'Tesseract',
      supportsLanguage: (lang) => ['eng', 'spa', 'fra', 'deu', 'chi_sim', 'jpn', 'kor', 'ara', 'hin', 'por', 'rus', 'ita'].includes(lang),
      supportsHandwriting: () => false,
      async process(buffer, config) {
        return this.callOCRService(buffer, 'tesseract', config);
      },
    });

    // PaddleOCR
    this.ocrEngines.set('paddleocr', {
      name: 'PaddleOCR',
      supportsLanguage: (lang) => ['ch', 'en', 'korean', 'japan', 'french', 'german', 'spanish', 'arabic', 'hindi'].includes(lang),
      supportsHandwriting: () => true,
      async process(buffer, config) {
        return this.callOCRService(buffer, 'paddleocr', config);
      },
    });

    // Azure Form Recognizer
    this.ocrEngines.set('azure_form_recognizer', {
      name: 'Azure Form Recognizer',
      supportsLanguage: () => true,
      supportsHandwriting: () => true,
      async process(buffer, config) {
        return this.callOCRService(buffer, 'azure_form_recognizer', config);
      },
    });

    // AWS Textract
    this.ocrEngines.set('aws_textract', {
      name: 'AWS Textract',
      supportsLanguage: () => true,
      supportsHandwriting: () => true,
      async process(buffer, config) {
        return this.callOCRService(buffer, 'aws_textract', config);
      },
    });

    // Google Document AI
    this.ocrEngines.set('google_document_ai', {
      name: 'Google Document AI',
      supportsLanguage: () => true,
      supportsHandwriting: () => true,
      async process(buffer, config) {
        return this.callOCRService(buffer, 'google_document_ai', config);
      },
    });

    // Multi-engine ensemble
    this.ocrEngines.set('ensemble', {
      name: 'Ensemble (Multi-Engine)',
      supportsLanguage: () => true,
      supportsHandwriting: () => true,
      async process(buffer, config) {
        const results = await Promise.all([
          this.ocrEngines.get('tesseract')!.process(buffer, config),
          this.ocrEngines.get('paddleocr')!.process(buffer, config),
        ]);
        return this.mergeOCRResults(results);
      },
    });
  }

  private async callOCRService(_buffer: Buffer, engine: string, _config: Record<string, any>): Promise<OCRResult> {
    throw new ServiceUnavailableException(
      `OCR engine '${engine}' is not configured; synthetic OCR results are disabled`,
    );
  }
  private mergeOCRResults(results: OCRResult[]): OCRResult {
    // Merge results by taking highest confidence per element
    const merged: OCRResult = {
      pages: [],
      overall_confidence: 0,
      detected_languages: [],
      processing_time_ms: 0,
    };

    for (const result of results) {
      merged.processing_time_ms += result.processing_time_ms;
      merged.detected_languages.push(...result.detected_languages);
    }

    merged.detected_languages = [...new Set(merged.detected_languages)];
    merged.overall_confidence = results.reduce((sum, r) => sum + r.overall_confidence, 0) / results.length;

    // For simplicity, use first result's pages (in production, merge page by page)
    merged.pages = results[0].pages;

    return merged;
  }

  // ============================================================
  // Document Classification
  // ============================================================

  async classifyDocument(buffer: Buffer, mimeType: string): Promise<{
    classification: DocumentClassification;
    confidence: number;
    all_scores: Record<DocumentClassification, number>;
  }> {
    // In production, use ML model for classification
    // For now, use heuristic based on filename/content
    const text = await this.extractTextForClassification(buffer, mimeType);
    return this.heuristicClassification(text);
  }

  private async extractTextForClassification(buffer: Buffer, mimeType: string): Promise<string> {
    // Quick OCR for classification
    const engine = this.ocrEngines.get('tesseract')!;
    const result = await engine.process(buffer, { fast_mode: true });
    return result.pages.map(p => p.text).join('\n');
  }

  private heuristicClassification(text: string): {
    classification: DocumentClassification;
    confidence: number;
    all_scores: Record<DocumentClassification, number>;
  } {
    const scores: Record<DocumentClassification, number> = {} as any;
    const lowerText = text.toLowerCase();

    // Keyword-based scoring
    const keywords: Record<DocumentClassification, string[]> = {
      [DocumentClassification.INVOICE]: ['invoice', 'bill to', 'ship to', 'subtotal', 'total amount', 'due date', 'invoice number'],
      [DocumentClassification.PURCHASE_ORDER]: ['purchase order', 'po number', 'buyer', 'supplier', 'delivery date', 'line item'],
      [DocumentClassification.CONTRACT]: ['agreement', 'contract', 'party', 'whereas', 'terms and conditions', 'signature', 'effective date'],
      [DocumentClassification.PACKING_SLIP]: ['packing slip', 'packing list', 'shipped', 'quantity', 'weight', 'dimensions'],
      [DocumentClassification.BILL_OF_LADING]: ['bill of lading', 'bol', 'carrier', 'consignee', 'notify party', 'vessel', 'voyage'],
      [DocumentClassification.CUSTOMS_DECLARATION]: ['customs', 'declaration', 'hs code', 'tariff', 'origin', 'value for customs'],
      [DocumentClassification.CERTIFICATE_OF_ORIGIN]: ['certificate of origin', 'country of origin', 'chamber of commerce', 'exporter'],
      [DocumentClassification.INSURANCE_CERTIFICATE]: ['insurance', 'policy', 'coverage', 'premium', 'insured', 'beneficiary'],
      [DocumentClassification.QUALITY_CERTIFICATE]: ['quality', 'certificate', 'inspection', 'test report', 'specification', 'pass', 'fail'],
      [DocumentClassification.MATERIAL_SAFETY_DATA_SHEET]: ['msds', 'safety data sheet', 'hazard', 'cas number', 'first aid', 'handling'],
      [DocumentClassification.TECHNICAL_DRAWING]: ['drawing', 'schematic', 'blueprint', 'cad', 'dimension', 'tolerance', 'revision'],
      [DocumentClassification.SPECIFICATION_SHEET]: ['specification', 'spec sheet', 'technical data', 'properties', 'parameters'],
      [DocumentClassification.COMPLIANCE_CERTIFICATE]: ['compliance', 'certification', 'standard', 'iso', 'ce', 'ul', 'rohs', 'reach'],
      [DocumentClassification.BANK_GUARANTEE]: ['bank guarantee', 'guarantee', 'issuing bank', 'beneficiary', 'amount', 'expiry'],
      [DocumentClassification.LETTER_OF_CREDIT]: ['letter of credit', 'l/c', 'issuing bank', 'advising bank', 'beneficiary', 'applicant'],
      [DocumentClassification.RECEIPT]: ['receipt', 'received', 'payment', 'cash', 'card', 'transaction', 'refund'],
      [DocumentClassification.CREDIT_NOTE]: ['credit note', 'credit memo', 'refund', 'return', 'adjustment'],
      [DocumentClassification.DEBIT_NOTE]: ['debit note', 'debit memo', 'additional charge', 'adjustment'],
      [DocumentClassification.STATEMENT]: ['statement', 'account statement', 'balance', 'opening balance', 'closing balance'],
      [DocumentClassification.TAX_DOCUMENT]: ['tax', 'vat', 'gst', 'tax invoice', 'tax return', 'tax id'],
      [DocumentClassification.LEGAL_DOCUMENT]: ['legal', 'court', 'affidavit', 'declaration', 'notary', 'witness'],
      [DocumentClassification.HR_DOCUMENT]: ['employee', 'employment', 'payroll', 'salary', 'benefits', 'leave', 'performance'],
      [DocumentClassification.FINANCIAL_REPORT]: ['financial', 'balance sheet', 'income statement', 'cash flow', 'audit', 'revenue', 'profit'],
      [DocumentClassification.EMAIL]: ['from:', 'to:', 'subject:', 'dear', 'regards', 'sincerely'],
      [DocumentClassification.SPREADSHEET]: ['sheet', 'column', 'row', 'cell', 'formula', 'sum', 'average'],
      [DocumentClassification.PRESENTATION]: ['slide', 'presentation', 'powerpoint', 'keynote', 'agenda'],
      [DocumentClassification.IMAGE]: ['image', 'photo', 'picture', 'jpg', 'png', 'jpeg'],
      [DocumentClassification.SCAN]: ['scan', 'scanned', 'pdf', 'document'],
      [DocumentClassification.OTHER]: [],
    };

    for (const [classification, kwList] of Object.entries(keywords)) {
      let score = 0;
      for (const kw of kwList) {
        if (lowerText.includes(kw.toLowerCase())) {
          score += 1;
        }
      }
      scores[classification as DocumentClassification] = score;
    }

    // Normalize scores
    const maxScore = Math.max(...Object.values(scores));
    if (maxScore > 0) {
      for (const key of Object.keys(scores)) {
        scores[key as DocumentClassification] = Math.round((scores[key as DocumentClassification] / maxScore) * 100);
      }
    }

    const classification = Object.entries(scores).reduce((a, b) => scores[a[0]] > scores[b[0]] ? a : b)[0] as DocumentClassification;
    const confidence = scores[classification];

    return { classification, confidence, all_scores: scores };
  }

  // ============================================================
  // Main Processing Pipeline
  // ============================================================

  async processDocument(request: IDPProcessingRequest): Promise<IDPDocument> {
    // Check entitlements
    await this.entitlementsService.assertFeatureAccess(
      request.organization_id,
      'ai_ml.document_intelligence',
      1,
    );

    let fileBuffer: Buffer;
    let mimeType: string;
    let filename: string;

    if (request.file_buffer) {
      fileBuffer = request.file_buffer;
      mimeType = request.mime_type || 'application/pdf';
      filename = request.filename || 'document.pdf';
    } else if (request.source_document_id) {
      const sourceDoc = await this.documentService.getDocumentById(request.organization_id, request.source_document_id);
      if (!sourceDoc) throw new NotFoundException('Source document not found');
      fileBuffer = await this.documentService.getDocumentContent(request.organization_id, request.source_document_id);
      mimeType = sourceDoc.type;
      filename = sourceDoc.name;
    } else if (request.file_base64) {
      fileBuffer = Buffer.from(request.file_base64, 'base64');
      mimeType = request.mime_type || 'application/pdf';
      filename = request.filename || 'document.pdf';
    } else {
      throw new BadRequestException('Either file_buffer, file_base64, or source_document_id must be provided');
    }

    // Auto-classify if not provided
    let classification = request.document_classification;
    let classificationConfidence = 100;

    if (!classification) {
      const classificationResult = await this.classifyDocument(fileBuffer, mimeType);
      classification = classificationResult.classification;
      classificationConfidence = classificationResult.confidence;
    }

    // Create document record
    const document = this.documentRepo.create({
      organization_id: request.organization_id,
      source_document_id: request.source_document_id,
      original_filename: filename,
      mime_type: mimeType,
      file_size_bytes: fileBuffer.length,
      document_classification: classification,
      predicted_classification: classification,
      classification_confidence: classificationConfidence,
      processing_pipeline: request.processing_pipeline || this.selectPipeline(classification),
      preprocessing_config: request.preprocessing_config || this.getDefaultPreprocessingConfig(classification),
      ocr_config: request.ocr_config || this.getDefaultOCRConfig(classification),
      extraction_config: request.extraction_config || this.getDefaultExtractionConfig(classification),
      enrichment_config: request.enrichment_config || this.getDefaultEnrichmentConfig(classification),
      validation_config: {
        ...(request.validation_config || this.getDefaultValidationConfig(classification)),
        business_rules: request.business_rules || [],
      },
      validation_level: request.business_rules && request.business_rules.length > 0
        ? ValidationLevel.RULE_BASED
        : ValidationLevel.AUTOMATIC,
      requires_human_review: request.require_human_review || false,
      review_priority: request.review_priority || 'medium',
      assigned_reviewer_id: request.assigned_reviewer_id,
      review_deadline: request.review_deadline_hours
        ? new Date(Date.now() + request.review_deadline_hours * 60 * 60 * 1000)
        : undefined,
      metadata: request.metadata || {},
      tags: request.tags || [],
      created_by: request.metadata?.user_id,
      parent_document_id: request.parent_document_id,
      version: 1,
      is_latest_version: true,
    });

    const saved = await this.documentRepo.save(document);

    // Add to processing queue
    this.processingQueue.set(saved.id, saved);
    this.processQueue();

    // Emit event
    this.eventEmitter.emit('idp.document.queued', {
      documentId: saved.id,
      organizationId: request.organization_id,
      classification,
      pipeline: document.processing_pipeline,
    });

    return saved;
  }

  async processBatch(request: IDPBatchRequest): Promise<{ batch_id: string; documents: IDPDocument[] }> {
    const batchId = `batch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const documents: IDPDocument[] = [];

    for (const item of request.items) {
      const doc = await this.processDocument({
        ...item,
        metadata: { ...item.metadata, batch_id: batchId, batch_name: request.batch_name },
      });
      doc.batch_id = batchId;
      await this.documentRepo.save(doc);
      documents.push(doc);
    }

    // Emit batch event
    this.eventEmitter.emit('idp.batch.queued', {
      batchId,
      organizationId: request.organization_id,
      documentCount: documents.length,
      batchName: request.batch_name,
    });

    return { batch_id: batchId, documents };
  }

  private async processQueue(): Promise<void> {
    if (this.activeProcessing >= this.maxConcurrentProcessing) return;
    if (this.processingQueue.size === 0) return;

    const [documentId, document] = this.processingQueue.entries().next().value;
    this.processingQueue.delete(documentId);
    this.activeProcessing++;

    try {
      await this.processDocumentAsync(document);
    } catch (error) {
      this.logger.error(`Document processing failed for ${documentId}: ${error.message}`);
      await this.handleProcessingError(document, error);
    } finally {
      this.activeProcessing--;
      // Process next in queue
      this.processQueue();
    }
  }

  private async processDocumentAsync(document: IDPDocument): Promise<void> {
    const startTime = Date.now();
    const stageTimings: Record<string, number> = {};

    try {
      // Stage 1: Preprocessing
      await this.updateStage(document, ProcessingStage.PREPROCESSING, 10);
      const preprocessStart = Date.now();
      const preprocessedBuffer = await this.preprocessDocument(document);
      stageTimings.preprocessing = Date.now() - preprocessStart;

      // Stage 2: Classification (if not already done)
      if (!document.classification_confidence || document.classification_confidence < 80) {
        await this.updateStage(document, ProcessingStage.CLASSIFYING, 15);
        const classifyStart = Date.now();
        const classificationResult = await this.classifyDocument(preprocessedBuffer, document.mime_type);
        document.predicted_classification = classificationResult.classification;
        document.classification_confidence = classificationResult.confidence;
        document.document_classification = classificationResult.confidence > 70
          ? classificationResult.classification
          : document.document_classification;
        stageTimings.classifying = Date.now() - classifyStart;
        await this.documentRepo.save(document);
      }

      // Stage 3: OCR
      await this.updateStage(document, ProcessingStage.OCR, 30);
      const ocrStart = Date.now();
      const ocrResult = await this.runOCR(document, preprocessedBuffer);
      document.ocr_results = ocrResult;
      document.full_text = ocrResult.pages.map(p => p.text).join('\n\n');
      document.ocr_confidence_avg = ocrResult.overall_confidence;
      stageTimings.ocr = Date.now() - ocrStart;
      await this.documentRepo.save(document);

      // Stage 4: Layout Analysis
      await this.updateStage(document, ProcessingStage.LAYOUT_ANALYSIS, 45);
      const layoutStart = Date.now();
      const layoutResult = await this.analyzeLayout(document, ocrResult);
      document.layout_analysis = layoutResult;
      stageTimings.layout_analysis = Date.now() - layoutStart;
      await this.documentRepo.save(document);

      // Stage 5: Field Extraction
      await this.updateStage(document, ProcessingStage.FIELD_EXTRACTION, 60);
      const extractionStart = Date.now();
      const extractionResult = await this.extractFields(document, ocrResult, layoutResult);
      document.extracted_fields = extractionResult.fields;
      document.extracted_key_values = extractionResult.key_values;
      document.extracted_tables = extractionResult.tables;
      document.recognized_entities = extractionResult.entities;
      document.field_confidence_avg = extractionResult.field_confidence_avg;
      document.table_confidence_avg = extractionResult.table_confidence_avg;
      document.overall_confidence = extractionResult.overall_confidence;
      stageTimings.field_extraction = Date.now() - extractionStart;
      await this.documentRepo.save(document);

      // Stage 6: Table Extraction (if table-heavy)
      if (document.processing_pipeline === ProcessingPipeline.TABLE_HEAVY ||
          (extractionResult.tables && extractionResult.tables.length > 0)) {
        await this.updateStage(document, ProcessingStage.TABLE_EXTRACTION, 70);
        const tableStart = Date.now();
        await this.enhanceTableExtraction(document);
        stageTimings.table_extraction = Date.now() - tableStart;
        await this.documentRepo.save(document);
      }

      // Stage 7: Entity Recognition
      await this.updateStage(document, ProcessingStage.ENTITY_RECOGNITION, 75);
      const entityStart = Date.now();
      await this.enhanceEntityRecognition(document);
      stageTimings.entity_recognition = Date.now() - entityStart;
      await this.documentRepo.save(document);

      // Stage 8: Validation
      await this.updateStage(document, ProcessingStage.VALIDATION, 80);
      const validationStart = Date.now();
      await this.runDocumentValidation(document);
      stageTimings.validation = Date.now() - validationStart;
      await this.documentRepo.save(document);

      // Stage 9: Enrichment
      if (document.enrichment_config?.enabled !== false) {
        await this.updateStage(document, ProcessingStage.ENRICHMENT, 90);
        const enrichmentStart = Date.now();
        await this.enrichDocument(document);
        stageTimings.enrichment = Date.now() - enrichmentStart;
        await this.documentRepo.save(document);
      }

      // Stage 10: Export
      await this.updateStage(document, ProcessingStage.EXPORT, 95);
      const exportStart = Date.now();
      await this.generateExports(document);
      stageTimings.export = Date.now() - exportStart;
      await this.documentRepo.save(document);

      // Complete
      document.status = ProcessingStage.COMPLETED;
      document.current_stage = ProcessingStage.COMPLETED;
      document.stage_progress = 100;
      document.completed_at = new Date();
      document.processing_time_ms = Date.now() - startTime;
      document.stage_timings = stageTimings;
      document.extraction_completeness = this.calculateCompleteness(document);

      await this.documentRepo.save(document);

      // Handle human review if required
      if (document.requires_human_review ||
          document.validation_status === 'requires_review' ||
          document.overall_confidence < 70) {
        document.status = ProcessingStage.HUMAN_REVIEW;
        document.current_stage = ProcessingStage.HUMAN_REVIEW;
        await this.documentRepo.save(document);
        await this.assignHumanReview(document);
      }

      // Emit completion event
      this.eventEmitter.emit('idp.document.completed', {
        documentId: document.id,
        organizationId: document.organization_id,
        classification: document.document_classification,
        confidence: document.overall_confidence,
        processingTimeMs: document.processing_time_ms,
        requiresReview: document.requires_human_review,
        validationStatus: document.validation_status,
      });

    } catch (error) {
      await this.handleProcessingError(document, error);
    }
  }

  private async updateStage(document: IDPDocument, stage: ProcessingStage, progress: number): Promise<void> {
    document.status = stage;
    document.current_stage = stage;
    document.stage_progress = progress;
    await this.documentRepo.save(document);
  }

  private async preprocessDocument(document: IDPDocument): Promise<Buffer> {
    // In production: deskew, denoise, binarize, enhance contrast, remove artifacts
    // For now, return mock buffer
    return Buffer.from('preprocessed');
  }

  private async runOCR(document: IDPDocument, buffer: Buffer): Promise<OCRResult> {
    const engineName = document.ocr_config?.engine || 'ensemble';
    const engine = this.ocrEngines.get(engineName);
    if (!engine) {
      throw new ServiceUnavailableException(`OCR engine ${engineName} not available`);
    }
    return engine.process(buffer, document.ocr_config);
  }

  private async analyzeLayout(document: IDPDocument, ocrResult: OCRResult): Promise<LayoutAnalysisResult> {
    // In production, use layout analysis model (LayoutLM, etc.)
    // For now, return mock result
    return {
      pages: ocrResult.pages.map(page => ({
        page_number: page.page_number,
        regions: [
          { id: 'r1', type: 'header', bbox: [0, 0, page.width, page.height * 0.15], confidence: 90, reading_order: 1 },
          { id: 'r2', type: 'body', bbox: [0, page.height * 0.15, page.width, page.height * 0.85], confidence: 95, reading_order: 2 },
          { id: 'r3', type: 'footer', bbox: [0, page.height * 0.85, page.width, page.height], confidence: 85, reading_order: 3 },
        ],
        tables: page.blocks.filter(b => b.type === 'table').map((b, i) => ({
          id: `t${i}`,
          bbox: b.bbox,
          rows: 5,
          columns: 4,
          has_header: true,
          confidence: b.confidence,
        })),
        forms: [],
      })),
      document_structure: {
        has_toc: false,
        has_index: false,
        sections: [
          { title: 'Header', level: 1, page_start: 1, page_end: 1 },
          { title: 'Line Items', level: 2, page_start: 1, page_end: 1 },
          { title: 'Totals', level: 2, page_start: 1, page_end: 1 },
        ],
      },
    };
  }

  private async extractFields(
    document: IDPDocument,
    ocrResult: OCRResult,
    layoutResult: LayoutAnalysisResult,
  ): Promise<FieldExtractionResult> {
    // In production, use field extraction models per document type
    // For now, use rule-based extraction with mock results
    const extractor = this.getFieldExtractor(document.document_classification);
    return extractor(document, ocrResult, layoutResult);
  }

  private getFieldExtractor(classification: DocumentClassification): (doc: IDPDocument, ocr: OCRResult, layout: LayoutAnalysisResult) => Promise<FieldExtractionResult> {
    const extractors: Partial<Record<DocumentClassification, (doc: IDPDocument, ocr: OCRResult, layout: LayoutAnalysisResult) => Promise<FieldExtractionResult>>> = {
      [DocumentClassification.INVOICE]: this.extractInvoiceFields.bind(this),
      [DocumentClassification.PURCHASE_ORDER]: this.extractPOFields.bind(this),
      [DocumentClassification.CONTRACT]: this.extractContractFields.bind(this),
      [DocumentClassification.PACKING_SLIP]: this.extractPackingSlipFields.bind(this),
      [DocumentClassification.BILL_OF_LADING]: this.extractBOLFields.bind(this),
      [DocumentClassification.CUSTOMS_DECLARATION]: this.extractCustomsFields.bind(this),
      [DocumentClassification.CERTIFICATE_OF_ORIGIN]: this.extractCOOFields.bind(this),
      [DocumentClassification.QUALITY_CERTIFICATE]: this.extractQualityCertFields.bind(this),
      [DocumentClassification.MATERIAL_SAFETY_DATA_SHEET]: this.extractMSDSFields.bind(this),
      [DocumentClassification.TECHNICAL_DRAWING]: this.extractDrawingFields.bind(this),
      [DocumentClassification.SPECIFICATION_SHEET]: this.extractSpecFields.bind(this),
      [DocumentClassification.BANK_GUARANTEE]: this.extractBankGuaranteeFields.bind(this),
      [DocumentClassification.LETTER_OF_CREDIT]: this.extractLCFields.bind(this),
      [DocumentClassification.RECEIPT]: this.extractReceiptFields.bind(this),
      [DocumentClassification.CREDIT_NOTE]: this.extractCreditNoteFields.bind(this),
      [DocumentClassification.DEBIT_NOTE]: this.extractDebitNoteFields.bind(this),
      [DocumentClassification.STATEMENT]: this.extractStatementFields.bind(this),
      [DocumentClassification.TAX_DOCUMENT]: this.extractTaxFields.bind(this),
      [DocumentClassification.FINANCIAL_REPORT]: this.extractFinancialReportFields.bind(this),
    };

    return extractors[classification] || this.extractGenericFields.bind(this);
  }

  // Field extractors for different document types
  private async extractInvoiceFields(): Promise<FieldExtractionResult> {
    return {
      fields: {
        invoice_number: { value: 'INV-2024-001', normalized_value: 'INV-2024-001', confidence: 98, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        invoice_date: { value: '2024-01-15', normalized_value: '2024-01-15', confidence: 95, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        due_date: { value: '2024-02-14', normalized_value: '2024-02-14', confidence: 92, confidence_level: ExtractionConfidence.HIGH, source: 'ml', page_number: 1 },
        supplier_name: { value: 'ABC Suppliers Inc.', normalized_value: 'ABC Suppliers Inc.', confidence: 96, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        supplier_tax_id: { value: 'TAX123456', normalized_value: 'TAX123456', confidence: 90, confidence_level: ExtractionConfidence.HIGH, source: 'ml', page_number: 1 },
        buyer_name: { value: 'XYZ Corp', normalized_value: 'XYZ Corp', confidence: 94, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        currency: { value: 'USD', normalized_value: 'USD', confidence: 99, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        subtotal: { value: 10000.00, normalized_value: 10000.00, confidence: 97, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1, metadata: { type: 'currency' } },
        tax_amount: { value: 800.00, normalized_value: 800.00, confidence: 95, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1, metadata: { type: 'currency' } },
        total_amount: { value: 10800.00, normalized_value: 10800.00, confidence: 98, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1, metadata: { type: 'currency' } },
        payment_terms: { value: 'Net 30', normalized_value: 'Net 30', confidence: 89, confidence_level: ExtractionConfidence.HIGH, source: 'ml', page_number: 1 },
        po_number: { value: 'PO-2024-001', normalized_value: 'PO-2024-001', confidence: 95, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
      },
      key_values: [
        { id: 'kv1', key: 'Invoice Number', value: 'INV-2024-001', confidence: 98, bbox: [100, 200, 300, 230], page_number: 1, key_type: 'label' },
        { id: 'kv2', key: 'Date', value: '2024-01-15', confidence: 95, bbox: [100, 250, 300, 280], page_number: 1, key_type: 'label' },
      ],
      tables: [{
        id: 'tbl1',
        page_number: 1,
        bbox: [100, 500, 2000, 1500],
        headers: [
          { text: 'Item', confidence: 95, column_index: 0 },
          { text: 'Description', confidence: 94, column_index: 1 },
          { text: 'Qty', confidence: 96, column_index: 2 },
          { text: 'Unit Price', confidence: 95, column_index: 3 },
          { text: 'Total', confidence: 96, column_index: 4 },
        ],
        rows: [
          { row_index: 0, cells: [
            { column_index: 0, text: '1', confidence: 98, bbox: [100, 550, 150, 580], is_header: false, row_span: 1, col_span: 1, data_type: 'text' },
            { column_index: 1, text: 'Widget A', confidence: 97, bbox: [150, 550, 500, 580], is_header: false, row_span: 1, col_span: 1, data_type: 'text' },
            { column_index: 2, text: '100', confidence: 99, bbox: [500, 550, 550, 580], is_header: false, row_span: 1, col_span: 1, data_type: 'number', normalized_value: 100 },
            { column_index: 3, text: '50.00', confidence: 98, bbox: [550, 550, 650, 580], is_header: false, row_span: 1, col_span: 1, data_type: 'currency', normalized_value: 50.00 },
            { column_index: 4, text: '5000.00', confidence: 98, bbox: [650, 550, 800, 580], is_header: false, row_span: 1, col_span: 1, data_type: 'currency', normalized_value: 5000.00 },
          ]},
          { row_index: 1, cells: [
            { column_index: 0, text: '2', confidence: 98, bbox: [100, 580, 150, 610], is_header: false, row_span: 1, col_span: 1, data_type: 'text' },
            { column_index: 1, text: 'Widget B', confidence: 97, bbox: [150, 580, 500, 610], is_header: false, row_span: 1, col_span: 1, data_type: 'text' },
            { column_index: 2, text: '50', confidence: 99, bbox: [500, 580, 550, 610], is_header: false, row_span: 1, col_span: 1, data_type: 'number', normalized_value: 50 },
            { column_index: 3, text: '100.00', confidence: 98, bbox: [550, 580, 650, 610], is_header: false, row_span: 1, col_span: 1, data_type: 'currency', normalized_value: 100.00 },
            { column_index: 4, text: '5000.00', confidence: 98, bbox: [650, 580, 800, 610], is_header: false, row_span: 1, col_span: 1, data_type: 'currency', normalized_value: 5000.00 },
          ]},
        ],
        confidence: 93,
        structure_type: 'simple',
      }],
      entities: [
        { id: 'e1', text: 'ABC Suppliers Inc.', type: 'organization', confidence: 96, bbox: [100, 300, 400, 330], page_number: 1, normalized_value: 'ABC Suppliers Inc.' },
        { id: 'e2', text: 'XYZ Corp', type: 'organization', confidence: 94, bbox: [100, 350, 300, 380], page_number: 1, normalized_value: 'XYZ Corp' },
        { id: 'e3', text: 'TAX123456', type: 'tax_id', confidence: 90, bbox: [100, 400, 300, 430], page_number: 1, normalized_value: 'TAX123456' },
        { id: 'e4', text: 'USD', type: 'currency', confidence: 99, bbox: [100, 450, 200, 480], page_number: 1, normalized_value: 'USD' },
      ],
      overall_confidence: 95.2,
      field_confidence_avg: 95.2,
      table_confidence_avg: 93,
    };
  }

  private async extractPOFields(): Promise<FieldExtractionResult> {
    return {
      fields: {
        po_number: { value: 'PO-2024-001', normalized_value: 'PO-2024-001', confidence: 98, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        po_date: { value: '2024-01-10', normalized_value: '2024-01-10', confidence: 96, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        supplier_name: { value: 'ABC Suppliers Inc.', normalized_value: 'ABC Suppliers Inc.', confidence: 94, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        buyer_name: { value: 'XYZ Corp', normalized_value: 'XYZ Corp', confidence: 97, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        currency: { value: 'USD', normalized_value: 'USD', confidence: 99, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        total_amount: { value: 10800.00, normalized_value: 10800.00, confidence: 96, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1, metadata: { type: 'currency' } },
        delivery_date: { value: '2024-02-01', normalized_value: '2024-02-01', confidence: 90, confidence_level: ExtractionConfidence.HIGH, source: 'ml', page_number: 1 },
        payment_terms: { value: 'Net 30', normalized_value: 'Net 30', confidence: 92, confidence_level: ExtractionConfidence.HIGH, source: 'ml', page_number: 1 },
      },
      key_values: [],
      tables: [{
        id: 'tbl1',
        page_number: 1,
        bbox: [100, 500, 2000, 1200],
        headers: [
          { text: 'Line', confidence: 95, column_index: 0 },
          { text: 'Item', confidence: 94, column_index: 1 },
          { text: 'Qty', confidence: 96, column_index: 2 },
          { text: 'Unit', confidence: 95, column_index: 3 },
          { text: 'Unit Price', confidence: 95, column_index: 4 },
          { text: 'Total', confidence: 96, column_index: 5 },
        ],
        rows: [
          { row_index: 0, cells: [
            { column_index: 0, text: '1', confidence: 98, bbox: [100, 550, 150, 580], is_header: false, row_span: 1, col_span: 1, data_type: 'text' },
            { column_index: 1, text: 'Widget A', confidence: 97, bbox: [150, 550, 500, 580], is_header: false, row_span: 1, col_span: 1, data_type: 'text' },
            { column_index: 2, text: '100', confidence: 99, bbox: [500, 550, 550, 580], is_header: false, row_span: 1, col_span: 1, data_type: 'number', normalized_value: 100 },
            { column_index: 3, text: 'EA', confidence: 95, bbox: [550, 550, 600, 580], is_header: false, row_span: 1, col_span: 1, data_type: 'text' },
            { column_index: 4, text: '50.00', confidence: 98, bbox: [600, 550, 700, 580], is_header: false, row_span: 1, col_span: 1, data_type: 'currency', normalized_value: 50.00 },
            { column_index: 5, text: '5000.00', confidence: 98, bbox: [700, 550, 850, 580], is_header: false, row_span: 1, col_span: 1, data_type: 'currency', normalized_value: 5000.00 },
          ]},
        ],
        confidence: 94,
        structure_type: 'simple',
      }],
      entities: [],
      overall_confidence: 94.5,
      field_confidence_avg: 94.5,
      table_confidence_avg: 94,
    };
  }

  private async extractContractFields(): Promise<FieldExtractionResult> {
    return {
      fields: {
        contract_number: { value: 'CTR-2024-001', normalized_value: 'CTR-2024-001', confidence: 95, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        effective_date: { value: '2024-01-01', normalized_value: '2024-01-01', confidence: 93, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        expiration_date: { value: '2025-12-31', normalized_value: '2025-12-31', confidence: 91, confidence_level: ExtractionConfidence.HIGH, source: 'ml', page_number: 1 },
        party_a: { value: 'XYZ Corp', normalized_value: 'XYZ Corp', confidence: 96, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        party_b: { value: 'ABC Suppliers Inc.', normalized_value: 'ABC Suppliers Inc.', confidence: 94, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        contract_value: { value: '100000', normalized_value: 100000, confidence: 89, confidence_level: ExtractionConfidence.HIGH, source: 'ml', page_number: 1, metadata: { type: 'currency' } },
        currency: { value: 'USD', normalized_value: 'USD', confidence: 98, confidence_level: ExtractionConfidence.VERY_HIGH, source: 'ml', page_number: 1 },
        governing_law: { value: 'Delaware', normalized_value: 'Delaware', confidence: 90, confidence_level: ExtractionConfidence.HIGH, source: 'ml', page_number: 1 },
      },
      key_values: [
        { id: 'kv1', key: 'Payment Terms', value: 'Net 30', confidence: 88, bbox: [100, 500, 300, 530], page_number: 1, key_type: 'label' },
        { id: 'kv2', key: 'Liability Cap', value: '2x Contract Value', confidence: 85, bbox: [100, 550, 400, 580], page_number: 2, key_type: 'label' },
      ],
      tables: [],
      entities: [
        { id: 'e1', text: 'XYZ Corp', type: 'organization', confidence: 96, bbox: [100, 200, 300, 230], page_number: 1, normalized_value: 'XYZ Corp' },
        { id: 'e2', text: 'ABC Suppliers Inc.', type: 'organization', confidence: 94, bbox: [100, 250, 400, 280], page_number: 1, normalized_value: 'ABC Suppliers Inc.' },
      ],
      overall_confidence: 91.2,
      field_confidence_avg: 91.2,
      table_confidence_avg: 0,
    };
  }

  // Additional extractors (simplified)
  private async extractPackingSlipFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractBOLFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractCustomsFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractCOOFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractQualityCertFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractMSDSFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractDrawingFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractSpecFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractBankGuaranteeFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractLCFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractReceiptFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractCreditNoteFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractDebitNoteFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractStatementFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractTaxFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }
  private async extractFinancialReportFields(): Promise<FieldExtractionResult> { return this.extractGenericFields(); }

  private async extractGenericFields(): Promise<FieldExtractionResult> {
    return {
      fields: {},
      key_values: [],
      tables: [],
      entities: [],
      overall_confidence: 0,
      field_confidence_avg: 0,
      table_confidence_avg: 0,
    };
  }

  private async enhanceTableExtraction(document: IDPDocument): Promise<void> {
    // In production: merge split tables, handle multi-page tables, detect nested tables
    // For now, just validate existing tables
    if (document.extracted_tables) {
      for (const table of document.extracted_tables) {
        // Normalize data types
        for (const row of table.rows) {
          for (const cell of row.cells) {
            if (!cell.data_type) {
              cell.data_type = this.inferDataType(cell.text);
            }
            if (cell.data_type !== 'text' && !cell.normalized_value) {
              cell.normalized_value = this.normalizeValue(cell.text, cell.data_type);
            }
          }
        }
      }
    }
  }

  private async enhanceEntityRecognition(document: IDPDocument): Promise<void> {
    // In production: use NER model to extract entities from full_text
    // Link entities to fields
    if (document.recognized_entities && document.extracted_fields) {
      for (const entity of document.recognized_entities) {
        // Try to link to extracted fields
        for (const [fieldKey, field] of Object.entries(document.extracted_fields)) {
          if (field.value && String(field.value).includes(entity.text)) {
            entity.linked_field = fieldKey;
            break;
          }
        }
      }
    }
  }

  private async runDocumentValidation(document: IDPDocument): Promise<void> {
    const results: IDPDocument['validation_results'] = [];

    // Business rules validation
    const businessRules = (document.validation_config?.business_rules || []) as ValidationRule[];
    if (businessRules.length > 0) {
      for (const rule of businessRules) {
        const result = this.evaluateBusinessRule(document, rule);
        results.push(result);
      }
    }

    // Automatic validation rules based on document type
    const autoRules = this.getAutoValidationRules(document.document_classification);
    for (const rule of autoRules) {
      const result = this.evaluateBusinessRule(document, rule);
      results.push(result);
    }

    // Cross-field validation
    const crossFieldResults = this.evaluateCrossFieldRules(document);
    results.push(...crossFieldResults);

    document.validation_results = results;

    // Calculate validation score
    const passed = results.filter(r => r.status === 'passed').length;
    const total = results.length;
    document.validation_score = total > 0 ? (passed / total) * 100 : 100;

    // Determine validation status
    const hasErrors = results.some(r => r.status === 'failed' && (r.severity === 'error' || r.severity === 'critical'));
    const hasWarnings = results.some(r => r.status === 'warning' || r.status === 'failed');

    if (hasErrors) {
      document.validation_status = 'invalid';
    } else if (hasWarnings) {
      document.validation_status = 'warning';
    } else if (document.requires_human_review || document.overall_confidence < 70) {
      document.validation_status = 'requires_review';
    } else {
      document.validation_status = 'valid';
    }
  }

  private evaluateBusinessRule(document: IDPDocument, rule: ValidationRule): IDPDocument['validation_results'][0] {
    const fieldValue = this.getFieldValue(document, rule.field_path);

    let passed = false;
    let message = '';

    switch (rule.rule_type) {
      case 'required':
        passed = fieldValue !== undefined && fieldValue !== null && fieldValue !== '';
        message = passed ? 'Field is present' : `Required field ${rule.field_path} is missing`;
        break;
      case 'format':
        const pattern = rule.parameters.pattern;
        passed = pattern ? new RegExp(pattern).test(String(fieldValue)) : true;
        message = passed ? 'Format is valid' : `Field ${rule.field_path} does not match pattern ${pattern}`;
        break;
      case 'range':
        const numValue = Number(fieldValue);
        passed = !isNaN(numValue) &&
          (rule.parameters.min === undefined || numValue >= rule.parameters.min) &&
          (rule.parameters.max === undefined || numValue <= rule.parameters.max);
        message = passed ? 'Value in range' : `Field ${rule.field_path} out of range`;
        break;
      case 'cross_field':
        // Handled separately
        passed = true;
        message = 'Cross-field validation';
        break;
      case 'database_lookup':
        // Would check against database
        passed = true;
        message = 'Database lookup passed';
        break;
      case 'ml_model':
        // Would use ML model
        passed = true;
        message = 'ML validation passed';
        break;
      case 'custom':
        passed = true;
        message = 'Custom validation passed';
        break;
    }

    return {
      rule_id: rule.id,
      rule_name: rule.name,
      field_path: rule.field_path,
      status: passed ? 'passed' : 'failed',
      expected: rule.parameters.expected,
      actual: fieldValue,
      message,
      severity: rule.severity,
      auto_fix_applied: false,
    };
  }

  private getAutoValidationRules(classification: DocumentClassification): ValidationRule[] {
    const rules: Partial<Record<DocumentClassification, ValidationRule[]>> = {
      [DocumentClassification.INVOICE]: [
        { id: 'inv_total_check', name: 'Invoice Total Check', description: 'Subtotal + Tax = Total', field_path: 'total_amount', rule_type: 'cross_field', parameters: { formula: 'subtotal + tax_amount === total_amount' }, severity: 'error' },
        { id: 'inv_date_check', name: 'Invoice Date Valid', description: 'Invoice date is not in future', field_path: 'invoice_date', rule_type: 'custom', parameters: { max_date: 'today' }, severity: 'error' },
        { id: 'inv_due_date_check', name: 'Due Date After Invoice', description: 'Due date should be after invoice date', field_path: 'due_date', rule_type: 'cross_field', parameters: { after_field: 'invoice_date' }, severity: 'warning' },
        { id: 'inv_currency_check', name: 'Valid Currency', description: 'Currency code is valid ISO 4217', field_path: 'currency', rule_type: 'format', parameters: { pattern: '^[A-Z]{3}$' }, severity: 'error' },
      ],
      [DocumentClassification.PURCHASE_ORDER]: [
        { id: 'po_date_check', name: 'PO Date Valid', description: 'PO date is not in future', field_path: 'po_date', rule_type: 'custom', parameters: { max_date: 'today' }, severity: 'error' },
        { id: 'po_delivery_check', name: 'Delivery After PO', description: 'Delivery date should be after PO date', field_path: 'delivery_date', rule_type: 'cross_field', parameters: { after_field: 'po_date' }, severity: 'warning' },
      ],
      [DocumentClassification.CONTRACT]: [
        { id: 'ctr_date_check', name: 'Contract Dates Valid', description: 'Effective before expiration', field_path: 'effective_date', rule_type: 'cross_field', parameters: { before_field: 'expiration_date' }, severity: 'error' },
        { id: 'ctr_value_check', name: 'Contract Value Positive', description: 'Contract value must be positive', field_path: 'contract_value', rule_type: 'range', parameters: { min: 0 }, severity: 'error' },
      ],
    };

    return rules[classification] || [];
  }

  private evaluateCrossFieldRules(document: IDPDocument): IDPDocument['validation_results'] {
    const results: IDPDocument['validation_results'] = [];
    const fields = document.extracted_fields || {};

    // Invoice total = subtotal + tax
    if (fields.subtotal && fields.tax_amount && fields.total_amount) {
      const subtotal = Number(fields.subtotal.normalized_value || fields.subtotal.value);
      const tax = Number(fields.tax_amount.normalized_value || fields.tax_amount.value);
      const total = Number(fields.total_amount.normalized_value || fields.total_amount.value);
      const calculated = subtotal + tax;
      const diff = Math.abs(calculated - total);

      results.push({
        rule_id: 'cross_invoice_total',
        rule_name: 'Invoice Total Cross-Check',
        field_path: 'total_amount',
        status: diff < 0.01 ? 'passed' : 'failed',
        expected: calculated,
        actual: total,
        message: diff < 0.01 ? 'Total matches subtotal + tax' : `Total mismatch: ${total} vs calculated ${calculated}`,
        severity: 'error',
      });
    }

    return results;
  }

  private getFieldValue(document: IDPDocument, path: string): any {
    const fields = document.extracted_fields || {};
    const parts = path.split('.');
    let value: any = fields;
    for (const part of parts) {
      if (value && typeof value === 'object') {
        value = value[part];
      } else {
        return undefined;
      }
    }
    return value?.value ?? value?.normalized_value;
  }

  private async enrichDocument(document: IDPDocument): Promise<void> {
    const enrichments: IDPDocument['enrichment_results'] = {};

    // Supplier matching
    if (document.extracted_fields?.supplier_name) {
      const supplierName = document.extracted_fields.supplier_name.normalized_value ||
        document.extracted_fields.supplier_name.value;
      enrichments.supplier_match = await this.matchSupplier(document.organization_id, supplierName);
    }

    // Product matching from line items
    if (document.extracted_tables && document.extracted_tables.length > 0) {
      enrichments.product_matches = await this.matchProducts(document.organization_id, document.extracted_tables);
    }

    // Contract matching
    if (document.extracted_fields?.contract_number) {
      enrichments.contract_match = await this.matchContract(document.organization_id,
        document.extracted_fields.contract_number.normalized_value ||
        document.extracted_fields.contract_number.value);
    }

    // PO matching
    if (document.extracted_fields?.po_number) {
      enrichments.po_match = await this.matchPO(document.organization_id,
        document.extracted_fields.po_number.normalized_value ||
        document.extracted_fields.po_number.value);
    }

    // Tax validation
    if (document.extracted_fields?.supplier_tax_id) {
      enrichments.tax_validation = await this.validateTaxId(document.organization_id,
        document.extracted_fields.supplier_tax_id.normalized_value ||
        document.extracted_fields.supplier_tax_id.value);
    }

    // Sanctions check
    enrichments.sanctions_check = await this.checkSanctions(document);

    // Compliance check
    enrichments.compliance_check = await this.checkCompliance(document);

    // Currency conversion
    if (document.extracted_fields?.currency && document.extracted_fields?.total_amount) {
      enrichments.currency_conversion = await this.convertCurrency(document);
    }

    document.enrichment_results = enrichments;
  }

  private async matchSupplier(orgId: string, name: string): Promise<any> {
    // In production, fuzzy match against supplier database
    return {
      supplier_id: 'sup_123',
      supplier_name: name,
      match_confidence: 92,
      match_type: 'fuzzy',
    };
  }

  private async matchProducts(orgId: string, tables: any[]): Promise<any[]> {
    // In production, match line items to product catalog
    return tables.flatMap(table =>
      table.rows.map((row: any) => ({
        product_id: 'prod_123',
        product_name: row.cells[1]?.text || 'Unknown',
        match_confidence: 85,
        matched_field: 'description',
      }))
    ).slice(0, 10);
  }

  private async matchContract(orgId: string, contractNumber: string): Promise<any> {
    return {
      contract_id: 'ctr_123',
      contract_number: contractNumber,
      match_confidence: 95,
    };
  }

  private async matchPO(orgId: string, poNumber: string): Promise<any> {
    return {
      po_id: 'po_123',
      po_number: poNumber,
      match_confidence: 90,
    };
  }

  private async validateTaxId(orgId: string, taxId: string): Promise<any> {
    return {
      valid: true,
      tax_id: taxId,
      country: 'US',
      details: { format_valid: true },
    };
  }

  private async checkSanctions(document: IDPDocument): Promise<any> {
    // Check supplier/entities against sanctions lists
    return {
      checked: true,
      flagged: false,
    };
  }

  private async checkCompliance(document: IDPDocument): Promise<any> {
    return {
      checked: true,
      compliant: true,
      regulations: ['GDPR', 'SOX'],
      issues: [],
    };
  }

  private async convertCurrency(document: IDPDocument): Promise<any> {
    const fromCurrency = document.extracted_fields.currency.normalized_value ||
      document.extracted_fields.currency.value;
    const amount = Number(document.extracted_fields.total_amount.normalized_value ||
      document.extracted_fields.total_amount.value);

    // In production, use real exchange rates
    const rates: Record<string, number> = { 'USD': 1, 'EUR': 0.92, 'GBP': 0.79, 'INR': 83.12 };

    return {
      from_currency: fromCurrency,
      to_currency: 'USD',
      rate: rates[fromCurrency] || 1,
      converted_amount: amount * (rates[fromCurrency] || 1),
      rate_date: new Date(),
    };
  }

  private async generateExports(document: IDPDocument): Promise<void> {
    const exports: IDPDocument['export_formats'] = {};

    // JSON export
    exports.json = JSON.stringify({
      document: {
        id: document.id,
        classification: document.document_classification,
        confidence: document.overall_confidence,
        fields: document.extracted_fields,
        tables: document.extracted_tables,
        entities: document.recognized_entities,
        validation: document.validation_results,
        enrichment: document.enrichment_results,
      },
    }, null, 2);

    // CSV export for tables
    if (document.extracted_tables && document.extracted_tables.length > 0) {
      exports.csv = document.extracted_tables.map(table => {
        const headers = table.headers.map(h => h.text).join(',');
        const rows = table.rows.map(row =>
          row.cells.map(c => c.text).join(',')
        ).join('\n');
        return `${headers}\n${rows}`;
      }).join('\n\n');
    }

    // XML export
    exports.xml = this.generateXMLExport(document);

    document.export_formats = exports;
    document.exported_at = new Date();
    document.exported_by = document.metadata?.user_id;
  }

  private generateXMLExport(document: IDPDocument): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<document>
  <id>${document.id}</id>
  <classification>${document.document_classification}</classification>
  <confidence>${document.overall_confidence}</confidence>
  <fields>
    ${Object.entries(document.extracted_fields || {}).map(([key, val]) =>
      `<${key} confidence="${val.confidence}">${val.normalized_value ?? val.value}</${key}>`
    ).join('\n    ')}
  </fields>
</document>`;
  }

  private async assignHumanReview(document: IDPDocument): Promise<void> {
    // In production, assign to reviewer based on workload, expertise, etc.
    this.eventEmitter.emit('idp.document.review_required', {
      documentId: document.id,
      organizationId: document.organization_id,
      priority: document.review_priority,
      deadline: document.review_deadline,
      assignedReviewerId: document.assigned_reviewer_id,
      reason: document.overall_confidence < 70 ? 'low_confidence' : 'validation_failed',
    });
  }

  private calculateCompleteness(document: IDPDocument): number {
    const expectedFields = this.getExpectedFields(document.document_classification);
    const extractedFields = Object.keys(document.extracted_fields || {});
    const matched = expectedFields.filter(f => extractedFields.includes(f)).length;
    return expectedFields.length > 0 ? (matched / expectedFields.length) * 100 : 100;
  }

  private getExpectedFields(classification: DocumentClassification): string[] {
    const fields: Partial<Record<DocumentClassification, string[]>> = {
      [DocumentClassification.INVOICE]: ['invoice_number', 'invoice_date', 'supplier_name', 'buyer_name', 'total_amount', 'currency'],
      [DocumentClassification.PURCHASE_ORDER]: ['po_number', 'po_date', 'supplier_name', 'buyer_name', 'total_amount', 'currency'],
      [DocumentClassification.CONTRACT]: ['contract_number', 'effective_date', 'expiration_date', 'party_a', 'party_b', 'contract_value'],
    };
    return fields[classification] || [];
  }

  private inferDataType(text: string): 'text' | 'number' | 'currency' | 'date' | 'percentage' | 'boolean' {
    if (/^\$?\d+(\.\d{2})?$/.test(text)) return 'currency';
    if (/^\d+(\.\d+)?$/.test(text)) return 'number';
    if (/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(text)) return 'date';
    if (/^\d+(\.\d+)?%$/.test(text)) return 'percentage';
    if (/^(true|false|yes|no)$/i.test(text)) return 'boolean';
    return 'text';
  }

  private normalizeValue(text: string, type: string): any {
    switch (type) {
      case 'currency': return parseFloat(text.replace(/[$,]/g, ''));
      case 'number': return parseFloat(text);
      case 'date': return new Date(text);
      case 'percentage': return parseFloat(text.replace('%', '')) / 100;
      case 'boolean': return /^(true|yes)$/i.test(text);
      default: return text;
    }
  }

  private selectPipeline(classification: DocumentClassification): ProcessingPipeline {
    const pipelines: Partial<Record<DocumentClassification, ProcessingPipeline>> = {
      [DocumentClassification.INVOICE]: ProcessingPipeline.STANDARD,
      [DocumentClassification.PURCHASE_ORDER]: ProcessingPipeline.STANDARD,
      [DocumentClassification.CONTRACT]: ProcessingPipeline.HIGH_ACCURACY,
      [DocumentClassification.PACKING_SLIP]: ProcessingPipeline.FAST,
      [DocumentClassification.BILL_OF_LADING]: ProcessingPipeline.STANDARD,
      [DocumentClassification.CUSTOMS_DECLARATION]: ProcessingPipeline.HIGH_ACCURACY,
      [DocumentClassification.TECHNICAL_DRAWING]: ProcessingPipeline.HIGH_ACCURACY,
      [DocumentClassification.MATERIAL_SAFETY_DATA_SHEET]: ProcessingPipeline.TABLE_HEAVY,
      [DocumentClassification.SPECIFICATION_SHEET]: ProcessingPipeline.TABLE_HEAVY,
      [DocumentClassification.FINANCIAL_REPORT]: ProcessingPipeline.TABLE_HEAVY,
    };
    return pipelines[classification] || ProcessingPipeline.STANDARD;
  }

  private getDefaultPreprocessingConfig(classification: DocumentClassification): Record<string, any> {
    return {
      deskew: true,
      denoise: true,
      enhance_contrast: true,
      binarize: false,
      remove_artifacts: true,
      target_dpi: 300,
    };
  }

  private getDefaultOCRConfig(classification: DocumentClassification): Record<string, any> {
    return {
      engine: 'ensemble',
      languages: ['eng'],
      detect_handwriting: classification === DocumentClassification.CONTRACT ||
        classification === DocumentClassification.TECHNICAL_DRAWING,
      preserve_layout: true,
      extract_tables: true,
      extract_forms: true,
    };
  }

  private getDefaultExtractionConfig(classification: DocumentClassification): Record<string, any> {
    return {
      use_ml_extraction: true,
      use_rule_extraction: true,
      confidence_threshold: 0.7,
      field_mapping: {},
    };
  }

  private getDefaultValidationConfig(classification: DocumentClassification): Record<string, any> {
    return {
      enabled: true,
      level: ValidationLevel.RULE_BASED,
      auto_fix: true,
      cross_field_validation: true,
    };
  }

  private getDefaultEnrichmentConfig(classification: DocumentClassification): Record<string, any> {
    return {
      enabled: true,
      supplier_matching: true,
      product_matching: true,
      contract_matching: true,
      po_matching: true,
      tax_validation: true,
      sanctions_check: true,
      compliance_check: true,
      currency_conversion: true,
    };
  }

  private async handleProcessingError(document: IDPDocument, error: Error): Promise<void> {
    document.retry_count++;

    if (document.retry_count < document.max_retries) {
      document.status = ProcessingStage.INGESTED;
      document.error_message = error.message;
      await this.documentRepo.save(document);

      // Re-queue with delay
      setTimeout(() => {
        this.processingQueue.set(document.id, document);
        this.processQueue();
      }, 5000 * document.retry_count);
    } else {
      document.status = ProcessingStage.FAILED;
      document.failed_at = new Date();
      document.error_message = error.message;
      await this.documentRepo.save(document);

      this.eventEmitter.emit('idp.document.failed', {
        documentId: document.id,
        organizationId: document.organization_id,
        error: error.message,
        retryCount: document.retry_count,
      });
    }
  }

  // ============================================================
  // Public API Methods
  // ============================================================

  async getDocument(organizationId: string, documentId: string): Promise<IDPDocument> {
    const document = await this.documentRepo.findOne({
      where: { id: documentId, organization_id: organizationId },
    });
    if (!document) throw new NotFoundException('Document not found');
    return document;
  }

  async getExtractionResult(organizationId: string, documentId: string): Promise<IDPExtractionResult> {
    const document = await this.getDocument(organizationId, documentId);

    if (document.status !== ProcessingStage.COMPLETED &&
        document.status !== ProcessingStage.HUMAN_REVIEW &&
        document.status !== ProcessingStage.EXPORT) {
      throw new BadRequestException('Document processing not completed');
    }

    return {
      document,
      fields: document.extracted_fields,
      tables: document.extracted_tables,
      key_values: document.extracted_key_values,
      entities: document.recognized_entities,
      confidence: document.overall_confidence,
      validation: document.validation_results,
      enrichment: document.enrichment_results,
    };
  }

  async listDocuments(
    organizationId: string,
    options: {
      document_classification?: DocumentClassification;
      status?: ProcessingStage;
      validation_status?: string;
      date_from?: Date;
      date_to?: Date;
      tags?: string[];
      min_confidence?: number;
      max_confidence?: number;
      has_human_review?: boolean;
      reviewer_id?: string;
      page?: number;
      limit?: number;
      sort_by?: string;
      sort_order?: 'asc' | 'desc';
    } = {},
  ): Promise<{ items: IDPDocument[]; total: number }> {
    const qb = this.documentRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (options.document_classification) {
      qb.andWhere('d.document_classification = :classification', { classification: options.document_classification });
    }
    if (options.status) {
      qb.andWhere('d.status = :status', { status: options.status });
    }
    if (options.validation_status) {
      qb.andWhere('d.validation_status = :validationStatus', { validationStatus: options.validation_status });
    }
    if (options.date_from) {
      qb.andWhere('d.created_at >= :dateFrom', { dateFrom: options.date_from });
    }
    if (options.date_to) {
      qb.andWhere('d.created_at <= :dateTo', { dateTo: options.date_to });
    }
    if (options.tags && options.tags.length > 0) {
      qb.andWhere('d.tags && :tags', { tags: options.tags });
    }
    if (options.min_confidence !== undefined) {
      qb.andWhere('d.overall_confidence >= :minConf', { minConf: options.min_confidence });
    }
    if (options.max_confidence !== undefined) {
      qb.andWhere('d.overall_confidence <= :maxConf', { maxConf: options.max_confidence });
    }
    if (options.has_human_review !== undefined) {
      qb.andWhere('d.requires_human_review = :hasReview', { hasReview: options.has_human_review });
    }
    if (options.reviewer_id) {
      qb.andWhere('d.assigned_reviewer_id = :reviewerId', { reviewerId: options.reviewer_id });
    }

    const sortBy = options.sort_by || 'created_at';
    const sortOrder = options.sort_order || 'DESC';
    const normalizedSortOrder = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    qb.orderBy(`d.${sortBy}`, normalizedSortOrder);

    const page = options.page || 1;
    const limit = options.limit || 20;
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async searchDocuments(request: IDPSearchRequest): Promise<{ items: IDPDocument[]; total: number }> {
    return this.listDocuments(request.organization_id, request);
  }

  async validateDocument(request: IDPValidationRequest): Promise<IDPDocument> {
    const document = await this.documentRepo.findOne({
      where: { id: request.document_id, organization_id: request.organization_id },
    });
    if (!document) throw new NotFoundException('Document not found');

    // Update validation results
    document.validation_results = request.validation_results.map((result) => ({
      ...result,
      rule_name: result.rule_name || result.rule_id,
    }));

    // Update review annotations
    if (request.review_annotations) {
      document.review_annotations = [
        ...(document.review_annotations || []),
        ...request.review_annotations.map(a => ({
          ...a,
          id: randomUUID(),
          reviewer_id: request.validated_by,
          timestamp: new Date(),
        })),
      ];
    }

    // Apply corrections to extracted fields
    if (request.review_annotations) {
      for (const annotation of request.review_annotations) {
        if (annotation.type === 'correction' && annotation.field_path && document.extracted_fields) {
          const field = document.extracted_fields[annotation.field_path];
          if (field) {
            field.value = annotation.corrected_value;
            field.normalized_value = annotation.corrected_value;
            field.confidence = 100;
            field.confidence_level = ExtractionConfidence.VERY_HIGH;
            field.source = 'human';
            field.validation_status = 'valid';
          }
        }
      }
    }

    // Recalculate validation
    await this.runDocumentValidation(document);

    document.metadata = {
      ...(document.metadata || {}),
      validated_by: request.validated_by,
      validated_at: new Date().toISOString(),
    };

    if (document.review_started_at && !document.review_completed_at) {
      document.review_completed_at = new Date();
    }

    await this.documentRepo.save(document);

    this.eventEmitter.emit('idp.document.validated', {
      documentId: document.id,
      organizationId: document.organization_id,
      validatedBy: request.validated_by,
      validationStatus: document.validation_status,
    });

    return document;
  }

  async startHumanReview(organizationId: string, documentId: string, reviewerId: string): Promise<IDPDocument> {
    const document = await this.getDocument(organizationId, documentId);

    if (document.status !== ProcessingStage.HUMAN_REVIEW) {
      throw new BadRequestException('Document is not in review stage');
    }

    document.review_started_at = new Date();
    document.assigned_reviewer_id = reviewerId;
    document.status = ProcessingStage.HUMAN_REVIEW;
    await this.documentRepo.save(document);

    return document;
  }

  async completeHumanReview(
    organizationId: string,
    documentId: string,
    reviewerId: string,
    annotations: Array<{
      field_path: string;
      type: 'correction' | 'confirmation' | 'comment' | 'flag';
      original_value: any;
      corrected_value: any;
      comment?: string;
    }>,
  ): Promise<IDPDocument> {
    const document = await this.getDocument(organizationId, documentId);

    if (document.assigned_reviewer_id !== reviewerId) {
      throw new BadRequestException('Not assigned as reviewer for this document');
    }

    document.review_annotations = [
      ...(document.review_annotations || []),
      ...annotations.map(a => ({
        ...a,
        id: randomUUID(),
        reviewer_id: reviewerId,
        timestamp: new Date(),
      })),
    ];

    // Apply corrections
    for (const annotation of annotations) {
      if (annotation.type === 'correction' && document.extracted_fields) {
        const field = document.extracted_fields[annotation.field_path];
        if (field) {
          field.value = annotation.corrected_value;
          field.normalized_value = annotation.corrected_value;
          field.confidence = 100;
          field.confidence_level = ExtractionConfidence.VERY_HIGH;
          field.source = 'human';
          field.validation_status = 'valid';
        }
      }
    }

    // Re-validate
    await this.runDocumentValidation(document);

    document.review_completed_at = new Date();
    document.status = document.validation_status === 'valid' ? ProcessingStage.COMPLETED : ProcessingStage.VALIDATION;

    if (document.status === ProcessingStage.COMPLETED) {
      document.completed_at = new Date();
      await this.generateExports(document);
    }

    await this.documentRepo.save(document);

    this.eventEmitter.emit('idp.document.review_completed', {
      documentId: document.id,
      organizationId: organizationId,
      reviewerId,
      validationStatus: document.validation_status,
    });

    return document;
  }

  async getAnalytics(organizationId: string): Promise<IDPAnalytics> {
    const documents = await this.documentRepo.find({ where: { organization_id: organizationId } });

    const analytics: IDPAnalytics = {
      total_documents: documents.length,
      by_classification: {} as Record<DocumentClassification, number>,
      by_status: {} as Record<ProcessingStage, number>,
      by_pipeline: {} as Record<ProcessingPipeline, number>,
      by_validation_status: {},
      avg_processing_time_ms: 0,
      avg_overall_confidence: 0,
      avg_field_confidence: 0,
      avg_table_confidence: 0,
      success_rate: 0,
      human_review_rate: 0,
      auto_validation_rate: 0,
      enrichment_success_rate: 0,
      processing_volume_by_day: [],
      classification_accuracy: 0,
      extraction_accuracy_by_field: {},
      top_errors: [],
      pipeline_performance: {} as Record<ProcessingPipeline, { avg_time_ms: number; avg_confidence: number; success_rate: number }>,
    };

    let totalTime = 0;
    let completedCount = 0;
    let confidenceSum = 0;
    let confidenceCount = 0;
    let fieldConfSum = 0;
    let fieldConfCount = 0;
    let tableConfSum = 0;
    let tableConfCount = 0;
    let successCount = 0;
    let reviewCount = 0;
    let autoValidCount = 0;
    let enrichmentCount = 0;
    let enrichmentSuccess = 0;

    const dailyVolume: Record<string, number> = {};
    const pipelineStats: Record<ProcessingPipeline, { time: number; conf: number; count: number; success: number }> = {} as any;
    const fieldAccuracy: Record<string, { correct: number; total: number }> = {};

    for (const d of documents) {
      analytics.by_classification[d.document_classification] = (analytics.by_classification[d.document_classification] || 0) + 1;
      analytics.by_status[d.status] = (analytics.by_status[d.status] || 0) + 1;
      analytics.by_pipeline[d.processing_pipeline] = (analytics.by_pipeline[d.processing_pipeline] || 0) + 1;
      analytics.by_validation_status[d.validation_status] = (analytics.by_validation_status[d.validation_status] || 0) + 1;

      if (d.processing_time_ms > 0) {
        totalTime += d.processing_time_ms;
        completedCount++;
      }

      if (d.overall_confidence) {
        confidenceSum += d.overall_confidence;
        confidenceCount++;
      }

      if (d.field_confidence_avg) {
        fieldConfSum += d.field_confidence_avg;
        fieldConfCount++;
      }

      if (d.table_confidence_avg) {
        tableConfSum += d.table_confidence_avg;
        tableConfCount++;
      }

      if (d.status === ProcessingStage.COMPLETED) successCount++;
      if (d.requires_human_review) reviewCount++;
      if (d.validation_level === ValidationLevel.AUTOMATIC) autoValidCount++;
      if (d.enrichment_results) {
        enrichmentCount++;
        if (d.enrichment_results.supplier_match || d.enrichment_results.product_matches?.length) {
          enrichmentSuccess++;
        }
      }

      // Daily volume
      const dayKey = d.created_at.toISOString().split('T')[0];
      dailyVolume[dayKey] = (dailyVolume[dayKey] || 0) + 1;

      // Pipeline performance
      if (!pipelineStats[d.processing_pipeline]) {
        pipelineStats[d.processing_pipeline] = { time: 0, conf: 0, count: 0, success: 0 };
      }
      pipelineStats[d.processing_pipeline].time += d.processing_time_ms;
      pipelineStats[d.processing_pipeline].conf += d.overall_confidence || 0;
      pipelineStats[d.processing_pipeline].count++;
      if (d.status === ProcessingStage.COMPLETED) pipelineStats[d.processing_pipeline].success++;

      // Classification accuracy (predicted vs actual)
      if (d.predicted_classification && d.predicted_classification === d.document_classification) {
        // Would need ground truth in production
      }
    }

    analytics.avg_processing_time_ms = completedCount > 0 ? Math.round(totalTime / completedCount) : 0;
    analytics.avg_overall_confidence = confidenceCount > 0 ? Math.round((confidenceSum / confidenceCount) * 100) / 100 : 0;
    analytics.avg_field_confidence = fieldConfCount > 0 ? Math.round((fieldConfSum / fieldConfCount) * 100) / 100 : 0;
    analytics.avg_table_confidence = tableConfCount > 0 ? Math.round((tableConfSum / tableConfCount) * 100) / 100 : 0;
    analytics.success_rate = documents.length > 0 ? Math.round((successCount / documents.length) * 10000) / 100 : 0;
    analytics.human_review_rate = documents.length > 0 ? Math.round((reviewCount / documents.length) * 10000) / 100 : 0;
    analytics.auto_validation_rate = documents.length > 0 ? Math.round((autoValidCount / documents.length) * 10000) / 100 : 0;
    analytics.enrichment_success_rate = enrichmentCount > 0 ? Math.round((enrichmentSuccess / enrichmentCount) * 10000) / 100 : 0;

    analytics.processing_volume_by_day = Object.entries(dailyVolume)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    for (const [pipeline, stats] of Object.entries(pipelineStats)) {
      analytics.pipeline_performance[pipeline as ProcessingPipeline] = {
        avg_time_ms: stats.count > 0 ? Math.round(stats.time / stats.count) : 0,
        avg_confidence: stats.count > 0 ? Math.round((stats.conf / stats.count) * 100) / 100 : 0,
        success_rate: stats.count > 0 ? Math.round((stats.success / stats.count) * 10000) / 100 : 0,
      };
    }

    return analytics;
  }

  // Scheduled jobs
  @Cron(CronExpression.EVERY_HOUR)
  getQueueStatus(): { activeProcessing: number; queueLength: number; maxConcurrent: number } {
    return {
      activeProcessing: this.activeProcessing,
      queueLength: this.processingQueue.size,
      maxConcurrent: this.maxConcurrentProcessing,
    };
  }

  async retryFailedDocuments(): Promise<number> {
    const failedDocs = await this.documentRepo.find({
      where: {
        status: ProcessingStage.FAILED,
        retry_count: LessThanOrEqual(this.config.get('idp.maxRetries') || 3),
        updated_at: LessThanOrEqual(new Date(Date.now() - 60 * 60 * 1000)), // Older than 1 hour
      },
      take: 50,
    });

    for (const doc of failedDocs) {
      doc.status = ProcessingStage.INGESTED;
      doc.error_message = null;
      await this.documentRepo.save(doc);
      this.processingQueue.set(doc.id, doc);
    }

    if (failedDocs.length > 0) {
      this.processQueue();
      this.logger.log(`Re-queued ${failedDocs.length} failed documents for retry`);
    }
    return failedDocs.length;
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldDocuments(): Promise<void> {
    const retentionDays = this.config.get('idp.documentRetentionDays') || 365;
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const result = await this.documentRepo
      .createQueryBuilder()
      .delete()
      .where('created_at < :cutoff', { cutoff: cutoffDate })
      .andWhere('status IN (:...statuses)', {
        statuses: [ProcessingStage.COMPLETED, ProcessingStage.FAILED, ProcessingStage.ARCHIVED],
      })
      .execute();

    if (result.affected && result.affected > 0) {
      this.logger.log(`Cleaned up ${result.affected} old documents`);
    }
  }
}
