import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AiDocument } from '../entities/ai-document.entity';
import { AiDocumentChunk } from '../entities/ai-document-chunk.entity';
import { AiEmbeddingService } from './ai-embedding.service';

export type AiDocumentStatus = 'uploading' | 'indexed' | 'indexing' | 'failed' | 'deleted';

interface CreateDocumentInput {
  title: string;
  kind?: string;
  description?: string;
  content: string;
  is_public?: boolean;
}

@Injectable()
export class AiDocumentService {
  private readonly logger = new Logger(AiDocumentService.name);

  constructor(
    @InjectRepository(AiDocument)
    private readonly documentRepo: Repository<AiDocument>,
    @InjectRepository(AiDocumentChunk)
    private readonly chunkRepo: Repository<AiDocumentChunk>,
    private readonly dataSource: DataSource,
    private readonly embeddingService: AiEmbeddingService,
  ) {}

  async listDocuments(organizationId: string, page: number, limit: number) {
    const [items, total] = await this.documentRepo.findAndCount({
      where: { organization_id: organizationId, status: 'indexed' },
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: Math.min(limit, 100),
    });
    return {
      items: items.map(({ chunks, ...d }) => d),
      total,
      page,
      limit,
      total_pages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async createDocument(actor: { id: string; organization_id: string }, input: CreateDocumentInput) {
    const orgId = actor.organization_id;
    requireFields(input, ['title', 'content']);

    const document = await this.dataSource.transaction(async (manager) => {
      const docRepo = manager.getRepository(AiDocument);
      const chunkRepo = manager.getRepository(AiDocumentChunk);
      const doc = await docRepo.save(
        docRepo.create({
          organization_id: orgId,
          uploaded_by: actor.id,
          title: input.title.trim().slice(0, 500),
          kind: (input.kind || 'knowledge_base') as any,
          description: input.description || null,
          file_path: `ai-documents/${orgId}/${Date.now()}.txt`,
          file_name: `${input.title.trim().slice(0, 120)}.txt`,
          mime_type: 'text/plain',
          file_size_bytes: Buffer.byteLength(input.content, 'utf8'),
          status: 'indexing',
          chunk_count: 0,
          is_public: Boolean(input.is_public),
          metadata: { created_by: actor.id },
        }),
      );

      const chunks = await this.chunkAndIndex(chunkRepo, doc, input.content);
      doc.chunk_count = chunks.length;
      doc.status = 'indexed';
      await docRepo.save(doc);
      return doc;
    });

    return { document: { id: document.id, title: document.title, status: document.status, chunk_count: document.chunk_count } };
  }

  async getDocument(organizationId: string, documentId: string) {
    const document = await this.documentRepo.findOne({
      where: { id: documentId, organization_id: organizationId },
    });
    if (!document) throw new NotFoundException('Document not found');
    const chunks = await this.chunkRepo.find({
      where: { document_id: documentId },
      order: { chunk_index: 'ASC' },
    });
    return { document, chunks };
  }

  async deleteDocument(organizationId: string, documentId: string) {
    const document = await this.documentRepo.findOne({
      where: { id: documentId, organization_id: organizationId },
    });
    if (!document) throw new NotFoundException('Document not found');
    await this.chunkRepo.delete({ document_id: documentId });
    await this.documentRepo.remove(document);
    return { deleted: true };
  }

  private async chunkAndIndex(chunkRepo: Repository<AiDocumentChunk>, document: AiDocument, content: string) {
    const chunks = this.splitIntoChunks(content, 1000, 200);
    const entities: AiDocumentChunk[] = [];
    for (let i = 0; i < chunks.length; i += 1) {
      const text = chunks[i];
      let embedding: number[] | undefined;
      try {
        embedding = await this.embeddingService.embed(text);
      } catch (error) {
        this.logger.warn(`Embedding failed for chunk ${i}: ${error?.message || error}`);
      }
      entities.push(
        chunkRepo.create({
          organization_id: document.organization_id,
          document_id: document.id,
          chunk_index: i,
          content: text,
          embedding,
          source: 'text',
          metadata: { char_count: text.length },
          token_count: Math.ceil(text.length / 4),
        }),
      );
    }
    await chunkRepo.save(entities);
    return entities;
  }

  private splitIntoChunks(text: string, maxChars: number, overlap: number): string[] {
    const chunks: string[] = [];
    let start = 0;
    while (start < text.length) {
      let end = Math.min(start + maxChars, text.length);
      if (end < text.length) {
        const lastNewline = text.lastIndexOf('\n', end);
        if (lastNewline > start && lastNewline >= start + maxChars / 2) {
          end = lastNewline + 1;
        }
      }
      chunks.push(text.slice(start, end).trim());
      if (end >= text.length) break;
      start = end - overlap;
      if (start < 0) start = 0;
    }
    return chunks.filter((c) => c.length > 0);
  }
}

function requireFields(body: any, fields: string[]) {
  for (const f of fields) {
    if (body[f] === undefined || body[f] === null || body[f] === '') {
      throw new BadRequestException(`${f} is required`);
    }
  }
}
