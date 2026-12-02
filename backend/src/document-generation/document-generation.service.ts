import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { DocumentTemplate, GeneratedDocument } from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  documentNumber,
  escapeHtml,
  extractPlaceholders,
  mergeContent,
  slugify,
  templateStats,
  validatePlaceholders,
} from './document-generation-math.util';

export interface DocumentActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/**
 * Template-driven document generation engine. Templates own {{placeholder}}
 * merge fields; generation validates the payload, snapshots the template
 * version, renders the merged content, and stores an immutable document number.
 */
@Injectable()
export class DocumentGenerationService {
  private readonly logger = new Logger(DocumentGenerationService.name);

  constructor(
    @InjectRepository(DocumentTemplate)
    private readonly templates: Repository<DocumentTemplate>,
    @InjectRepository(GeneratedDocument)
    private readonly documents: Repository<GeneratedDocument>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): DocumentActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: DocumentActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Document audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`Document event ${topic} failed: ${String(error)}`);
    }
  }

  private templateOrThrow(organizationId: string, id: string) {
    return this.templates.findOne({ where: { id, organizationId } }).then((t) => {
      if (!t) throw new NotFoundException('Document template not found');
      return t;
    });
  }

  // ---------------------------------------------------------------- Templates

  async createTemplate(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    const name = String(input.name || '').trim();
    const content = String(input.content || '');
    if (!code) throw new BadRequestException('code is required');
    if (!name) throw new BadRequestException('name is required');
    if (!content.trim()) throw new BadRequestException('content is required');
    const duplicate = await this.templates.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Template code ${code} already exists`);
    const template = this.templates.create({
      organizationId,
      code,
      name,
      type: input.type || 'custom',
      content,
      status: 'draft',
      version: 1,
      description: input.description || null,
    });
    const saved = await this.templates.save(template);
    await this.log(actor, 'document.template.created', 'document_template', saved.id, { code });
    return { ...saved, placeholders: extractPlaceholders(saved.content) };
  }

  async listTemplates(
    organizationId: string,
    filters: { status?: string; type?: string } = {},
  ) {
    const qb = this.templates
      .createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('t.status = :status', { status: filters.status });
    }
    if (filters.type) qb.andWhere('t.type = :type', { type: filters.type });
    const rows = await qb.orderBy('t.created_at', 'DESC').getMany();
    return rows.map((row) => ({
      ...row,
      placeholders: extractPlaceholders(row.content),
    }));
  }

  async getTemplate(organizationId: string, id: string) {
    const template = await this.templateOrThrow(organizationId, id);
    return { ...template, placeholders: extractPlaceholders(template.content) };
  }

  async updateTemplate(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const template = await this.templateOrThrow(organizationId, id);
    if (template.status === 'archived') {
      throw new BadRequestException('An archived template is read-only');
    }
    const whitelist: string[] = ['name', 'type', 'content', 'description'];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (template as any)[key] = input[key];
        changed.push(key);
      }
    }
    if (input.content !== undefined) template.version += 1;
    const saved = await this.templates.save(template);
    await this.log(actor, 'document.template.updated', 'document_template', id, { changed });
    return { ...saved, placeholders: extractPlaceholders(saved.content) };
  }

  async setTemplateStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const template = await this.templateOrThrow(organizationId, id);
    if (!['draft', 'active', 'archived'].includes(status)) {
      throw new BadRequestException('Invalid template status');
    }
    if (template.status === status) return template;
    template.status = status as any;
    const saved = await this.templates.save(template);
    await this.log(actor, 'document.template.status_changed', 'document_template', id, { status });
    await this.emit(organizationId, 'document.template.status_changed', {
      template_id: id,
      status,
    });
    return saved;
  }

  // ---------------------------------------------------------------- Documents

  async generate(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const template = await this.templateOrThrow(organizationId, input.template_id);
    if (template.status !== 'active') {
      throw new BadRequestException('Documents can only be generated from an active template');
    }
    const title = String(input.title || '').trim();
    if (!title) throw new BadRequestException('title is required');
    const payload = input.payload && typeof input.payload === 'object' ? input.payload : {};
    const validation = validatePlaceholders(template.content, payload);
    if (!validation.complete) {
      throw new BadRequestException(
        `Missing merge fields: ${validation.missing.join(', ')}`,
      );
    }
    const rendered = mergeContent(template.content, payload);
    return this.dataSource.transaction(async (manager) => {
      const count = await manager.count(GeneratedDocument, { where: { organizationId } });
      const sequence = Number.isFinite(Number(input.sequence))
        ? Math.max(0, Math.trunc(Number(input.sequence)))
        : count + 1;
      const doc = manager.create(GeneratedDocument, {
        organizationId,
        templateId: template.id,
        templateVersion: template.version,
        number: documentNumber('DOC', sequence, new Date()),
        title,
        status: 'draft',
        payload,
        renderedContent: rendered,
        createdBy: actor.id,
      });
      const saved = await manager.save(GeneratedDocument, doc);
      await this.log(actor, 'document.generated', 'generated_document', saved.id, {
        template_id: template.id,
        number: saved.number,
      });
      await this.emit(organizationId, 'document.generated', {
        document_id: saved.id,
        template_id: template.id,
        number: saved.number,
      });
      return saved;
    });
  }

  async listDocuments(
    organizationId: string,
    filters: { status?: string; templateId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.documents
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('d.status = :status', { status: filters.status });
    }
    if (filters.templateId) {
      qb.andWhere('d.template_id = :templateId', { templateId: filters.templateId });
    }
    const [items, total] = await qb
      .orderBy('d.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getDocument(organizationId: string, id: string) {
    const doc = await this.documents.findOne({ where: { id, organizationId } });
    if (!doc) throw new NotFoundException('Document not found');
    const template = await this.templates.findOne({
      where: { id: doc.templateId, organizationId },
    });
    return { ...doc, template: template || null };
  }

  async finalize(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const doc = await this.documents.findOne({ where: { id, organizationId } });
    if (!doc) throw new NotFoundException('Document not found');
    if (doc.status !== 'draft') {
      throw new BadRequestException('Only a draft document can be finalized');
    }
    doc.status = 'final';
    const saved = await this.documents.save(doc);
    await this.log(actor, 'document.finalized', 'generated_document', id, { number: doc.number });
    await this.emit(organizationId, 'document.finalized', {
      document_id: id,
      number: doc.number,
    });
    return saved;
  }

  async voidDocument(userId: string, organizationId: string, id: string, reason: string) {
    const actor = this.actor(userId, organizationId);
    const doc = await this.documents.findOne({ where: { id, organizationId } });
    if (!doc) throw new NotFoundException('Document not found');
    if (doc.status === 'void') {
      throw new BadRequestException('Document is already void');
    }
    if (!String(reason || '').trim()) {
      throw new BadRequestException('A void reason is required');
    }
    doc.status = 'void';
    doc.voidedAt = new Date();
    doc.voidReason = String(reason).trim();
    const saved = await this.documents.save(doc);
    await this.log(actor, 'document.voided', 'generated_document', id, { reason });
    return saved;
  }

  // ----------------------------------------------------------- Derived & utils

  preview(input: { content: string; payload: Record<string, unknown> }) {
    const content = String(input.content || '');
    const payload = input.payload || {};
    return {
      validation: validatePlaceholders(content, payload),
      rendered: mergeContent(content, payload, { missing_marker: '{{key}}' }),
      rendered_html: `<pre>${escapeHtml(
        mergeContent(content, payload, { missing_marker: '{{key}}' }),
      )}</pre>`,
      placeholders: extractPlaceholders(content),
    };
  }

  async dashboard(organizationId: string) {
    const [templates, documents] = await Promise.all([
      this.templates.find({ where: { organizationId } }),
      this.documents.find({ where: { organizationId } }),
    ]);
    return {
      templates: templateStats(
        templates.map((template) => ({
          status: template.status,
          version: template.version,
        })),
      ),
      documents: {
        total: documents.length,
        draft: documents.filter((doc) => doc.status === 'draft').length,
        final: documents.filter((doc) => doc.status === 'final').length,
        void: documents.filter((doc) => doc.status === 'void').length,
      },
    };
  }

  async exportDocument(organizationId: string, id: string) {
    const doc = await this.getDocument(organizationId, id);
    const filename = `${slugify(doc.title) || 'document'}-${doc.number}.txt`;
    return {
      filename,
      mime_type: 'text/plain',
      content: doc.renderedContent,
    };
  }
}