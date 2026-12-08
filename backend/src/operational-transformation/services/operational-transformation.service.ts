import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  OtDocument,
  OtOperation,
  DocumentStatus,
} from '../entities';
import {
  CreateDocumentDto,
  UpdateDocumentDto,
  ListDocumentsDto,
  DocumentResponseDto,
} from '../dto';

@Injectable()
export class OperationalTransformationService {
  private readonly logger = new Logger(OperationalTransformationService.name);

  constructor(
    @InjectRepository(OtDocument)
    private readonly documentRepository: Repository<OtDocument>,
    @InjectRepository(OtOperation)
    private readonly operationRepository: Repository<OtOperation>,
  ) {}

  async createDocument(
    dto: CreateDocumentDto,
    organizationId: string,
    userId: string,
  ): Promise<DocumentResponseDto> {
    const document = this.documentRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? DocumentStatus.ACTIVE,
      content: dto.content ?? '',
      version: 0,
      operation_history: [],
      metadata: dto.metadata ?? {},
      collaborators: dto.collaborators ?? [userId],
      permissions: dto.permissions ?? [],
      formatting: dto.formatting ?? {},
      total_operations: 0,
      total_collaborators: dto.collaborators ? dto.collaborators.length : 1,
    });
    const saved = await this.documentRepository.save(document);
    return this.toResponse(saved);
  }

  async listDocuments(
    dto: ListDocumentsDto,
    organizationId: string,
  ): Promise<{ data: DocumentResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.documentRepository
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(d.title ILIKE :search OR d.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.document_type) {
      qb.andWhere('d.document_type = :type', { type: dto.document_type });
    }
    if (dto.status) {
      qb.andWhere('d.status = :status', { status: dto.status });
    }

    qb.orderBy('d.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getDocument(
    id: string,
    organizationId: string,
  ): Promise<DocumentResponseDto> {
    const document = await this.documentRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!document) {
      throw new NotFoundException('Document not found');
    }
    return this.toResponse(document);
  }

  async updateDocument(
    id: string,
    dto: UpdateDocumentDto,
    organizationId: string,
  ): Promise<DocumentResponseDto> {
    const document = await this.documentRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!document) {
      throw new NotFoundException('Document not found');
    }
    Object.assign(document, dto);
    const saved = await this.documentRepository.save(document);
    return this.toResponse(saved);
  }

  async deleteDocument(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const document = await this.documentRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!document) {
      throw new NotFoundException('Document not found');
    }
    await this.documentRepository.remove(document);
  }

  async applyOperation(
    documentId: string,
    organizationId: string,
    userId: string,
    operations: any[],
    baseRevision: number,
  ): Promise<any> {
    const document = await this.documentRepository.findOne({
      where: { id: documentId, organization_id: organizationId },
    });
    if (!document) {
      throw new NotFoundException('Document not found');
    }

    if (document.version !== baseRevision) {
      throw new BadRequestException(
        `Revision conflict: document version is ${document.version}, expected ${baseRevision}`,
      );
    }

    const newVersion = document.version + 1;
    const operation = this.operationRepository.create({
      organization_id: organizationId,
      document_id: documentId,
      user_id: userId,
      document_version: newVersion,
      operations,
      base_revision: { revision: baseRevision },
      target_revision: { revision: newVersion },
      is_committed: true,
    });
    const savedOperation = await this.operationRepository.save(operation);

    document.version = newVersion;
    document.operation_history = [
      ...document.operation_history,
      { operation_id: savedOperation.id, version: newVersion, user_id: userId, timestamp: new Date() },
    ];
    document.total_operations += 1;
    document.last_operation_at = new Date();
    await this.documentRepository.save(document);

    return {
      operationId: savedOperation.id,
      documentId,
      newVersion,
      baseRevision,
      appliedAt: new Date(),
    };
  }

  async getDocumentHistory(
    documentId: string,
    organizationId: string,
  ): Promise<any> {
    const operations = await this.operationRepository.find({
      where: { document_id: documentId, organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
    return {
      documentId,
      total_operations: operations.length,
      operations,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const documents = await this.documentRepository.find({
      where: { organization_id: organizationId },
    });
    const operations = await this.operationRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_documents: documents.length,
      active_documents: documents.filter(
        (d) => d.status === DocumentStatus.ACTIVE,
      ).length,
      by_type: documents.reduce((acc, d) => {
        acc[d.document_type] = (acc[d.document_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_status: documents.reduce((acc, d) => {
        acc[d.status] = (acc[d.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_operations: documents.reduce(
        (s, d) => s + d.total_operations,
        0,
      ),
      total_collaborators: documents.reduce(
        (s, d) => s + d.total_collaborators,
        0,
      ),
      operation_executions: operations.length,
      avg_version:
        documents.length > 0
          ? Math.round(
              documents.reduce((s, d) => s + d.version, 0) /
                documents.length,
            )
          : 0,
    };
  }

  private toResponse(document: OtDocument): DocumentResponseDto {
    return {
      id: document.id,
      organization_id: document.organization_id,
      created_by_id: document.created_by_id,
      title: document.title,
      description: document.description,
      document_type: document.document_type,
      status: document.status,
      content: document.content,
      version: document.version,
      operation_history: document.operation_history,
      metadata: document.metadata,
      collaborators: document.collaborators,
      permissions: document.permissions,
      parent_document_id: document.parent_document_id,
      formatting: document.formatting,
      total_operations: document.total_operations,
      total_collaborators: document.total_collaborators,
      last_operation_at: document.last_operation_at,
      created_at: document.created_at,
      updated_at: document.updated_at,
    };
  }
}
