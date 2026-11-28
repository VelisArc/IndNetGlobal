import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import {
  KnowledgeBaseEntity,
  KnowledgeBaseStatus,
  KnowledgeBaseType,
} from '../../entities/knowledge-base/knowledge-base.entity';
import {
  KnowledgeBaseDocumentEntity,
  DocumentProcessingStatus,
  DocumentSourceType,
} from '../../entities/knowledge-base/knowledge-base-document.entity';
import {
  KnowledgeBaseChunkEntity,
} from '../../entities/knowledge-base/knowledge-base-chunk.entity';
import { EmbeddingService } from '../embedding.service';
import { LLMService } from '../llm.service';
import { EmbeddingModel, EmbeddingSourceType } from '../../entities/embedding.entity';
import { MessageRole } from '../../entities/llm-conversation.entity';
import { DocumentModule } from '../../../document/document.module';
import { DocumentService } from '../../../document/document.service';
import { AuditService } from '../../../audit/audit.service';

interface CreateKnowledgeBaseDto {
  organization_id: string;
  name: string;
  description?: string;
  type?: KnowledgeBaseType;
  configuration?: Record<string, any>;
  metadata?: Record<string, any>;
}

interface AddDocumentDto {
  knowledge_base_id: string;
  organization_id: string;
  title: string;
  description?: string;
  source_type?: DocumentSourceType;
  source_url?: string;
  source_id?: string;
  file_name?: string;
  mime_type?: string;
  file_size?: number;
  content?: string;
  metadata?: Record<string, any>;
}

interface SearchOptions {
  query: string;
  knowledge_base_ids?: string[];
  organization_id: string;
  limit?: number;
  threshold?: number;
  filters?: Record<string, any>;
  include_metadata?: boolean;
}

export interface SearchResult {
  chunk_id: string;
  document_id: string;
  knowledge_base_id: string;
  content: string;
  score: number;
  metadata: Record<string, any>;
  document_title: string;
  document_source_type: string;
}

@Injectable()
export class RAGService {
  private readonly logger = new Logger(RAGService.name);
  private readonly DEFAULT_CHUNK_SIZE = 1000;
  private readonly DEFAULT_CHUNK_OVERLAP = 200;
  private readonly DEFAULT_EMBEDDING_MODEL = 'text-embedding-3-large';

  constructor(
    @InjectRepository(KnowledgeBaseEntity)
    private readonly kbRepo: Repository<KnowledgeBaseEntity>,
    @InjectRepository(KnowledgeBaseDocumentEntity)
    private readonly docRepo: Repository<KnowledgeBaseDocumentEntity>,
    @InjectRepository(KnowledgeBaseChunkEntity)
    private readonly chunkRepo: Repository<KnowledgeBaseChunkEntity>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly embeddingService: EmbeddingService,
    private readonly llmService: LLMService,
    private readonly documentService: DocumentService,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Knowledge Base Management
  // ============================================================

  async createKnowledgeBase(
    dto: CreateKnowledgeBaseDto,
    actorId?: string,
  ): Promise<KnowledgeBaseEntity> {
    const kb = this.kbRepo.create({
      ...dto,
      type: dto.type || KnowledgeBaseType.DOCUMENTS,
      configuration: dto.configuration || {
        chunk_size: this.DEFAULT_CHUNK_SIZE,
        chunk_overlap: this.DEFAULT_CHUNK_OVERLAP,
        embedding_model: this.DEFAULT_EMBEDDING_MODEL,
        similarity_threshold: 0.75,
        max_results: 10,
      },
      metadata: dto.metadata || {},
      status: KnowledgeBaseStatus.ACTIVE,
    });

    const saved = await this.kbRepo.save(kb);

    await this.auditService.log({
      organization_id: dto.organization_id,
      actor_id: actorId,
      action: 'knowledge_base.create',
      resource_type: 'knowledge_base',
      resource_id: saved.id,
      metadata: { name: saved.name, type: saved.type },
    });

    return saved;
  }

  async getKnowledgeBase(
    organizationId: string,
    id: string,
  ): Promise<KnowledgeBaseEntity> {
    const kb = await this.kbRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!kb) throw new NotFoundException('Knowledge base not found');
    return kb;
  }

  async listKnowledgeBases(
    organizationId: string,
    status?: KnowledgeBaseStatus,
    type?: KnowledgeBaseType,
  ): Promise<KnowledgeBaseEntity[]> {
    const where: any = { organization_id: organizationId };
    if (status) where.status = status;
    if (type) where.type = type;
    return this.kbRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async updateKnowledgeBase(
    organizationId: string,
    id: string,
    dto: Partial<CreateKnowledgeBaseDto>,
    actorId?: string,
  ): Promise<KnowledgeBaseEntity> {
    const kb = await this.getKnowledgeBase(organizationId, id);
    const allowedFields: Array<keyof KnowledgeBaseEntity> = [
      'name',
      'description',
      'type',
      'status',
      'configuration',
      'metadata',
    ];
    for (const key of allowedFields) {
      if (dto[key] !== undefined) (kb as any)[key] = dto[key];
    }
    kb.updated_at = new Date();
    const saved = await this.kbRepo.save(kb);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'knowledge_base.update',
      resource_type: 'knowledge_base',
      resource_id: id,
      metadata: dto,
    });

    return saved;
  }

  async deleteKnowledgeBase(
    organizationId: string,
    id: string,
    actorId?: string,
  ): Promise<void> {
    const kb = await this.getKnowledgeBase(organizationId, id);
    await this.kbRepo.remove(kb);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'knowledge_base.delete',
      resource_type: 'knowledge_base',
      resource_id: id,
    });
  }

  // ============================================================
  // Document Management
  // ============================================================

  async addDocument(
    dto: AddDocumentDto,
    actorId?: string,
  ): Promise<KnowledgeBaseDocumentEntity> {
    const kb = await this.getKnowledgeBase(dto.organization_id, dto.knowledge_base_id);

    let contentHash: string | undefined;
    if (dto.content) {
      const crypto = await import('crypto');
      contentHash = crypto.createHash('sha256').update(dto.content).digest('hex');

      // Check for duplicate
      const existing = await this.docRepo.findOne({
        where: {
          knowledge_base_id: dto.knowledge_base_id,
          content_hash: contentHash,
          is_active: true,
        },
      });
      if (existing) {
        throw new BadRequestException('Document with same content already exists');
      }
    }

    const document = this.docRepo.create({
      ...dto,
      source_type: dto.source_type || DocumentSourceType.UPLOAD,
      status: DocumentProcessingStatus.PENDING,
      metadata: dto.metadata || {},
      version: 1,
      is_active: true,
    });

    const saved = await this.docRepo.save(document);

    // Update KB document count
    await this.kbRepo.increment({ id: dto.knowledge_base_id }, 'document_count', 1);

    await this.auditService.log({
      organization_id: dto.organization_id,
      actor_id: actorId,
      action: 'knowledge_base.document.add',
      resource_type: 'knowledge_base_document',
      resource_id: saved.id,
      metadata: { title: saved.title, source_type: saved.source_type },
    });

    // Process document asynchronously
    this.processDocument(saved.id).catch((err) =>
      this.logger.error(`Document processing failed: ${err.message}`),
    );

    return saved;
  }

  async addDocumentFromContent(
    knowledgeBaseId: string,
    organizationId: string,
    title: string,
    content: string,
    metadata?: Record<string, any>,
    actorId?: string,
  ): Promise<KnowledgeBaseDocumentEntity> {
    return this.addDocument({
      knowledge_base_id: knowledgeBaseId,
      organization_id: organizationId,
      title,
      content,
      source_type: DocumentSourceType.MANUAL,
      metadata,
    }, actorId);
  }

  async getDocument(
    organizationId: string,
    knowledgeBaseId: string,
    documentId: string,
  ): Promise<KnowledgeBaseDocumentEntity> {
    const doc = await this.docRepo.findOne({
      where: {
        id: documentId,
        knowledge_base_id: knowledgeBaseId,
        organization_id: organizationId,
      },
    });
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  async listDocuments(
    organizationId: string,
    knowledgeBaseId: string,
    status?: DocumentProcessingStatus,
    page = 1,
    limit = 20,
  ): Promise<{ items: KnowledgeBaseDocumentEntity[]; total: number }> {
    const where: any = {
      knowledge_base_id: knowledgeBaseId,
      organization_id: organizationId,
    };
    if (status) where.status = status;

    const [items, total] = await this.docRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  async deleteDocument(
    organizationId: string,
    knowledgeBaseId: string,
    documentId: string,
    actorId?: string,
  ): Promise<void> {
    const doc = await this.getDocument(organizationId, knowledgeBaseId, documentId);
    doc.is_active = false;
    await this.docRepo.save(doc);

    // Delete associated chunks
    await this.chunkRepo.delete({ document_id: documentId });

    // Update KB document count
    await this.kbRepo.decrement({ id: knowledgeBaseId }, 'document_count', 1);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'knowledge_base.document.delete',
      resource_type: 'knowledge_base_document',
      resource_id: documentId,
    });
  }

  // ============================================================
  // Document Processing
  // ============================================================

  async processDocument(documentId: string): Promise<void> {
    const document = await this.docRepo.findOne({
      where: { id: documentId },
      relations: ['knowledge_base'],
    });
    if (!document) {
      throw new NotFoundException('Document not found');
    }

    if (document.status === DocumentProcessingStatus.PROCESSING) {
      return; // Already processing
    }

    document.status = DocumentProcessingStatus.PROCESSING;
    await this.docRepo.save(document);

    try {
      let content = document.metadata?.content as string | undefined;

      // If no content in metadata, try to fetch from source
      if (!content) {
        content = await this.fetchDocumentContent(document);
      }

      if (!content) {
        throw new Error('No content available for document');
      }

      // Chunk the content
      const chunks = this.chunkContent(content, document.knowledge_base.configuration);

      // Generate embeddings for chunks
      const chunkEntities: KnowledgeBaseChunkEntity[] = [];
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const embeddingResults = await this.embeddingService.generateEmbeddings(document.organization_id, {
          organization_id: document.organization_id,
          source_type: EmbeddingSourceType.KNOWLEDGE_BASE,
          items: [{
            source_id: `${document.id}:${i}`,
            content: chunk.content,
            metadata: { knowledge_base_id: document.knowledge_base_id, document_id: document.id },
          }],
          model: (document.knowledge_base.configuration?.embedding_model || this.DEFAULT_EMBEDDING_MODEL) as EmbeddingModel,
        });
        const embedding = embeddingResults[0]?.vector || [];

        const chunkEntity = this.chunkRepo.create({
          knowledge_base_id: document.knowledge_base_id,
          document_id: document.id,
          organization_id: document.organization_id,
          chunk_index: i,
          content: chunk.content,
          token_count: chunk.token_count,
          embedding_model: document.knowledge_base.configuration?.embedding_model || this.DEFAULT_EMBEDDING_MODEL,
          embedding,
          metadata: {
            ...chunk.metadata,
            document_title: document.title,
            document_source_type: document.source_type,
          },
          section_title: chunk.section_title,
          section_path: chunk.section_path,
        });
        chunkEntities.push(chunkEntity);
      }

      // Save chunks in batches
      const batchSize = 100;
      for (let i = 0; i < chunkEntities.length; i += batchSize) {
        const batch = chunkEntities.slice(i, i + batchSize);
        await this.chunkRepo.save(batch);
      }

      // Update document
      document.status = DocumentProcessingStatus.COMPLETED;
      document.chunk_count = chunks.length;
      document.token_count = chunks.reduce((sum, c) => sum + c.token_count, 0);
      document.processed_at = new Date();
      await this.docRepo.save(document);

      // Update KB stats
      await this.kbRepo.increment({ id: document.knowledge_base_id }, 'total_chunks', chunks.length);
      await this.kbRepo.increment({ id: document.knowledge_base_id }, 'total_tokens', document.token_count);
      await this.kbRepo.update(document.knowledge_base_id, {
        last_indexed_at: new Date(),
      });

      await this.auditService.log({
        organization_id: document.organization_id,
        action: 'knowledge_base.document.process',
        resource_type: 'knowledge_base_document',
        resource_id: documentId,
        metadata: { chunk_count: chunks.length, token_count: document.token_count },
      });
    } catch (error) {
      document.status = DocumentProcessingStatus.FAILED;
      document.processing_error = error.message;
      await this.docRepo.save(document);

      this.logger.error(`Document processing failed for ${documentId}:`, error);
      throw error;
    }
  }

  private async fetchDocumentContent(document: KnowledgeBaseDocumentEntity): Promise<string | null> {
    switch (document.source_type) {
      case DocumentSourceType.UPLOAD:
      case DocumentSourceType.MANUAL:
        return document.metadata?.content as string | null;

      case DocumentSourceType.CATALOG:
        // Fetch from catalog module
        if (document.source_id) {
          // This would integrate with the catalog module
          return `Catalog item: ${document.source_id}`;
        }
        return null;

      case DocumentSourceType.CONTRACT:
        // Fetch the tenant-owned file and index only directly readable text.
        if (document.source_id) {
          const source = await this.documentService.getDocumentById(document.organization_id, document.source_id);
          const mimeType = String(source.type || '').toLowerCase();
          if (!mimeType.startsWith('text/') && !['application/json', 'application/xml'].includes(mimeType)) {
            return document.metadata?.content as string | null;
          }
          const bytes = await this.documentService.getDocumentContent(document.organization_id, document.source_id);
          return bytes.toString('utf8');
        }
        return null;

      default:
        return document.metadata?.content as string | null;
    }
  }

  private chunkContent(
    content: string,
    configuration: Record<string, any>,
  ): Array<{ content: string; token_count: number; metadata: Record<string, any>; section_title?: string; section_path?: string }> {
    const chunkSize = configuration?.chunk_size || this.DEFAULT_CHUNK_SIZE;
    const chunkOverlap = configuration?.chunk_overlap || this.DEFAULT_CHUNK_OVERLAP;

    // Simple text chunking - can be enhanced with semantic chunking
    const chunks: Array<{ content: string; token_count: number; metadata: Record<string, any>; section_title?: string; section_path?: string }> = [];

    let start = 0;
    while (start < content.length) {
      const end = Math.min(start + chunkSize, content.length);
      let chunkContent = content.slice(start, end);

      // Try to break at sentence boundary
      if (end < content.length) {
        const lastPeriod = chunkContent.lastIndexOf('. ');
        const lastNewline = chunkContent.lastIndexOf('\n');
        const breakPoint = Math.max(lastPeriod, lastNewline);
        if (breakPoint > chunkSize * 0.5) {
          chunkContent = chunkContent.slice(0, breakPoint + 1);
        }
      }

      const tokenCount = Math.ceil(chunkContent.length / 4);

      chunks.push({
        content: chunkContent.trim(),
        token_count: tokenCount,
        metadata: {},
      });

      start = end - chunkOverlap;
      if (start >= content.length) break;
    }

    return chunks;
  }

  // ============================================================
  // Search
  // ============================================================

  async search(options: SearchOptions): Promise<SearchResult[]> {
    const queryVector = await this.createQueryEmbedding(options.organization_id, options.query);
    const threshold = options.threshold ?? 0.75;
    const candidates = await this.getSearchCandidates(options);
    return candidates
      .map((row) => {
        const vector = this.parseEmbedding(row.embedding);
        const score = vector ? this.cosineSimilarity(queryVector, vector) : 0;
        return this.toSearchResult(row, score, options.include_metadata !== false);
      })
      .filter((result) => result.score >= threshold)
      .sort((a, b) => b.score - a.score)
      .slice(0, this.clampSearchLimit(options.limit));
  }

  async hybridSearch(options: SearchOptions & { keyword_weight?: number }): Promise<SearchResult[]> {
    const candidates = await this.getSearchCandidates(options);
    let queryVector: number[] | undefined;
    try {
      queryVector = await this.createQueryEmbedding(options.organization_id, options.query);
    } catch (error) {
      this.logger.warn(`Vector search unavailable; using keyword ranking: ${(error as Error).message}`);
    }

    const queryText = options.query.trim().toLocaleLowerCase();
    const terms = [...new Set(queryText.split(/[^\p{L}\p{N}]+/u).filter((term) => term.length > 1))];
    const keywordWeight = Math.max(0, Math.min(0.8, options.keyword_weight ?? 0.25));
    const minimumScore = options.threshold ?? (queryVector ? 0.5 : 0.15);
    return candidates
      .map((row) => {
        const content = String(row.content || '');
        const normalizedContent = content.toLocaleLowerCase();
        const matchedTerms = terms.filter((term) => normalizedContent.includes(term)).length;
        const coverage = terms.length ? matchedTerms / terms.length : 0;
        const phraseBoost = queryText.length > 0 && normalizedContent.includes(queryText) ? 0.25 : 0;
        const keywordScore = Math.min(1, coverage + phraseBoost);
        const vector = this.parseEmbedding(row.embedding);
        const vectorScore = queryVector && vector
          ? Math.max(0, this.cosineSimilarity(queryVector, vector))
          : 0;
        const score = queryVector
          ? vectorScore * (1 - keywordWeight) + keywordScore * keywordWeight
          : keywordScore;
        return this.toSearchResult(row, score, options.include_metadata !== false);
      })
      .filter((result) => result.score >= minimumScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, this.clampSearchLimit(options.limit));
  }

  private async createQueryEmbedding(organizationId: string, query: string): Promise<number[]> {
    if (!query.trim()) throw new BadRequestException('Search query cannot be empty');
    const [result] = await this.embeddingService.generateEmbeddings(organizationId, {
      organization_id: organizationId,
      source_type: EmbeddingSourceType.KNOWLEDGE_BASE,
      items: [{
        source_id: `query:${Date.now()}:${Math.random().toString(36).slice(2)}`,
        content: query,
        metadata: { query: true },
      }],
      model: EmbeddingModel.TEXT_EMBEDDING_3_LARGE,
    });
    if (!result?.vector?.length) throw new BadRequestException('Could not create a search embedding');
    return result.vector;
  }

  private async getSearchCandidates(options: SearchOptions): Promise<any[]> {
    const query = this.chunkRepo
      .createQueryBuilder('chunk')
      .innerJoin(KnowledgeBaseDocumentEntity, 'document', 'document.id = chunk.document_id')
      .select('chunk.id', 'chunk_id')
      .addSelect('chunk.document_id', 'document_id')
      .addSelect('chunk.knowledge_base_id', 'knowledge_base_id')
      .addSelect('chunk.content', 'content')
      .addSelect('chunk.embedding', 'embedding')
      .addSelect('chunk.metadata', 'metadata')
      .addSelect('document.title', 'document_title')
      .addSelect('document.source_type', 'document_source_type')
      .where('chunk.organization_id = :organizationId', { organizationId: options.organization_id })
      .andWhere('document.is_active = :isActive', { isActive: true })
      .andWhere('document.status = :status', { status: DocumentProcessingStatus.COMPLETED });

    if (options.knowledge_base_ids?.length) {
      query.andWhere('chunk.knowledge_base_id IN (:...knowledgeBaseIds)', {
        knowledgeBaseIds: options.knowledge_base_ids,
      });
    }

    const rows = await query.getRawMany();
    return rows.filter((row: any) => {
      const metadata = this.parseMetadata(row.metadata);
      return Object.entries(options.filters || {}).every(([key, value]) => metadata[key] === value);
    });
  }

  private parseEmbedding(value: unknown): number[] | null {
    let parsed: unknown = value;
    if (typeof parsed === 'string') {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        return null;
      }
    }
    if (!Array.isArray(parsed)) return null;
    const vector = parsed.map(Number);
    return vector.length && vector.every(Number.isFinite) ? vector : null;
  }

  private parseMetadata(value: unknown): Record<string, any> {
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>;
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      } catch {
        return {};
      }
    }
    return {};
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length || !a.length) return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let index = 0; index < a.length; index++) {
      dot += a[index] * b[index];
      normA += a[index] * a[index];
      normB += b[index] * b[index];
    }
    const denominator = Math.sqrt(normA * normB);
    return denominator ? dot / denominator : 0;
  }

  private toSearchResult(row: any, score: number, includeMetadata: boolean): SearchResult {
    return {
      chunk_id: row.chunk_id,
      document_id: row.document_id,
      knowledge_base_id: row.knowledge_base_id,
      content: row.content,
      score,
      metadata: includeMetadata ? this.parseMetadata(row.metadata) : {},
      document_title: row.document_title,
      document_source_type: row.document_source_type,
    };
  }

  private clampSearchLimit(limit?: number): number {
    return Math.max(1, Math.min(100, Math.floor(Number(limit) || 10)));
  }

  // ============================================================
  // RAG Query with LLM
  // ============================================================

  async queryWithContext(
    organizationId: string,
    query: string,
    knowledgeBaseIds: string[],
    llmModel?: string,
    systemPrompt?: string,
  ): Promise<{ answer: string; sources: SearchResult[]; confidence: number }> {
    // Search for relevant chunks
    const sources = await this.search({
      query,
      knowledge_base_ids: knowledgeBaseIds,
      organization_id: organizationId,
      limit: 10,
      threshold: 0.7,
    });

    if (sources.length === 0) {
      return {
        answer: 'I could not find relevant information in the knowledge base to answer your question.',
        sources: [],
        confidence: 0,
      };
    }

    // Build context from sources
    const context = sources
      .map((s, i) => `[Source ${i + 1}: ${s.document_title}]\n${s.content}`)
      .join('\n\n---\n\n');

    const defaultSystemPrompt = `You are an AI assistant for IndNetGlobal, a B2B procurement platform.
Answer questions based ONLY on the provided context from the company's knowledge base.
If the context doesn't contain enough information, say so clearly.
Cite sources using [Source X] format.
Be concise, professional, and accurate.`;

    const messages = [
      { role: MessageRole.SYSTEM, content: systemPrompt || defaultSystemPrompt },
      { role: MessageRole.USER, content: `Context:\n${context}\n\nQuestion: ${query}` },
    ];

    const modelConfig = await this.llmService.getDefaultModel(organizationId, 'chat');
    if (!modelConfig) {
      throw new Error('No default LLM model configured');
    }

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages,
      temperature: 0.3,
      max_tokens: 2000,
    });

    // Calculate confidence based on source scores
    const avgScore = sources.reduce((sum, s) => sum + s.score, 0) / sources.length;
    const confidence = Math.min(avgScore * 1.2, 1.0);

    return {
      answer: response.content,
      sources,
      confidence,
    };
  }

  // ============================================================
  // Statistics
  // ============================================================

  async getKnowledgeBaseStats(organizationId: string, knowledgeBaseId: string): Promise<{
    document_count: number;
    total_chunks: number;
    total_tokens: number;
    status_distribution: Record<string, number>;
    source_type_distribution: Record<string, number>;
    last_indexed_at: Date | null;
  }> {
    const kb = await this.getKnowledgeBase(organizationId, knowledgeBaseId);

    const statusDist = await this.docRepo
      .createQueryBuilder('doc')
      .select('doc.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('doc.knowledge_base_id = :kbId', { kbId: knowledgeBaseId })
      .andWhere('doc.organization_id = :orgId', { orgId: organizationId })
      .groupBy('doc.status')
      .getRawMany();

    const sourceTypeDist = await this.docRepo
      .createQueryBuilder('doc')
      .select('doc.source_type', 'source_type')
      .addSelect('COUNT(*)', 'count')
      .where('doc.knowledge_base_id = :kbId', { kbId: knowledgeBaseId })
      .andWhere('doc.organization_id = :orgId', { orgId: organizationId })
      .groupBy('doc.source_type')
      .getRawMany();

    return {
      document_count: kb.document_count,
      total_chunks: kb.total_chunks,
      total_tokens: kb.total_tokens,
      status_distribution: statusDist.reduce((acc, r) => ({ ...acc, [r.status]: parseInt(r.count) }), {}),
      source_type_distribution: sourceTypeDist.reduce((acc, r) => ({ ...acc, [r.source_type]: parseInt(r.count) }), {}),
      last_indexed_at: kb.last_indexed_at,
    };
  }
}
