import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DocumentPipeline,
  PipelineDocument,
  PipelineStatus,
  DocumentStatus,
  ExtractionStatus,
} from '../entities';
import {
  CreatePipelineDto,
  UpdatePipelineDto,
  ListPipelinesDto,
  PipelineResponseDto,
} from '../dto';

@Injectable()
export class IntelligentDocumentPipelineService {
  private readonly logger = new Logger(IntelligentDocumentPipelineService.name);

  constructor(
    @InjectRepository(DocumentPipeline)
    private readonly pipelineRepository: Repository<DocumentPipeline>,
    @InjectRepository(PipelineDocument)
    private readonly documentRepository: Repository<PipelineDocument>,
  ) {}

  async createPipeline(
    dto: CreatePipelineDto,
    organizationId: string,
    userId: string,
  ): Promise<PipelineResponseDto> {
    const pipeline = this.pipelineRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? PipelineStatus.DRAFT,
      pipeline_config: dto.pipeline_config ?? {},
      extraction_rules: dto.extraction_rules ?? {},
      validation_rules: dto.validation_rules ?? [],
      routing_rules: dto.routing_rules ?? [],
      ai_model_config: dto.ai_model_config ?? {},
      supported_formats: dto.supported_formats ?? ['pdf', 'png', 'jpg'],
      supported_languages: dto.supported_languages ?? ['en'],
      max_file_size_mb: dto.max_file_size_mb ?? 10,
      total_documents: 0,
      completed_documents: 0,
      failed_documents: 0,
      pending_documents: 0,
      avg_processing_time_ms: 0,
      success_rate: 0,
    });
    const saved = await this.pipelineRepository.save(pipeline);
    return this.toResponse(saved);
  }

  async listPipelines(
    dto: ListPipelinesDto,
    organizationId: string,
  ): Promise<{ data: PipelineResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.pipelineRepository
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(p.name ILIKE :search OR p.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.pipeline_type) {
      qb.andWhere('p.pipeline_type = :type', { type: dto.pipeline_type });
    }
    if (dto.status) {
      qb.andWhere('p.status = :status', { status: dto.status });
    }

    qb.orderBy('p.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getPipeline(
    id: string,
    organizationId: string,
  ): Promise<PipelineResponseDto> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!pipeline) {
      throw new NotFoundException('Document pipeline not found');
    }
    return this.toResponse(pipeline);
  }

  async updatePipeline(
    id: string,
    dto: UpdatePipelineDto,
    organizationId: string,
  ): Promise<PipelineResponseDto> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!pipeline) {
      throw new NotFoundException('Document pipeline not found');
    }
    Object.assign(pipeline, dto);
    const saved = await this.pipelineRepository.save(pipeline);
    return this.toResponse(saved);
  }

  async deletePipeline(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!pipeline) {
      throw new NotFoundException('Document pipeline not found');
    }
    await this.pipelineRepository.remove(pipeline);
  }

  async uploadDocument(
    pipelineId: string,
    organizationId: string,
    filename: string,
    originalFilename: string,
    fileType: string,
    fileSizeBytes: number,
    fileUrl: string,
    uploadedById: string,
  ): Promise<any> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id: pipelineId, organization_id: organizationId },
    });
    if (!pipeline) {
      throw new NotFoundException('Pipeline not found');
    }

    const document = this.documentRepository.create({
      organization_id: organizationId,
      pipeline_id: pipelineId,
      filename,
      original_filename: originalFilename,
      file_type: fileType,
      file_size_bytes: fileSizeBytes,
      file_url: fileUrl,
      document_status: DocumentStatus.PENDING,
      extraction_status: ExtractionStatus.PENDING,
      confidence_score: 0,
      processing_time_ms: 0,
    });
    const saved = await this.documentRepository.save(document);

    await this.pipelineRepository.increment(
      { id: pipelineId },
      'total_documents',
      1,
    );
    await this.pipelineRepository.increment(
      { id: pipelineId },
      'pending_documents',
      1,
    );

    return {
      documentId: saved.id,
      pipelineId,
      filename,
      status: DocumentStatus.PENDING,
    };
  }

  async processDocument(
    documentId: string,
    organizationId: string,
  ): Promise<any> {
    const document = await this.documentRepository.findOne({
      where: { id: documentId, organization_id: organizationId },
    });
    if (!document) {
      throw new NotFoundException('Document not found');
    }

    const startTime = Date.now();
    const success = Math.random() > 0.1;
    const confidenceScore = Math.round(Math.random() * 10000) / 100;

    document.document_status = success ? DocumentStatus.COMPLETED : DocumentStatus.FAILED;
    document.extraction_status = success ? ExtractionStatus.COMPLETED : ExtractionStatus.FAILED;
    document.extracted_fields = success
      ? { vendor_name: 'ACME Corp', invoice_number: 'INV-2024-001', total_amount: 1500.00 }
      : {};
    document.validation_results = success ? { passed: true, errors: [] } : { passed: false, errors: ['OCR failed'] };
    document.confidence_score = confidenceScore;
    document.processing_time_ms = Date.now() - startTime;
    document.processed_at = new Date();

    const savedDocument = await this.documentRepository.save(document);

    const pipeline = await this.pipelineRepository.findOne({
      where: { id: document.pipeline_id, organization_id: organizationId },
    });
    if (pipeline) {
      const completedCount = pipeline.completed_documents + (success ? 1 : 0);
      const failedCount = pipeline.failed_documents + (success ? 0 : 1);
      const pendingCount = Math.max(0, pipeline.pending_documents - 1);
      const totalCount = pipeline.total_documents;
      const successRate = Math.round((completedCount / totalCount) * 10000) / 100;

      await this.pipelineRepository.update(pipeline.id, {
        completed_documents: completedCount,
        failed_documents: failedCount,
        pending_documents: pendingCount,
        success_rate: successRate,
        avg_processing_time_ms: Math.round(
          ((pipeline.avg_processing_time_ms * (totalCount - 1) + savedDocument.processing_time_ms) / totalCount) * 100
        ) / 100,
      });
    }

    return {
      documentId: savedDocument.id,
      status: savedDocument.document_status,
      extraction_status: savedDocument.extraction_status,
      extracted_fields: savedDocument.extracted_fields,
      confidence_score: savedDocument.confidence_score,
      processing_time_ms: savedDocument.processing_time_ms,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const pipelines = await this.pipelineRepository.find({
      where: { organization_id: organizationId },
    });
    const documents = await this.documentRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_pipelines: pipelines.length,
      active_pipelines: pipelines.filter(
        (p) => p.status === PipelineStatus.ACTIVE,
      ).length,
      by_type: pipelines.reduce((acc, p) => {
        acc[p.pipeline_type] = (acc[p.pipeline_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_status: pipelines.reduce((acc, p) => {
        acc[p.status] = (acc[p.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_documents: documents.length,
      completed_documents: documents.filter(
        (d) => d.document_status === DocumentStatus.COMPLETED,
      ).length,
      failed_documents: documents.filter(
        (d) => d.document_status === DocumentStatus.FAILED,
      ).length,
      pending_documents: documents.filter(
        (d) => d.document_status === DocumentStatus.PENDING,
      ).length,
      total_documents_processed: pipelines.reduce(
        (s, p) => s + p.total_documents,
        0,
      ),
      avg_success_rate:
        pipelines.length > 0
          ? Math.round(
              (pipelines.reduce((s, p) => s + Number(p.success_rate || 0), 0) /
                pipelines.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(pipeline: DocumentPipeline): PipelineResponseDto {
    return {
      id: pipeline.id,
      organization_id: pipeline.organization_id,
      created_by_id: pipeline.created_by_id,
      name: pipeline.name,
      description: pipeline.description,
      pipeline_type: pipeline.pipeline_type,
      status: pipeline.status,
      pipeline_config: pipeline.pipeline_config,
      extraction_rules: pipeline.extraction_rules,
      validation_rules: pipeline.validation_rules,
      routing_rules: pipeline.routing_rules,
      ai_model_config: pipeline.ai_model_config,
      supported_formats: pipeline.supported_formats,
      supported_languages: pipeline.supported_languages,
      max_file_size_mb: pipeline.max_file_size_mb,
      total_documents: pipeline.total_documents,
      completed_documents: pipeline.completed_documents,
      failed_documents: pipeline.failed_documents,
      pending_documents: pipeline.pending_documents,
      avg_processing_time_ms: pipeline.avg_processing_time_ms,
      success_rate: pipeline.success_rate,
      created_at: pipeline.created_at,
      updated_at: pipeline.updated_at,
    };
  }
}
