import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import {
  IDPDocument,
  DocumentType,
  ProcessingStatus,
  ExtractionMethod,
  ValidationStatus,
  IDPProcessingRequest,
  IDPExtractionResult,
  IDPValidationRequest,
  IDPBatchRequest,
} from './entities/document-processing.entity';
import {
  IDPModel,
  ModelType,
  ModelFramework,
  ModelStatus,
  ModelCreateRequest,
  ModelTrainingRequest,
  ModelInferenceRequest,
  ModelInferenceResult,
} from './entities/model.entity';
import {
  IDPDataset,
  DatasetType,
  DatasetStatus,
  DatasetCreateRequest,
} from './entities/dataset.entity';
import { DocumentService } from '../document/document.service';

interface IDPEngine {
  process(document: IDPDocument, config: Record<string, any>): Promise<{
    extracted_fields: IDPDocument['extracted_fields'];
    extracted_tables: IDPDocument['extracted_tables'];
    extracted_key_values: IDPDocument['extracted_key_values'];
    full_text: string;
    page_count: number;
    page_metadata: IDPDocument['page_metadata'];
    avg_confidence: number;
    overall_confidence: number;
  }>;
}

@Injectable()
export class IDPService {
  private readonly logger = new Logger(IDPService.name);
  private engines: Map<string, IDPEngine> = new Map();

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
  ) {
    this.initializeEngines();
  }

  private initializeEngines() {
    // OCR Engine (Tesseract/Cloud)
    this.engines.set('ocr', {
      async process(document, config) {
        // Call OCR service
        return this.callExtractionService(document, 'ocr', config);
      },
    });

    // LayoutLM Engine
    this.engines.set('layoutlm', {
      async process(document, config) {
        return this.callExtractionService(document, 'layoutlm', config);
      },
    });

    // Form Recognizer (Azure)
    this.engines.set('form_recognizer', {
      async process(document, config) {
        return this.callExtractionService(document, 'form_recognizer', config);
      },
    });

    // Textract (AWS)
    this.engines.set('textract', {
      async process(document, config) {
        return this.callExtractionService(document, 'textract', config);
      },
    });

    // Document AI (Google)
    this.engines.set('document_ai', {
      async process(document, config) {
        return this.callExtractionService(document, 'document_ai', config);
      },
    });

    // Hybrid engine
    this.engines.set('hybrid', {
      async process(document, config) {
        const results = await Promise.all([
          this.engines.get('ocr')!.process(document, config),
          this.engines.get('layoutlm')!.process(document, config),
        ]);
        return this.mergeResults(results);
      },
    });
  }

  private async callExtractionService(document: IDPDocument, method: string, _config: Record<string, any>): Promise<any> {
    throw new ServiceUnavailableException(
      `IDP extraction provider '${method}' is not configured; synthetic extraction results are disabled`,
    );
  }
  private mergeResults(results: any[]): any {
    // Merge multiple engine results by taking highest confidence
    const merged: any = {
      extracted_fields: {},
      extracted_tables: [],
      extracted_key_values: [],
      full_text: '',
      page_count: 0,
      page_metadata: [],
      avg_confidence: 0,
      overall_confidence: 0,
    };

    for (const result of results) {
      // Merge fields
      for (const [key, value] of Object.entries(result.extracted_fields || {})) {
        if (!merged.extracted_fields[key] || (value as any).confidence > merged.extracted_fields[key].confidence) {
          merged.extracted_fields[key] = value;
        }
      }

      // Merge tables (simple concatenation with deduplication)
      merged.extracted_tables.push(...(result.extracted_tables || []));

      // Merge key-values
      merged.extracted_key_values.push(...(result.extracted_key_values || []));

      // Use longest text
      if (result.full_text.length > merged.full_text.length) {
        merged.full_text = result.full_text;
      }

      merged.page_count = Math.max(merged.page_count, result.page_count);
      merged.page_metadata = result.page_metadata;
    }

    // Calculate overall confidence
    const confidences = Object.values(merged.extracted_fields).map((f: any) => f.confidence);
    merged.avg_confidence = confidences.length > 0 ? confidences.reduce((a, b) => a + b, 0) / confidences.length * 100 : 0;
    merged.overall_confidence = merged.avg_confidence;

    return merged;
  }

  private getEngine(method: ExtractionMethod): IDPEngine {
    const engine = this.engines.get(method);
    if (!engine) {
      throw new ServiceUnavailableException(`Extraction method '${method}' not available`);
    }
    return engine;
  }

  // ============================================================
  // Document Processing
  // ============================================================

  async processDocument(request: IDPProcessingRequest): Promise<IDPDocument> {
    // Validate source document
    const sourceDoc = await this.documentService.getDocumentById(request.organization_id, request.source_document_id);
    if (!sourceDoc) throw new NotFoundException('Source document not found');

    const document = this.documentRepo.create({
      organization_id: request.organization_id,
      source_document_id: request.source_document_id,
      original_filename: sourceDoc.name,
      mime_type: sourceDoc.type,
      file_size_bytes: sourceDoc.file_size_mb ? sourceDoc.file_size_mb * 1024 * 1024 : undefined,
      document_type: request.document_type,
      extraction_method: request.extraction_method || ExtractionMethod.HYBRID,
      model_version: request.model_version,
      extraction_config: request.extraction_config || {},
      business_rules: request.business_rules || [],
      status: ProcessingStatus.QUEUED,
      queued_at: new Date(),
    });

    const saved = await this.documentRepo.save(document);

    // Process asynchronously
    this.processDocumentAsync(saved.id).catch(err => {
      this.logger.error(`Document processing failed for ${saved.id}: ${err.message}`);
    });

    return saved;
  }

  private async processDocumentAsync(documentId: string): Promise<void> {
    const document = await this.documentRepo.findOne({ where: { id: documentId } });
    if (!document) return;

    try {
      document.status = ProcessingStatus.PROCESSING;
      document.started_at = new Date();
      await this.documentRepo.save(document);

      const engine = this.getEngine(document.extraction_method);
      const startTime = Date.now();

      const result = await engine.process(document, document.extraction_config);

      document.status = ProcessingStatus.COMPLETED;
      document.completed_at = new Date();
      document.processing_time_ms = Date.now() - startTime;
      document.extracted_fields = result.extracted_fields;
      document.extracted_tables = result.extracted_tables;
      document.extracted_key_values = result.extracted_key_values;
      document.full_text = result.full_text;
      document.page_count = result.page_count;
      document.page_metadata = result.page_metadata;
      document.avg_confidence = result.avg_confidence;
      document.overall_confidence = result.overall_confidence;

      // Auto-validate if business rules exist
      if (document.business_rules && document.business_rules.length > 0) {
        document.validation_status = ValidationStatus.REQUIRES_REVIEW;
        document.validation_results = this.validateBusinessRules(document);
      }

      await this.documentRepo.save(document);
    } catch (error) {
      document.status = ProcessingStatus.FAILED;
      document.error_message = error.message;
      document.completed_at = new Date();
      await this.documentRepo.save(document);
    }
  }

  private validateBusinessRules(document: IDPDocument): IDPDocument['validation_results'] {
    const results: IDPDocument['validation_results'] = [];

    for (const rule of document.business_rules || []) {
      // Simple rule evaluation
      const passed = this.evaluateRule(document, rule);
      results.push({
        field: rule.name,
        status: passed ? 'valid' : 'invalid',
        expected: rule.description,
        actual: 'extracted_value',
        rule: rule.description,
        message: passed ? 'Validation passed' : `Validation failed: ${rule.description}`,
      });
    }

    return results;
  }

  private evaluateRule(document: IDPDocument, rule: any): boolean {
    // Simple rule evaluation logic
    // In production, use a proper rule engine
    return true;
  }

  async processBatch(request: IDPBatchRequest): Promise<IDPDocument[]> {
    const documents: IDPDocument[] = [];

    for (const item of request.items) {
      const doc = await this.processDocument({
        organization_id: request.organization_id,
        source_document_id: item.source_document_id,
        document_type: item.document_type,
        extraction_method: item.extraction_method,
      });
      documents.push(doc);
    }

    return documents;
  }

  async getDocument(organizationId: string, documentId: string): Promise<IDPDocument> {
    const document = await this.documentRepo.findOne({
      where: { id: documentId, organization_id: organizationId },
    });
    if (!document) throw new NotFoundException('Document not found');
    return document;
  }

  async listDocuments(
    organizationId: string,
    options: { document_type?: DocumentType; status?: ProcessingStatus; page?: number; limit?: number } = {},
  ): Promise<{ items: IDPDocument[]; total: number }> {
    const qb = this.documentRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (options.document_type) qb.andWhere('d.document_type = :documentType', { documentType: options.document_type });
    if (options.status) qb.andWhere('d.status = :status', { status: options.status });

    qb.orderBy('d.created_at', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async validateDocument(request: IDPValidationRequest): Promise<IDPDocument> {
    const document = await this.documentRepo.findOne({ where: { id: request.document_id } });
    if (!document) throw new NotFoundException('Document not found');

    document.validation_status = request.validation_results.some(r => r.status === 'invalid')
      ? ValidationStatus.INVALID
      : ValidationStatus.VALID;

    document.validation_results = request.validation_results;
    document.business_rules = request.business_rules_results;
    document.validated_by = request.validated_by;
    document.validated_at = new Date();

    return this.documentRepo.save(document);
  }

  async getExtractionResult(organizationId: string, documentId: string): Promise<IDPExtractionResult> {
    const document = await this.getDocument(organizationId, documentId);

    if (document.status !== ProcessingStatus.COMPLETED && document.status !== ProcessingStatus.MANUAL_REVIEW) {
      throw new BadRequestException('Document processing not completed');
    }

    return {
      document,
      fields: document.extracted_fields,
      tables: document.extracted_tables,
      key_values: document.extracted_key_values,
      confidence: document.overall_confidence || 0,
    };
  }

  // ============================================================
  // Model Management
  // ============================================================

  async createModel(request: ModelCreateRequest): Promise<IDPModel> {
    const model = this.modelRepo.create({
      ...request,
      organization_id: request.organization_id,
      created_by: request.created_by,
      framework: request.framework || ModelFramework.PYTORCH,
      status: ModelStatus.DRAFT,
      version: 'v1',
    });

    return this.modelRepo.save(model);
  }

  async trainModel(organizationId: string, request: ModelTrainingRequest): Promise<IDPModel> {
    const model = await this.modelRepo.findOne({
      where: { id: request.model_id, organization_id: organizationId },
    });
    if (!model) throw new NotFoundException('Model not found');
    throw new ServiceUnavailableException(
      'Model training runtime is not configured; model status was not changed',
    );
  }

  async getModel(organizationId: string, modelId: string): Promise<IDPModel> {
    const model = await this.modelRepo.findOne({ where: { id: modelId, organization_id: organizationId } });
    if (!model) throw new NotFoundException('Model not found');
    return model;
  }

  async listModels(
    organizationId: string,
    options: { type?: ModelType; status?: ModelStatus; page?: number; limit?: number } = {},
  ): Promise<{ items: IDPModel[]; total: number }> {
    const qb = this.modelRepo
      .createQueryBuilder('m')
      .where('m.organization_id = :orgId', { orgId: organizationId });

    if (options.type) qb.andWhere('m.type = :type', { type: options.type });
    if (options.status) qb.andWhere('m.status = :status', { status: options.status });

    qb.orderBy('m.created_at', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async runInference(organizationId: string, request: ModelInferenceRequest): Promise<ModelInferenceResult> {
    const model = await this.modelRepo.findOne({
      where: {
        id: request.model_id,
        organization_id: organizationId,
        status: ModelStatus.DEPLOYED,
      },
    });
    if (!model) throw new NotFoundException('Model not found or not deployed');
    throw new ServiceUnavailableException(
      'Model inference runtime is not configured; no prediction was generated',
    );
  }

  // ============================================================
  // Dataset Management
  // ============================================================

  async createDataset(request: DatasetCreateRequest): Promise<IDPDataset> {
    const dataset = this.datasetRepo.create({
      ...request,
      organization_id: request.organization_id,
      created_by: request.created_by,
      status: DatasetStatus.CREATING,
      splits: request.splits || { train: 0.7, val: 0.15, test: 0.15 },
    });

    return this.datasetRepo.save(dataset);
  }

  async getDataset(organizationId: string, datasetId: string): Promise<IDPDataset> {
    const dataset = await this.datasetRepo.findOne({ where: { id: datasetId, organization_id: organizationId } });
    if (!dataset) throw new NotFoundException('Dataset not found');
    return dataset;
  }

  async listDatasets(
    organizationId: string,
    options: { type?: DatasetType; status?: DatasetStatus; page?: number; limit?: number } = {},
  ): Promise<{ items: IDPDataset[]; total: number }> {
    const qb = this.datasetRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (options.type) qb.andWhere('d.type = :type', { type: options.type });
    if (options.status) qb.andWhere('d.status = :status', { status: options.status });

    qb.orderBy('d.created_at', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  // ============================================================
  // Statistics
  // ============================================================

  async getProcessingStats(organizationId: string): Promise<{
    total: number;
    by_type: Record<string, number>;
    by_status: Record<string, number>;
    by_method: Record<string, number>;
    avg_processing_time_ms: number;
    avg_confidence: number;
    success_rate: number;
  }> {
    const documents = await this.documentRepo.find({ where: { organization_id: organizationId } });

    const stats = {
      total: documents.length,
      by_type: {} as Record<string, number>,
      by_status: {} as Record<string, number>,
      by_method: {} as Record<string, number>,
      avg_processing_time_ms: 0,
      avg_confidence: 0,
      success_rate: 0,
    };

    let totalTime = 0;
    let completedCount = 0;
    let confidenceSum = 0;
    let confidenceCount = 0;
    let successCount = 0;

    for (const d of documents) {
      stats.by_type[d.document_type] = (stats.by_type[d.document_type] || 0) + 1;
      stats.by_status[d.status] = (stats.by_status[d.status] || 0) + 1;
      stats.by_method[d.extraction_method] = (stats.by_method[d.extraction_method] || 0) + 1;

      if (d.processing_time_ms > 0) {
        totalTime += d.processing_time_ms;
        completedCount++;
      }

      if (d.avg_confidence) {
        confidenceSum += d.avg_confidence;
        confidenceCount++;
      }

      if (d.status === ProcessingStatus.COMPLETED) successCount++;
    }

    stats.avg_processing_time_ms = completedCount > 0 ? Math.round(totalTime / completedCount) : 0;
    stats.avg_confidence = confidenceCount > 0 ? Math.round((confidenceSum / confidenceCount) * 100) / 100 : 0;
    stats.success_rate = documents.length > 0 ? Math.round((successCount / documents.length) * 10000) / 100 : 0;

    return stats;
  }
}
