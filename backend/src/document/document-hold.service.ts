import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { Document } from './entities';
import { DocumentHold } from './entities/document-hold.entity';
import { AuditService } from '../audit/audit.service';
import { requireString, requireUuid } from '../utils/validation.util';
import { isUniqueViolation } from '../utils/db-error.util';

@Injectable()
export class DocumentHoldService {
  constructor(private readonly db: DataSource, private readonly audit: AuditService) {}

  private async lockDocument(manager: EntityManager, org: string, id: string) {
    if (!org) throw new BadRequestException('Workspace required');
    const query = manager.getRepository(Document).createQueryBuilder('d')
      .where('d.id = :id AND d.organization_id = :org', { id, org });
    if (this.db.options.type === 'postgres') query.setLock('pessimistic_write');
    const doc = await query.getOne();
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  async history(org: string, documentId: string) {
    if (!org || !await this.db.getRepository(Document).findOneBy({ id: documentId, organization_id: org })) {
      throw new NotFoundException('Document not found');
    }
    return this.db.getRepository(DocumentHold).find({
      where: { organization_id: org, document_id: documentId }, order: { created_at: 'DESC', id: 'DESC' },
    });
  }

  async list(org: string, page: number) {
    if (!org) throw new BadRequestException('Workspace required');
    const safePage = Math.min(100000, Math.max(1, Math.trunc(page) || 1));
    const [items, total] = await this.db.getRepository(DocumentHold).findAndCount({
      where: { organization_id: org, released_at: IsNull() },
      order: { created_at: 'DESC', id: 'DESC' }, take: 25, skip: (safePage - 1) * 25,
    });
    const names = items.length ? await this.db.getRepository(Document).createQueryBuilder('d')
      .select(['d.id', 'd.name']).where('d.organization_id = :org AND d.id IN (:...ids)', {
        org, ids: items.map(h => h.document_id),
      }).getMany() : [];
    const byId = new Map(names.map(d => [d.id, d.name]));
    return { items: items.map(h => ({ ...h, document_name: byId.get(h.document_id) })), total, page: safePage };
  }

  async place(org: string, actor: string, documentId: string, requestId: string, reason: string) {
    requireUuid(requestId, 'client_request_id');
    const note = requireString(reason, 'reason', { required: true, min: 3, max: 2000 });
    if (!actor) throw new BadRequestException('Actor required');
    return this.db.transaction(async manager => {
      const doc = await this.lockDocument(manager, org, documentId);
      if (!doc.is_active || doc.status === 'deleted') throw new ConflictException('Deleted documents cannot be held');
      const repo = manager.getRepository(DocumentHold);
      const previous = await repo.findOneBy({ organization_id: org, client_request_id: requestId });
      if (previous) {
        if (previous.document_id !== documentId || previous.reason !== note || previous.placed_by !== actor) {
          throw new ConflictException('Request ID was used for a different hold');
        }
        return previous;
      }
      const hold = await repo.save(repo.create({
        organization_id: org, document_id: documentId, client_request_id: requestId, reason: note, placed_by: actor,
      }));
      await this.audit.log({ organization_id: org, actor_user_id: actor, action: 'document.hold.place',
        resource_type: 'document', resource_id: documentId, metadata: { hold_id: hold.id } }, manager);
      return hold;
    }).catch(async error => {
      // Requests for different documents or concurrent identical retries can race on the unique key.
      if (isUniqueViolation(error)) {
        const previous = await this.db.getRepository(DocumentHold).findOneBy({ organization_id: org, client_request_id: requestId });
        if (previous && previous.document_id === documentId && previous.reason === note && previous.placed_by === actor) {
          return previous;
        }
        throw new ConflictException('Request ID was used for a different hold');
      }
      throw error;
    });
  }

  async release(org: string, actor: string, id: string, reason: string) {
    const note = requireString(reason, 'reason', { required: true, min: 3, max: 2000 });
    if (!org || !actor) throw new BadRequestException('Workspace and actor required');
    return this.db.transaction(async manager => {
      const repo = manager.getRepository(DocumentHold);
      const hold = await repo.findOneBy({ id, organization_id: org });
      if (!hold) throw new NotFoundException('Hold not found');
      await this.lockDocument(manager, org, hold.document_id);
      const current = await repo.findOneBy({ id, organization_id: org });
      if (current.released_at) return current;
      current.released_at = new Date(); current.released_by = actor; current.release_reason = note;
      const saved = await repo.save(current);
      await this.audit.log({ organization_id: org, actor_user_id: actor, action: 'document.hold.release',
        resource_type: 'document', resource_id: current.document_id, metadata: { hold_id: id } }, manager);
      return saved;
    });
  }
}
