import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, IsNull, MoreThan, LessThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  DocumentEntity,
  DocumentType,
  DocumentStatus,
  ProcessingStage,
  ExtractionMethod,
  ValidationStatus,
  DocumentProcessingJobEntity,
  DocumentAnnotationEntity,
  DocumentVersionEntity,
  ExtractionModelEntity,
  ProcessingPipelineEntity,
  DocumentBatchEntity,
} from '../entities/intelligent-document.entity';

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

@Injectable()
export class IntelligentDocumentService {
  private readonly logger = new Logger(IntelligentDocumentService.name);

  constructor(
    @InjectRepository(DocumentEntity)
    private readonly documentRepository: Repository<DocumentEntity>,
    @InjectRepository(DocumentProcessingJobEntity)
    private readonly jobRepository: Repository<DocumentProcessingJobEntity>,
    @InjectRepository(DocumentAnnotationEntity)
    private readonly annotationRepository: Repository<DocumentAnnotationEntity>,
    @InjectRepository(DocumentVersionEntity)
    private readonly versionRepository: Repository<DocumentVersionEntity>,
    @InjectRepository(ExtractionModelEntity)
    private readonly modelRepository: Repository<ExtractionModelEntity>,
    @InjectRepository(ProcessingPipelineEntity)
    private readonly pipelineRepository: Repository<ProcessingPipelineEntity>,
    @InjectRepository(DocumentBatchEntity)
    private readonly batchRepository: Repository<DocumentBatchEntity>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== DOCUMENT MANAGEMENT ====================

  async createDocument(dto: CreateDocumentDto): Promise<DocumentEntity> {
    // Check for duplicate by hash
    const existing = await this.documentRepository.findOne({
      where: { fileInfo: { hash: dto.fileInfo.hash } as any },
    });

    if (existing) {
      throw new ConflictException('Document with this hash already exists');
    }

    const document = this.documentRepository.create({
      ...dto,
      fileInfo: dto.fileInfo,
      storage: dto.storage,
      metadata: dto.metadata || {},
      status: DocumentStatus.UPLOADED,
      stageHistory: [{
        stage: ProcessingStage.INGESTION,
        startedAt: new Date(),
        status: 'completed',
      }],
    });

    const saved = await this.documentRepository.save(document);

    this.eventEmitter.emit('document.created', {
      documentId: saved.id,
      name: saved.name,
      type: saved.type,
    });

    this.logger.log(`Created document: ${saved.name} (${saved.id})`);
    return saved;
  }

  async getDocument(id: string): Promise<DocumentEntity> {
    const document = await this.documentRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['processingJobs', 'annotations', 'versions'],
    });

    if (!document) {
      throw new NotFoundException(`Document with id '${id}' not found`);
    }

    return document;
  }

  async listDocuments(query: DocumentQueryDto): Promise<{ items: DocumentEntity[]; total: number }> {
    const qb = this.documentRepository.createQueryBuilder('d')
      .where('d.deletedAt IS NULL');

    if (query.search) {
      qb.andWhere('(d.name ILIKE :search OR d.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('d.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('d.status = :status', { status: query.status });
    }

    if (query.source) {
      qb.andWhere('d.source = :source', { source: query.source });
    }

    if (query.correlationId) {
      qb.andWhere('d.correlationId = :correlationId', { correlationId: query.correlationId });
    }

    if (query.from) {
      qb.andWhere('d.createdAt >= :from', { from: query.from });
    }

    if (query.to) {
      qb.andWhere('d.createdAt <= :to', { to: query.to });
    }

    const total = await qb.getCount();

    const items = await qb
      .orderBy('d.createdAt', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 20)
      .getMany();

    return { items, total };
  }

  async processDocument(dto: ProcessDocumentDto): Promise<DocumentEntity> {
    const document = await this.getDocument(dto.documentId);

    if (document.status !== DocumentStatus.UPLOADED && document.status !== DocumentStatus.QUEUED) {
      throw new BadRequestException(`Document is not in a processable state: ${document.status}`);
    }

    // Create processing job
    const job = this.jobRepository.create({
      documentId: document.id,
      stage: ProcessingStage.PREPROCESSING,
      status: 'running',
      configuration: dto.config || {},
      startedAt: new Date(),
    });

    await this.jobRepository.save(job);

    // Update document status
    document.status = DocumentStatus.PROCESSING;
    document.processingStartedAt = new Date();
    document.currentStage = ProcessingStage.PREPROCESSING;
    document.stageHistory.push({
      stage: ProcessingStage.PREPROCESSING,
      startedAt: new Date(),
      status: 'completed',
    });
    await this.documentRepository.save(document);

    // Execute pipeline asynchronously
    this.executePipeline(document.id, dto.pipelineId, dto.config);

    return document;
  }

  private async executePipeline(documentId: string, pipelineId?: string, config?: any): Promise<void> {
    try {
      const document = await this.getDocument(documentId);

      // Get pipeline
      let pipeline: ProcessingPipelineEntity | null = null;
      if (pipelineId) {
        pipeline = await this.pipelineRepository.findOne({
          where: { id: pipelineId, status: 'active', deletedAt: IsNull() },
        });
      } else {
        // Get default pipeline for document type
        pipeline = await this.pipelineRepository
          .createQueryBuilder('p')
          .where('p.status = :status', { status: 'active' })
          .andWhere('p.triggers->\'documentTypes\' @> :types', { types: JSON.stringify([document.type]) })
          .andWhere('p.deletedAt IS NULL')
          .orderBy('p.createdAt', 'DESC')
          .getOne();
      }

      if (!pipeline) {
        throw new BadRequestException('No suitable pipeline found for document type');
      }

      // Execute each stage
      for (const stageConfig of pipeline.stages) {
        if (!stageConfig.enabled) {
          document.stageHistory.push({
            stage: stageConfig.name,
            startedAt: new Date(),
            status: 'skipped',
          });
          continue;
        }

        await this.executeStage(document.id, stageConfig, pipeline.id);

        // Refresh document
        const updatedDoc = await this.getDocument(documentId);
        if (updatedDoc.status === DocumentStatus.FAILED) {
          return;
        }
      }

      // Complete processing
      document.status = DocumentStatus.COMPLETED;
      document.processingCompletedAt = new Date();
      if (document.processingStartedAt) {
        document.processingDurationMs = document.processingCompletedAt.getTime() - document.processingStartedAt.getTime();
      }
      document.currentStage = ProcessingStage.COMPLETION;
      await this.documentRepository.save(document);

      // Route document
      await this.routeDocument(document.id, pipeline.routing);

      this.eventEmitter.emit('document.processed', {
        documentId,
        pipelineId: pipeline.id,
        durationMs: document.processingDurationMs,
      });

    } catch (error) {
      const document = await this.getDocument(documentId);
      document.status = DocumentStatus.FAILED;
      document.lastError = error.message;
      await this.documentRepository.save(document);

      this.eventEmitter.emit('document.processingFailed', {
        documentId,
        error: error.message,
      });

      throw error;
    }
  }

  private async executeStage(
    documentId: string,
    stageConfig: any,
    pipelineId: string
  ): Promise<void> {
    const document = await this.getDocument(documentId);

    const job = this.jobRepository.create({
      documentId,
      stage: stageConfig.name,
      status: 'running',
      configuration: stageConfig.configuration,
      startedAt: new Date(),
    });

    await this.jobRepository.save(job);

    document.currentStage = stageConfig.name;
    document.stageHistory.push({
      stage: stageConfig.name,
      startedAt: new Date(),
      status: 'completed', // Will update if fails
    });
    await this.documentRepository.save(document);

    try {
      // Execute stage based on type
      await this.runStageLogic(documentId, stageConfig.name, stageConfig.configuration);

      job.status = 'completed';
      job.completedAt = new Date();
      job.durationMs = job.completedAt.getTime() - job.startedAt!.getTime();
      await this.jobRepository.save(job);

      // Update stage history
      const historyIndex = document.stageHistory.findIndex(
        h => h.stage === stageConfig.name && !h.completedAt
      );
      if (historyIndex >= 0) {
        document.stageHistory[historyIndex].completedAt = new Date();
        document.stageHistory[historyIndex].durationMs = job.durationMs;
        document.stageHistory[historyIndex].status = 'completed';
        await this.documentRepository.save(document);
      }

      this.eventEmitter.emit('document.stageCompleted', {
        documentId,
        stage: stageConfig.name,
        pipelineId,
      });

    } catch (error) {
      job.status = 'failed';
      job.completedAt = new Date();
      job.durationMs = job.completedAt.getTime() - job.startedAt!.getTime();
      job.error = error.message;
      await this.jobRepository.save(job);

      // Update stage history
      const historyIndex = document.stageHistory.findIndex(
        h => h.stage === stageConfig.name && !h.completedAt
      );
      if (historyIndex >= 0) {
        document.stageHistory[historyIndex].completedAt = new Date();
        document.stageHistory[historyIndex].durationMs = job.durationMs;
        document.stageHistory[historyIndex].status = 'failed';
        document.stageHistory[historyIndex].error = error.message;
        await this.documentRepository.save(document);
      }

      // Handle retry
      if (job.retryCount < stageConfig.retryPolicy?.maxRetries || 3) {
        job.retryCount++;
        job.status = 'retrying';
        await this.jobRepository.save(job);

        // Retry with backoff
        const backoff = Math.min(
          stageConfig.retryPolicy?.backoffMultiplier ** job.retryCount * 1000,
          stageConfig.retryPolicy?.maxBackoffSeconds * 1000 || 60000
        );

        await new Promise(resolve => setTimeout(resolve, backoff));
        return this.executeStage(documentId, stageConfig, pipelineId);
      }

      // Check fallback
      if (stageConfig.fallbackStage) {
        const fallbackConfig = (await this.pipelineRepository.findOne({ where: { id: pipelineId } }))?.stages.find(
          s => s.name === stageConfig.fallbackStage
        );
        if (fallbackConfig) {
          await this.executeStage(documentId, fallbackConfig, pipelineId);
          return;
        }
      }

      throw error;
    }
  }

  private async runStageLogic(documentId: string, stage: ProcessingStage, config: any): Promise<void> {
    const document = await this.getDocument(documentId);

    switch (stage) {
      case ProcessingStage.PREPROCESSING:
        await this.preprocessDocument(document);
        break;
      case ProcessingStage.CLASSIFICATION:
        await this.classifyDocument(document);
        break;
      case ProcessingStage.OCR:
        await this.performOCR(document);
        break;
      case ProcessingStage.EXTRACTION:
        await this.extractData(document);
        break;
      case ProcessingStage.VALIDATION:
        await this.validateDocument(document);
        break;
      case ProcessingStage.ENRICHMENT:
        await this.enrichDocument(document);
        break;
      case ProcessingStage.ROUTING:
        // Handled separately
        break;
      default:
        throw new BadRequestException(`Unknown stage: ${stage}`);
    }
  }

  private async preprocessDocument(document: DocumentEntity): Promise<void> {
    // Simulate preprocessing
    await new Promise(resolve => setTimeout(resolve, 500));

    document.preprocessing = {
      steps: [
        { name: 'format_detection', status: 'completed', durationMs: 100 },
        { name: 'quality_check', status: 'completed', durationMs: 200 },
        { name: 'orientation_correction', status: 'completed', durationMs: 150 },
        { name: 'noise_reduction', status: 'completed', durationMs: 50 },
      ],
      totalDurationMs: 500,
      completedAt: new Date(),
    };

    await this.documentRepository.save(document);
  }

  private async classifyDocument(document: DocumentEntity): Promise<void> {
    // Simulate classification
    await new Promise(resolve => setTimeout(resolve, 300));

    const predictions = [
      { type: document.type, confidence: 0.92 },
      { type: DocumentType.INVOICE, confidence: 0.05 },
      { type: DocumentType.RECEIPT, confidence: 0.03 },
    ];

    document.classification = {
      predictedType: document.type,
      confidence: 0.92,
      allPredictions: predictions,
      method: 'ml',
      modelVersion: 'doc-classifier-v2.1',
      classifiedAt: new Date(),
      verified: false,
    };

    document.status = DocumentStatus.CLASSIFIED;
    await this.documentRepository.save(document);
  }

  private async performOCR(document: DocumentEntity): Promise<void> {
    // Simulate OCR
    await new Promise(resolve => setTimeout(resolve, 2000));

    document.ocr = {
      engine: 'aws_textract',
      language: 'eng',
      confidence: 0.95,
      pagesProcessed: document.fileInfo?.pages || 1,
      totalPages: document.fileInfo?.pages || 1,
      text: 'Extracted text content from document...',
      layout: [
        {
          page: 1,
          blocks: [
            { type: 'text', bbox: [100, 100, 500, 200], text: 'Sample text', confidence: 0.98 },
            { type: 'table', bbox: [100, 300, 500, 500], confidence: 0.92, data: { rows: 5, cols: 4 } },
          ],
        },
      ],
      completedAt: new Date(),
    };

    document.status = DocumentStatus.EXTRACTED;
    await this.documentRepository.save(document);
  }

  private async extractData(document: DocumentEntity): Promise<void> {
    // Simulate extraction
    await new Promise(resolve => setTimeout(resolve, 1000));

    document.extraction = {
      method: ExtractionMethod.HYBRID,
      modelVersion: 'extraction-model-v3.2',
      fields: [
        { name: 'invoice_number', value: 'INV-2024-001', confidence: 0.98, dataType: 'string', validationStatus: ValidationStatus.PASSED },
        { name: 'date', value: '2024-01-15', confidence: 0.95, dataType: 'date', validationStatus: ValidationStatus.PASSED },
        { name: 'total_amount', value: 1250.75, confidence: 0.97, dataType: 'currency', validationStatus: ValidationStatus.PASSED },
        { name: 'vendor_name', value: 'Acme Corp', confidence: 0.93, dataType: 'string', validationStatus: ValidationStatus.PASSED },
      ],
      tables: [
        {
          page: 1,
          rows: 5,
          columns: 4,
          headers: ['Item', 'Description', 'Qty', 'Price'],
          data: [
            ['1', 'Widget A', '2', '25.00'],
            ['2', 'Widget B', '1', '50.00'],
            ['3', 'Widget C', '3', '15.00'],
            ['4', 'Widget D', '1', '30.00'],
            ['5', 'Widget E', '2', '20.00'],
          ],
          confidence: 0.94,
        },
      ],
      keyValuePairs: [
        { key: 'Invoice Number', value: 'INV-2024-001', confidence: 0.98 },
        { key: 'Date', value: '2024-01-15', confidence: 0.95 },
        { key: 'Total', value: '$1,250.75', confidence: 0.97 },
      ],
      completedAt: new Date(),
    };

    document.status = DocumentStatus.EXTRACTED;
    await this.documentRepository.save(document);
  }

  private async validateDocument(document: DocumentEntity): Promise<void> {
    // Simulate validation
    await new Promise(resolve => setTimeout(resolve, 500));

    const rules: Array<{
      name: string;
      type: 'required' | 'format' | 'range' | 'cross_field' | 'business_logic' | 'external_lookup';
      status: ValidationStatus;
    }> = [
      { name: 'required_fields', type: 'required', status: ValidationStatus.PASSED },
      { name: 'date_format', type: 'format', status: ValidationStatus.PASSED },
      { name: 'amount_range', type: 'range', status: ValidationStatus.PASSED },
      { name: 'vendor_exists', type: 'external_lookup', status: ValidationStatus.PASSED },
    ];

    document.validation = {
      rules,
      overallStatus: ValidationStatus.PASSED,
      passedCount: rules.filter(r => r.status === ValidationStatus.PASSED).length,
      failedCount: rules.filter(r => r.status === ValidationStatus.FAILED).length,
      warningCount: rules.filter(r => r.status === ValidationStatus.WARNING).length,
      completedAt: new Date(),
    };

    document.status = DocumentStatus.VALIDATED;
    await this.documentRepository.save(document);
  }

  private async enrichDocument(document: DocumentEntity): Promise<void> {
    // Simulate enrichment
    await new Promise(resolve => setTimeout(resolve, 800));

    document.enrichment = {
      lookups: [
        {
          field: 'vendor_name',
          source: 'vendor_database',
          matched: true,
          enrichedData: { vendor_id: 'VEND-001', payment_terms: 'Net 30', tax_id: 'TX-12345' },
          confidence: 0.98,
        },
      ],
      entityLinking: [
        {
          text: 'Acme Corp',
          entityType: 'organization',
          entityId: 'ENT-001',
          confidence: 0.95,
          metadata: { industry: 'Manufacturing', location: 'New York, USA' },
        },
      ],
      nlpAnalysis: {
        language: 'en',
        entities: [
          { text: 'Acme Corp', type: 'ORG', confidence: 0.98 },
          { text: '$1,250.75', type: 'MONEY', confidence: 0.99 },
          { text: '2024-01-15', type: 'DATE', confidence: 0.97 },
        ],
        keyPhrases: ['invoice processing', 'vendor payment', 'quarterly budget'],
        sentiment: { score: 0.1, magnitude: 0.5 },
        categories: [
          { name: 'Finance/Invoicing', confidence: 0.95 },
          { name: 'Business/Procurement', confidence: 0.88 },
        ],
      },
      completedAt: new Date(),
    };

    document.status = DocumentStatus.ENRICHED;
    await this.documentRepository.save(document);
  }

  private async routeDocument(documentId: string, routing: any): Promise<void> {
    const document = await this.getDocument(documentId);

    document.routing = {
      destination: routing?.defaultDestination || 'archive',
      destinationType: 'system',
      payload: { documentId, extractedData: document.extraction },
      status: 'delivered',
      deliveredAt: new Date(),
      retryCount: 0,
    };

    await this.documentRepository.save(document);

    this.eventEmitter.emit('document.routed', {
      documentId,
      destination: document.routing.destination,
    });
  }

  // ==================== ANNOTATIONS ====================

  async addAnnotation(dto: AnnotationDto, userId: string, userName: string): Promise<DocumentAnnotationEntity> {
    const document = await this.getDocument(dto.documentId);

    const annotation = this.annotationRepository.create({
      ...dto,
      documentId: dto.documentId,
      annotatorId: userId,
      annotatorName: userName,
      metadata: {
        ...dto.annotation.metadata,
        reviewStatus: 'pending',
      },
    });

    const saved = await this.annotationRepository.save(annotation);

    this.eventEmitter.emit('document.annotated', {
      documentId: dto.documentId,
      annotationId: saved.id,
      annotatorId: userId,
    });

    return saved;
  }

  async getAnnotations(documentId: string): Promise<DocumentAnnotationEntity[]> {
    return this.annotationRepository.find({
      where: { documentId, deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== VERSIONS ====================

  async createVersion(documentId: string, userId: string, userName: string, changeDescription: string): Promise<DocumentVersionEntity> {
    const document = await this.getDocument(documentId);

    const versionNumber = (document.versions?.length || 0) + 1;

    const version = this.versionRepository.create({
      documentId,
      version: versionNumber,
      snapshot: {
        classification: document.classification,
        extraction: document.extraction,
        validation: document.validation,
        enrichment: document.enrichment,
      },
      createdBy: userId,
      createdByName: userName,
      changeDescription,
    });

    const saved = await this.versionRepository.save(version);
    return saved;
  }

  async getVersions(documentId: string): Promise<DocumentVersionEntity[]> {
    return this.versionRepository.find({
      where: { documentId },
      order: { version: 'DESC' },
    });
  }

  // ==================== PIPELINE MANAGEMENT ====================

  async createPipeline(dto: CreatePipelineDto): Promise<ProcessingPipelineEntity> {
    const existing = await this.pipelineRepository.findOne({
      where: { name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Pipeline with name '${dto.name}' already exists`);
    }

    const pipeline = this.pipelineRepository.create({
      ...dto,
      stages: dto.stages,
      triggers: dto.triggers || { documentTypes: [], sources: [], metadataFilters: {} },
      routing: dto.routing || { defaultDestination: 'archive', rules: [] },
      metadata: dto.metadata || {},
      status: 'active',
      statistics: { totalDocuments: 0, successRate: 0, avgProcessingTimeMs: 0, avgCostPerDocument: 0 },
    });

    const saved = await this.pipelineRepository.save(pipeline);

    this.eventEmitter.emit('pipeline.created', {
      pipelineId: saved.id,
      name: saved.name,
    });

    return saved;
  }

  async getPipeline(id: string): Promise<ProcessingPipelineEntity> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!pipeline) {
      throw new NotFoundException(`Pipeline with id '${id}' not found`);
    }

    return pipeline;
  }

  async listPipelines(filters?: {
    status?: string;
    documentType?: DocumentType;
  }): Promise<ProcessingPipelineEntity[]> {
    const qb = this.pipelineRepository.createQueryBuilder('p')
      .where('p.deletedAt IS NULL');

    if (filters?.status) {
      qb.andWhere('p.status = :status', { status: filters.status });
    }

    if (filters?.documentType) {
      qb.andWhere('p.triggers->\'documentTypes\' @> :types', { types: JSON.stringify([filters.documentType]) });
    }

    return qb.orderBy('p.createdAt', 'DESC').getMany();
  }

  // ==================== BATCH PROCESSING ====================

  async processBatch(dto: BatchProcessingDto): Promise<DocumentBatchEntity> {
    const pipeline = await this.getPipeline(dto.pipelineId);

    const batch = this.batchRepository.create({
      name: dto.name,
      pipelineId: dto.pipelineId,
      documents: dto.documentIds.map(id => ({ documentId: id, status: 'pending' })),
      status: 'pending',
    });

    const saved = await this.batchRepository.save(batch);

    // Process documents in batch
    this.processBatchDocuments(saved.id, dto.documentIds, pipeline);

    return saved;
  }

  private async processBatchDocuments(batchId: string, documentIds: string[], pipeline: ProcessingPipelineEntity): Promise<void> {
    const batch = await this.batchRepository.findOne({ where: { id: batchId } });
    if (!batch) return;

    batch.status = 'processing';
    batch.startedAt = new Date();
    await this.batchRepository.save(batch);

    let completed = 0;
    let failed = 0;
    const total = documentIds.length;

    for (const documentId of documentIds) {
      try {
        await this.processDocument({ documentId, pipelineId: pipeline.id });
        completed++;
      } catch (error) {
        failed++;
        this.logger.error(`Batch document ${documentId} failed: ${error.message}`);
      }

      // Update batch stats
      batch.documents = batch.documents.map(d =>
        d.documentId === documentId ? { ...d, status: completed > failed ? 'completed' : 'failed' } : d
      );
      batch.statistics = {
        total,
        completed,
        failed,
        avgProcessingTimeMs: 0, // Would calculate
      };
      await this.batchRepository.save(batch);
    }

    batch.status = failed === 0 ? 'completed' : failed === total ? 'failed' : 'partial';
    batch.completedAt = new Date();
    await this.batchRepository.save(batch);

    this.eventEmitter.emit('batch.completed', {
      batchId,
      completed,
      failed,
    });
  }

  // ==================== MODEL MANAGEMENT ====================

  async createExtractionModel(dto: ModelTrainingDto): Promise<ExtractionModelEntity> {
    const model = this.modelRepository.create({
      ...dto,
      configuration: dto.configuration,
      status: 'training',
      training: {
        datasetSize: 0,
        trainTestSplit: 0.8,
        trainingDurationMs: 0,
        startedAt: new Date(),
      },
      performance: {},
    });

    const saved = await this.modelRepository.save(model);

    // Train asynchronously
    this.trainExtractionModel(saved.id);

    return saved;
  }

  private async trainExtractionModel(modelId: string): Promise<void> {
    const model = await this.modelRepository.findOne({ where: { id: modelId } });
    if (!model) return;

    try {
      model.status = 'training';
      await this.modelRepository.save(model);

      await new Promise(resolve => setTimeout(resolve, 10000));

      model.status = 'validated';
      model.training = {
        datasetSize: 5000,
        trainTestSplit: 0.8,
        trainingDurationMs: 10000,
        startedAt: new Date(Date.now() - 10000),
        completedAt: new Date(),
      };
      model.performance = {
        fieldLevelF1: { invoice_number: 0.98, date: 0.95, total_amount: 0.97 },
        overallF1: 0.96,
        precision: 0.95,
        recall: 0.94,
        tableExtractionAccuracy: 0.92,
        keyValueAccuracy: 0.93,
      };

      await this.modelRepository.save(model);

      this.eventEmitter.emit('extractionModel.trained', {
        modelId: model.id,
        performance: model.performance,
      });
    } catch (error) {
      model.status = 'failed';
      model.training = { ...model.training, error: error.message };
      await this.modelRepository.save(model);
    }
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async processPendingDocuments(): Promise<void> {
    this.logger.debug('Processing pending documents');

    const pendingDocs = await this.documentRepository
      .createQueryBuilder('d')
      .where('d.status = :status', { status: DocumentStatus.UPLOADED })
      .andWhere('d.deletedAt IS NULL')
      .take(10)
      .getMany();

    for (const doc of pendingDocs) {
      try {
        await this.processDocument({ documentId: doc.id });
      } catch (error) {
        this.logger.error(`Failed to process document ${doc.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldDocuments(): Promise<void> {
    const retentionDays = this.configService.get('DOCUMENT_RETENTION_DAYS', 365);
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const result = await this.documentRepository
      .createQueryBuilder()
      .update()
      .set({ deletedAt: new Date() })
      .where('status IN (:...statuses)', {
        statuses: [DocumentStatus.COMPLETED, DocumentStatus.ARCHIVED, DocumentStatus.FAILED],
      })
      .andWhere('updatedAt < :cutoff', { cutoff })
      .execute();

    this.logger.log(`Archived ${result.affected || 0} old documents`);
  }
}