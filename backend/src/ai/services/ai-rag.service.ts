import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiDocumentChunk } from '../entities/ai-document-chunk.entity';
import { AiEmbeddingService } from './ai-embedding.service';

export interface RagSource {
  document_id: string;
  title: string;
  score: number;
  excerpt: string;
}

@Injectable()
export class AiRagService {
  private readonly logger = new Logger(AiRagService.name);
  private readonly defaultTopK = 5;
  private readonly scoreThreshold = Number(process.env.AI_RAG_SCORE_THRESHOLD || 0.35);

  constructor(
    @InjectRepository(AiDocumentChunk)
    private readonly chunkRepo: Repository<AiDocumentChunk>,
    private readonly embeddingService: AiEmbeddingService,
  ) {}

  async retrieve(
    organizationId: string,
    query: string,
    topK: number = this.defaultTopK,
  ): Promise<RagSource[]> {
    let queryEmbedding: number[];
    try {
      queryEmbedding = await this.embeddingService.embed(query);
    } catch (error) {
      this.logger.warn(`RAG query embedding failed: ${error?.message || error}`);
      return [];
    }

    const chunks = await this.chunkRepo.find({
      where: { organization_id: organizationId },
      take: 200,
    });

    const scored = await Promise.all(chunks.map(async (chunk) => {
      const score = chunk.embedding
        ? await this.embeddingService.similarity(queryEmbedding, chunk.embedding as number[])
        : 0;
      return { chunk, score };
    }));

    scored.sort((a, b) => b.score - a.score);

    const results: RagSource[] = [];
    const seenDocs = new Set<string>();
    for (const { chunk, score } of scored) {
      if (score < this.scoreThreshold) continue;
      if (seenDocs.has(chunk.document_id)) continue;
      seenDocs.add(chunk.document_id);
      results.push({
        document_id: chunk.document_id,
        title: chunk.document?.title || 'Document',
        score,
        excerpt: chunk.content.slice(0, 400),
      });
      if (results.length >= topK) break;
    }
    return results;
  }
}
