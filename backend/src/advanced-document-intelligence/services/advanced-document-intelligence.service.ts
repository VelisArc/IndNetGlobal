import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

import {
  AdvancedDocumentIntelligence,
  DocumentProcessingJob,
  DocumentModel,
  DocumentExtraction,
  DocumentClassification,
  DocumentValidation,
} from '../entities';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

@Injectable()
export class AdvancedDocumentIntelligenceService {
  private readonly logger = new Logger(AdvancedDocumentIntelligenceService.name);

  constructor(
    @InjectRepository(AdvancedDocumentIntelligence)
    private readonly documentRepository: Repository<AdvancedDocumentIntelligence>,
    @InjectRepository(DocumentProcessingJob)
    private readonly jobRepository: Repository<DocumentProcessingJob>,
    @InjectRepository(DocumentModel)
    private readonly modelRepository: Repository<DocumentModel>,
    @InjectRepository(DocumentExtraction)
    private readonly extractionRepository: Repository<DocumentExtraction>,
    @InjectRepository(DocumentClassification)
    private readonly classificationRepository: Repository<DocumentClassification>,
    @InjectRepository(DocumentValidation)
    private readonly validationRepository: Repository<DocumentValidation>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @Inject(HttpService)
    private readonly httpService: HttpService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  async processDocument(
    file: Express.Multer.File,
    options: {
      organizationId: string;
      userId: string;
      documentType?: string;
      extractEntities?: boolean;
      extractKeyValuePairs?: boolean;
      extractTables?: boolean;
      validate?: boolean;
      generateSummary?: boolean;
      outputFormat?: 'json' | 'markdown' | 'txt';
    },
  ): Promise<{ jobId: string; status: string; preview?: string }> {
    const organization = await this.organizationRepository.findOne({
      where: { id: options.organizationId },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const job = this.jobRepository.create({
      organizationId: options.organizationId,
      triggeredById: options.userId,
      documentId: uuidv4(),
      fileName: file.originalname,
      fileSize: file.size,
      mimeType: file.mimetype,
      documentType: options.documentType || 'generic',
      status: 'pending' as any,
      configuration: {
        extractEntities: options.extractEntities ?? true,
        extractKeyValuePairs: options.extractKeyValuePairs ?? true,
        extractTables: options.extractTables ?? true,
        validate: options.validate ?? true,
        generateSummary: options.generateSummary ?? true,
        outputFormat: options.outputFormat || 'json',
      },
      startedAt: new Date(),
      completedAt: null as any,
      duration: null as any,
      extractionResult: null as any,
      validationResult: null as any,
      summary: null as any,
      error: null as any,
    });

    const savedJob = await this.jobRepository.save(job);

    this.eventEmitter.emit('document-processing.job.queued', {
      jobId: savedJob.id,
      organizationId: options.organizationId,
      userId: options.userId,
    });

    // Process async
    setImmediate(async () => {
      await this.processDocumentJob(savedJob.id);
    });

    return {
      jobId: savedJob.id,
      status: 'pending',
    };
  }

  private async processDocumentJob(jobId: string): Promise<void> {
    const job = await this.jobRepository.findOne({
      where: { id: jobId },
      relations: ['organization'],
    });

    if (!job) {
      this.logger.error(`Document processing job not found: ${jobId}`);
      return;
    }

    try {
      job.status = 'processing' as any;
      job.startedAt = new Date();
      await this.jobRepository.save(job);

      this.eventEmitter.emit('document-processing.job.processing', {
        jobId,
      });

      // Simulate document processing (in production, would call actual OCR/AI services)
      const extractionResult = {
        entities: [
          { type: 'date', value: '2026-12-01', confidence: 0.95 },
          { type: 'currency', value: 'USD', confidence: 0.98 },
          { type: 'amount', value: '1000.00', confidence: 0.92 },
        ],
        keyValuePairs: {
          'Invoice Number': 'INV-2026-001',
          'Date': '2026-12-01',
          'Total Amount': '$1,000.00',
        },
        tables: [
          {
            headers: ['Item', 'Quantity', 'Price', 'Total'],
            rows: [
              ['Widget A', 10, 50.00, 500.00],
              ['Widget B', 5, 100.00, 500.00],
            ],
          },
        ],
        text: 'Invoice for Widget A and Widget B purchases',
      };

      const summary = `Processed ${job.fileName} (${job.fileSize} bytes). Extracted ${extractionResult.entities.length} entities, ${Object.keys(extractionResult.keyValuePairs).length} key-value pairs, and 1 table.`;

      job.extractionResult = extractionResult;
      job.summary = summary;
      job.status = 'completed' as any;
      job.completedAt = new Date();
      job.duration = job.completedAt.getTime() - job.startedAt.getTime();

      await this.jobRepository.save(job);

      this.eventEmitter.emit('document-processing.job.completed', {
        jobId,
        organizationId: job.organizationId,
        userId: job.triggeredById,
        extractionResult,
        summary,
      });
    } catch (error) {
      this.logger.error(`Document processing failed: ${error.message}`, error.stack);

      job.status = 'failed' as any;
      job.completedAt = new Date();
      job.duration = job.completedAt.getTime() - job.startedAt.getTime();
      job.error = { message: error.message, code: 'PROCESSING_FAILED' };

      await this.jobRepository.save(job);

      this.eventEmitter.emit('document-processing.job.failed', {
        jobId,
        organizationId: job.organizationId,
        error: error.message,
      });
    }
  }

  async findAllDocuments(
    organizationId: string,
    filters: {
      status?: string;
      type?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: DocumentProcessingJob[]; total: number; page: number; limit: number }> {
    const queryBuilder = this.jobRepository
      .createQueryBuilder('job')
      .where('job.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      queryBuilder.andWhere('job.status = :status', { status: filters.status });
    }

    if (filters.type) {
      queryBuilder.andWhere('job.documentType = :type', { type: filters.type });
    }

    queryBuilder.orderBy('job.startedAt', 'DESC');
    queryBuilder.skip(((filters.page || 1) - 1) * (filters.limit || 20));
    queryBuilder.take(filters.limit || 20);

    const [data, total] = await queryBuilder.getManyAndCount();

    return { data, total, page: filters.page || 1, limit: filters.limit || 20 };
  }

  async findDocumentById(id: string, organizationId: string): Promise<DocumentProcessingJob> {
    const job = await this.jobRepository.findOne({
      where: { id, organizationId },
    });

    if (!job) {
      throw new NotFoundException('Document processing job not found');
    }

    return job;
  }

  async getDocumentContent(id: string, organizationId: string): Promise<any> {
    const job = await this.findDocumentById(id, organizationId);

    return {
      jobId: job.id,
      fileName: job.fileName,
      documentType: job.documentType,
      status: job.status,
      extractionResult: job.extractionResult,
      summary: job.summary,
      validationResult: job.validationResult,
      completedAt: job.completedAt,
    };
  }

  async deleteDocument(id: string, organizationId: string): Promise<void> {
    const job = await this.findDocumentById(id, organizationId);
    await this.jobRepository.remove(job);
  }

  async listModels(organizationId: string): Promise<any> {
    const models = await this.modelRepository.find({
      where: { organizationId },
    });

    return models;
  }

  async createModel(
    createDto: Partial<DocumentModel>,
    organizationId: string,
    userId: string,
  ): Promise<DocumentModel> {
    const model = this.modelRepository.create({
      ...createDto,
      organizationId,
      createdById: userId,
      isActive: true,
      performanceMetrics: {
        totalProcessed: 0,
        averageAccuracy: 0,
        averageProcessingTime: 0,
        errorCount: 0,
        lastUsedAt: null,
      },
    });

    return await this.modelRepository.save(model);
  }

  async getExtractionRules(documentType: string): Promise<any> {
    // Return default extraction rules for common document types
    const defaultRules: Record<string, any> = {
      invoice: {
        entities: ['date', 'currency', 'amount', 'invoice_number', 'total'],
        keyValuePairs: ['Invoice Number', 'Date', 'Total Amount', 'Tax Amount', 'Due Date'],
        tables: ['line_items'],
      },
      purchase_order: {
        entities: ['date', 'currency', 'amount', 'po_number', 'supplier_name'],
        keyValuePairs: ['PO Number', 'Date', 'Total Amount', 'Supplier Name', 'Delivery Date'],
        tables: ['items'],
      },
      contract: {
        entities: ['date', 'parties', 'effective_date', 'expiration_date'],
        keyValuePairs: ['Contract Number', 'Effective Date', 'Expiration Date', 'Parties'],
        sections: ['termination', 'liability', 'payment_terms'],
      },
      receipt: {
        entities: ['date', 'currency', 'amount', 'store_location'],
        keyValuePairs: ['Receipt Number', 'Date', 'Total Amount', 'Items Received'],
        tables: ['items'],
      },
      generic: {
        entities: ['date', 'currency', 'amount'],
        keyValuePairs: [],
        tables: [],
      },
    };

    return defaultRules[documentType.toLowerCase()] || defaultRules.generic;
  }

  async createValidationRules(
    createDto: Partial<DocumentValidation>,
  ): Promise<DocumentValidation> {
    const validation = this.validationRepository.create({
      documentType: createDto.documentType,
      rules: createDto.rules,
      organizationId: createDto.organizationId,
    });

    return await this.validationRepository.save(validation);
  }

  async getAnalytics(organizationId: string, page: number = 1): Promise<any> {
    const jobs = await this.jobRepository.find({
      where: { organizationId },
      skip: (page - 1) * 20,
      take: 20,
      order: { startedAt: 'DESC' },
    });

    const totalJobs = jobs.length;
    const successfulJobs = jobs.filter((j: any) => j.status === 'completed').length;
    const failedJobs = jobs.filter((j: any) => j.status === 'failed').length;
    const avgProcessingTime = jobs.reduce((sum: number, j: any) => sum + (j.duration || 0), 0) / totalJobs;

    const byDocumentType = jobs.reduce((acc: any, job: any) => {
      acc[job.documentType] = (acc[job.documentType] || 0) + 1;
      return acc;
    }, {});

    return {
      totalProcessed: totalJobs,
      successRate: totalJobs > 0 ? (successfulJobs / totalJobs) * 100 : 0,
      failedJobs,
      avgProcessingTime,
      byDocumentType,
      recentJobs: jobs.slice(0, 10),
    };
  }

  @Cron('0 0 * * *')
  async cleanupOldJobs(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);

    await this.jobRepository
      .createQueryBuilder()
      .delete()
      .where('completedAt < :cutoffDate', { cutoffDate })
      .andWhere('organizationId IS NOT NULL')
      .execute();
  }
}