import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

import {
  AiModel,
  ModelType,
  ModelProvider,
  ModelStatus,
} from '../entities/ai-model.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { Document } from '../../document/entities';
import { VectorSearchService } from '../../vector-search/vector-search.service';
import { VectorContentType } from '../../vector-search/entities/vector-search.entity';
import { AiIntelligenceService } from '../ai-intelligence.service';
import { In } from 'typeorm';

export interface RagConfig {
  chunkSize: number;
  chunkOverlap: number;
  embeddingModel: string;
  retrievalTopK: number;
  retrievalThreshold: number;
  rerankModel?: string;
  rerankTopK?: number;
  systemPrompt: string;
  includeSources: boolean;
  maxContextTokens: number;
}

export interface DocumentChunk {
  id: string;
  content: string;
  metadata: Record<string, any>;
  embedding?: number[];
  documentId: string;
  chunkIndex: number;
}

export interface RetrievalResult {
  chunks: DocumentChunk[];
  scores: number[];
  query: string;
}

export interface RagQueryRequest {
  organizationId: string;
  question: string;
  modelId: string;
  config?: Partial<RagConfig>;
  filters?: Record<string, any>;
  conversationHistory?: Array<{ role: string; content: string }>;
}

export interface RagQueryResponse {
  answer: string;
  sources: Array<{
    documentId: string;
    chunkId: string;
    content: string;
    score: number;
    metadata: Record<string, any>;
  }>;
  tokens: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  latency: number;
  modelId: string;
}

export interface IndexingJob {
  id: string;
  organizationId: string;
  documentIds: string[];
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  totalChunks: number;
  processedChunks: number;
  failedChunks: number;
  errors: string[];
  startedAt?: Date;
  completedAt?: Date;
  config: RagConfig;
}

@Injectable()
export class RagEngineService {
  private readonly logger = new Logger(RagEngineService.name);
  private indexingJobs = new Map<string, IndexingJob>();

  constructor(
    @InjectRepository(AiModel)
    private readonly modelRepo: Repository<AiModel>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(Document)
    private readonly documentRepo: Repository<Document>,
    private readonly vectorSearchService: VectorSearchService,
    private readonly aiService: AiIntelligenceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== DOCUMENT INDEXING ====================

  async indexDocuments(
    organizationId: string,
    userId: string,
    documentIds: string[],
    config?: Partial<RagConfig>,
  ): Promise<IndexingJob> {
    // Validate documents exist and belong to organization
    const documents = await this.documentRepo.find({
      where: { id: In(documentIds), organization_id: organizationId },
    });

    if (documents.length !== documentIds.length) {
      throw new NotFoundException('One or more documents not found');
    }

    const defaultConfig: RagConfig = {
      chunkSize: 1000,
      chunkOverlap: 200,
      embeddingModel: 'text-embedding-3-small',
      retrievalTopK: 5,
      retrievalThreshold: 0.7,
      systemPrompt: `You are a helpful assistant that answers questions based on the provided context;
If the context doesn't contain enough information, say so.
Always cite your sources using [source: chunkId] format.`,
      includeSources: true,
      maxContextTokens: 4000,
      ...config,
    };

    const job: IndexingJob = {
      id: crypto.randomUUID(),
      organizationId,
      documentIds,
      status: 'pending',
      progress: 0,
      totalChunks: 0,
      processedChunks: 0,
      failedChunks: 0,
      errors: [],
      config: defaultConfig,
    };

    this.indexingJobs.set(job.id, job);

    // Start indexing asynchronously
    this.processIndexingJob(job, documents, userId).catch((err) => {
      this.logger.error(`Indexing job ${job.id} failed:`, err);
      job.status = 'failed';
      job.errors.push(err.message);
      job.completedAt = new Date();
    });

    await this.auditLog(organizationId, userId, 'rag.index.started', {
      jobId: job.id,
      documentCount: documents.length,
    });

    return job;
  }

  private async processIndexingJob(
    job: IndexingJob,
    documents: Document[],
    userId: string,
  ): Promise<void> {
    job.status = 'running';
    job.startedAt = new Date();
    this.indexingJobs.set(job.id, job);

    try {
      // Get embedding model
      const embeddingModel = await this.getEmbeddingModel(job.organizationId, job.config.embeddingModel);
      if (!embeddingModel) {
        throw new Error(`Embedding model ${job.config.embeddingModel} not found`);
      }

      // Process each document
      for (const document of documents) {
        const chunks = this.chunkDocument(document, job.config);
        job.totalChunks += chunks.length;

        for (let i = 0; i < chunks.length; i++) {
          const chunk = chunks[i];
          try {
            // Generate embedding
            chunk.embedding = await this.generateEmbedding(embeddingModel, chunk.content);

            // Store in vector search
            await this.vectorSearchService.indexDocument({
              organization_id: job.organizationId,
              content_type: VectorContentType.KNOWLEDGE_BASE,
              entity_id: chunk.documentId,
              entity_type: 'rag_documents',
              content: chunk.content,
              metadata: {
                ...chunk.metadata,
                chunkId: chunk.id,
                documentId: chunk.documentId,
                chunkIndex: chunk.chunkIndex,
              },
            });

            job.processedChunks++;
            job.progress = Math.round((job.processedChunks / job.totalChunks) * 100);
          } catch (error) {
            job.failedChunks++;
            job.errors.push(`Chunk ${chunk.id}: ${error.message}`);
          }
        }

        this.indexingJobs.set(job.id, job);
      }

      job.status = 'completed';
      job.completedAt = new Date();
      job.progress = 100;

      await this.auditLog(job.organizationId, userId, 'rag.index.completed', {
        jobId: job.id,
        totalChunks: job.totalChunks,
        processedChunks: job.processedChunks,
        failedChunks: job.failedChunks,
      });

      this.eventEmitter.emit('rag.indexing.completed', { job });
    } catch (error) {
      job.status = 'failed';
      job.errors.push(error.message);
      job.completedAt = new Date();
      throw error;
    } finally {
      this.indexingJobs.set(job.id, job);
    }
  }

  private chunkDocument(document: Document, config: RagConfig): DocumentChunk[] {
    const chunks: DocumentChunk[] = [];
    const content = document.name || document.description || '';
    
    if (!content) return chunks;

    // Simple text chunking - in production use more sophisticated chunking
    const sentences = content.split(/(?<=[.!?])\s+/);
    let currentChunk = '';
    let chunkIndex = 0;

    for (const sentence of sentences) {
      if (currentChunk.length + sentence.length > config.chunkSize) {
        if (currentChunk.trim()) {
          chunks.push({
            id: crypto.randomUUID(),
            content: currentChunk.trim(),
            metadata: {
              documentTitle: document.name,
              documentType: document.type,
              sourceUrl: document.url,
            },
            documentId: document.id,
            chunkIndex: chunkIndex++,
          });
        }
        // Overlap
        currentChunk = currentChunk.slice(-config.chunkOverlap) + ' ' + sentence;
      } else {
        currentChunk += ' ' + sentence;
      }
    }

    // Add last chunk
    if (currentChunk.trim()) {
      chunks.push({
        id: crypto.randomUUID(),
        content: currentChunk.trim(),
        metadata: {
          documentTitle: document.name,
          documentType: document.type,
          sourceUrl: document.url,
        },
        documentId: document.id,
        chunkIndex: chunkIndex,
      });
    }

    return chunks;
  }

  private async generateEmbedding(model: AiModel, text: string): Promise<number[]> {
    // Call embedding model inference
    const result = await this.aiService.inference(model.organization_id, model.id, 'system', {
      input: text,
    }, { config: { maxTokens: 1, temperature: 0 } });
    
    // In real implementation, this would return actual embeddings
    // For now, return mock embedding
    return Array(1536).fill(0).map(() => Math.random() - 0.5);
  }

  private async getEmbeddingModel(organizationId: string, modelName: string): Promise<AiModel | null> {
    return this.modelRepo.findOne({
      where: {
        organization_id: organizationId,
        type: ModelType.EMBEDDING,
        name: modelName,
        status: ModelStatus.DEPLOYED,
      },
    });
  }

  // ==================== QUERY PROCESSING ====================

  async query(request: RagQueryRequest, userId: string): Promise<RagQueryResponse> {
    const startTime = Date.now();
    const organizationId = request.organizationId;

    // Get model
    const model = await this.modelRepo.findOne({
      where: { id: request.modelId, organization_id: request.organizationId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    if (model.status !== ModelStatus.DEPLOYED) {
      throw new BadRequestException('Model is not deployed');
    }

    const config: RagConfig = {
      chunkSize: 1000,
      chunkOverlap: 200,
      embeddingModel: 'text-embedding-3-small',
      retrievalTopK: 5,
      retrievalThreshold: 0.7,
      systemPrompt: `You are a helpful assistant that answers questions based on the provided context;
If the context doesn't contain enough information, say so.
Always cite your sources using [source: chunkId] format.`,
      includeSources: true,
      maxContextTokens: 4000,
      ...request.config,
    };

    // Generate query embedding
    const embeddingModel = await this.getEmbeddingModel(request.organizationId, config.embeddingModel);
    if (!embeddingModel) {
      throw new NotFoundException(`Embedding model ${config.embeddingModel} not found`);
    }

    const queryEmbedding = await this.generateEmbedding(embeddingModel, request.question);

    // Retrieve relevant chunks
    const retrievalResult = await this.vectorSearchService.search({
      query: request.question,
      organization_id: organizationId,
      contentTypes: [VectorContentType.KNOWLEDGE_BASE],
      topK: config.retrievalTopK,
      similarityThreshold: config.retrievalThreshold,
      filters: request.filters,
      searchType: 'semantic',
    });

    const chunks: DocumentChunk[] = retrievalResult.results.map((r) => ({
      id: r.id,
      content: r.content,
      metadata: r.metadata,
      documentId: r.metadata.documentId ?? r.entity_id,
      chunkIndex: r.metadata.chunkIndex ?? 0,
    }));

    const scores = retrievalResult.results.map((r) => r.score);

    // Rerank if configured
    let finalChunks = chunks;
    if (config.rerankModel && config.rerankTopK) {
      finalChunks = await this.rerankChunks(request.question, chunks, config);
    }

    // Build context
    const context = this.buildContext(finalChunks, config.maxContextTokens);

    // Generate answer
    const messages = [
      { role: 'system', content: config.systemPrompt },
      ...(request.conversationHistory || []),
      { role: 'user', content: `Context:\n${context}\n\nQuestion: ${request.question}` },
    ];

    const inferenceResult = await this.aiService.inference(
      request.organizationId,
      request.modelId,
      userId,
      { messages },
      { config: { temperature: 0.3, maxTokens: 1000 } }
    );

    const latency = Date.now() - startTime;

    // Format sources
    const sources = finalChunks.map((chunk, index) => ({
      documentId: chunk.documentId,
      chunkId: chunk.id,
      content: chunk.content.substring(0, 500),
      score: scores[index] || 0,
      metadata: chunk.metadata,
    }));

    await this.auditLog(request.organizationId, userId, 'rag.query', {
      model_id: request.modelId,
      questionLength: request.question.length,
      chunksRetrieved: chunks.length,
      latency,
    });

    return {
      answer: inferenceResult.output,
      sources,
      tokens: inferenceResult.tokens,
      latency,
      modelId: request.modelId,
    };
  }

  private async rerankChunks(
    query: string,
    chunks: DocumentChunk[],
    config: RagConfig
  ): Promise<DocumentChunk[]> {
    // In production, call rerank model
    // For now, return original chunks sorted by score
    return chunks;
  }

  private buildContext(chunks: DocumentChunk[], maxTokens: number): string {
    let context = '';
    let tokenCount = 0;

    for (const chunk of chunks) {
      const chunkText = `[source: ${chunk.id}] ${chunk.content}\n\n`;
      const chunkTokens = Math.ceil(chunkText.length / 4); // Rough estimate
      
      if (tokenCount + chunkTokens > maxTokens) break;
      
      context += chunkText;
      tokenCount += chunkTokens;
    }

    return context;
  }

  // ==================== JOB MANAGEMENT ====================

  async getIndexingJob(jobId: string): Promise<IndexingJob | null> {
    return this.indexingJobs.get(jobId) || null;
  }

  async listIndexingJobs(organizationId: string, status?: IndexingJob['status']): Promise<IndexingJob[]> {
    const jobs = Array.from(this.indexingJobs.values())
      .filter((j) => j.organizationId === organizationId);
    
    if (status) {
      return jobs.filter((j) => j.status === status);
    }
    
    return jobs.sort((a, b) => (b.startedAt?.getTime() || 0) - (a.startedAt?.getTime() || 0));
  }

  async cancelIndexingJob(jobId: string): Promise<void> {
    const job = this.indexingJobs.get(jobId);
    if (job && (job.status === 'pending' || job.status === 'running')) {
      job.status = 'failed';
      job.errors.push('Cancelled by user');
      job.completedAt = new Date();
    }
  }

  // ==================== DOCUMENT MANAGEMENT ====================

  async deleteDocumentIndex(organizationId: string, documentId: string): Promise<void> {
    await this.vectorSearchService.deleteDocument(
      organizationId,
      documentId,
      'rag_documents',
      VectorContentType.KNOWLEDGE_BASE,
    );
  }

  async updateDocumentIndex(
    organizationId: string,
    userId: string,
    documentId: string,
    config?: Partial<RagConfig>,
  ): Promise<IndexingJob> {
    // Delete old index
    await this.deleteDocumentIndex(organizationId, documentId);
    
    // Re-index
    return this.indexDocuments(organizationId, userId, [documentId], config);
  }

  // ==================== UTILITIES ====================

  private async auditLog(
    organizationId: string,
    userId: string,
    action: string,
    metadata: Record<string, any>
  ): Promise<void> {
    // Would integrate with audit service
    this.logger.log(`AUDIT: ${action}`, { organizationId, userId, ...metadata });
  }
}

