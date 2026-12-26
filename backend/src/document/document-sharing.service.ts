import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { User } from '../iam/entities/user.entity';
import { requireUuid } from '../utils/validation.util';
import { Document, DocumentAccess } from './entities';

@Injectable()
export class DocumentSharingService {
  constructor(@InjectDataSource() private readonly db: DataSource, private readonly audit: AuditService) {}

  private async document(org: string, id: string) {
    if (!org) throw new BadRequestException('Workspace required');
    const doc = await this.db.getRepository(Document).findOneBy({ id, organization_id: org, is_active: true });
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  async grant(org: string, actor: string, id: string, recipients: unknown, permission: unknown) {
    if (!org || !actor) throw new BadRequestException('Workspace and actor required');
    if (!Array.isArray(recipients) || !recipients.length || recipients.length > 100)
      throw new BadRequestException('Select between 1 and 100 recipients');
    const ids = [...new Set(recipients.map(value => { requireUuid(value, 'recipient id'); return value; }))];
    const level = permission ?? 'view';
    if (!['view', 'download', 'edit'].includes(String(level))) throw new BadRequestException('Invalid permission');
    return this.db.transaction(async manager => {
      const query = manager.getRepository(Document).createQueryBuilder('d')
        .where('d.id = :id AND d.organization_id = :org AND d.is_active = :active', { id, org, active: true });
      if (this.db.options.type === 'postgres') query.setLock('pessimistic_write');
      const doc = await query.getOne();
      if (!doc || doc.status === 'quarantined') throw new NotFoundException('Document not found');
      const users = await manager.getRepository(User).findBy({ id: In(ids), organization_id: org, status: 'active' });
      if (users.length !== ids.length) throw new BadRequestException('Recipients must be active workspace members');
      const repo = manager.getRepository(DocumentAccess);
      const result = [];
      for (const userId of ids) {
        const existing = await repo.findBy({ document_id: id, user_id: userId });
        const rows = existing.length ? existing : [repo.create({ document_id: id, user_id: userId })];
        for (const row of rows) { row.permission = String(level); row.is_active = true; }
        await repo.save(rows);
        result.push(rows[0]);
      }
      await this.audit.log({ organization_id: org, actor_user_id: actor, action: 'document.share',
        resource_type: 'document', resource_id: id, metadata: { user_ids: ids, permission: level } }, manager);
      return result;
    });
  }

  async accessList(org: string, id: string) {
    await this.document(org, id);
    const rows = await this.db.getRepository(DocumentAccess).findBy({ document_id: id, is_active: true });
    const users = rows.length ? await this.db.getRepository(User).find({
      where: { id: In(rows.map(r => r.user_id)), organization_id: org },
      select: ['id', 'first_name', 'last_name', 'email', 'status'],
    }) : [];
    const byId = new Map(users.map(user => [user.id, user]));
    return rows.filter(row => byId.has(row.user_id)).map(row => ({ ...row, user: byId.get(row.user_id) }));
  }

  async revoke(org: string, actor: string, id: string, userId: string) {
    if (!org || !actor) throw new BadRequestException('Workspace and actor required');
    return this.db.transaction(async manager => {
      const query = manager.getRepository(Document).createQueryBuilder('d')
        .where('d.id = :id AND d.organization_id = :org', { id, org });
      if (this.db.options.type === 'postgres') query.setLock('pessimistic_write');
      if (!await query.getOne()) throw new NotFoundException('Document not found');
      const result = await manager.getRepository(DocumentAccess).update({ document_id: id, user_id: userId, is_active: true }, { is_active: false });
      if (result.affected) await this.audit.log({ organization_id: org, actor_user_id: actor,
        action: 'document.share_revoke', resource_type: 'document', resource_id: id, metadata: { user_id: userId } }, manager);
      return { revoked: !!result.affected };
    });
  }

  async members(org: string, search = '') {
    if (!org) throw new BadRequestException('Workspace required');
    if (typeof search !== 'string' || search.length > 100) throw new BadRequestException('Invalid search');
    const query = this.db.getRepository(User).createQueryBuilder('u')
      .select(['u.id', 'u.first_name', 'u.last_name', 'u.email'])
      .where('u.organization_id = :org AND u.status = :status', { org, status: 'active' })
      .orderBy('u.last_name', 'ASC').addOrderBy('u.first_name', 'ASC').addOrderBy('u.id', 'ASC').take(100);
    if (search.trim()) query.andWhere('(LOWER(u.email) LIKE :q OR LOWER(u.first_name) LIKE :q OR LOWER(u.last_name) LIKE :q)',
      { q: '%' + search.trim().toLowerCase().replace(/[%_]/g, '') + '%' });
    return query.getMany();
  }

  async shared(org: string, user: string, page = 1) {
    if (!org || !user) throw new BadRequestException('Workspace and user required');
    if (!await this.db.getRepository(User).findOneBy({ id: user, organization_id: org, status: 'active' }))
      throw new NotFoundException('Workspace member not found');
    if (!Number.isInteger(page) || page < 1 || page > 100000) throw new BadRequestException('Invalid page');
    const query = this.db.getRepository(Document).createQueryBuilder('d')
      .innerJoin(DocumentAccess, 'a', 'a.document_id = CAST(d.id AS TEXT) AND a.user_id = :user AND a.is_active = :active', { user, active: true })
      .where('d.organization_id = :org AND d.is_active = :active AND d.status <> :quarantined', { org, active: true, quarantined: 'quarantined' })
      .select(['d.id', 'd.name', 'd.type', 'd.version', 'd.created_at'])
      .orderBy('d.created_at', 'DESC').addOrderBy('d.id', 'DESC').skip((page - 1) * 50).take(50);
    const [documents, total] = await query.getManyAndCount();
    const access = documents.length ? await this.db.getRepository(DocumentAccess).findBy({
      document_id: In(documents.map(doc => doc.id)), user_id: user, is_active: true,
    }) : [];
    const items = documents.map(doc => {
      const levels = access.filter(row => row.document_id === doc.id).map(row => row.permission);
      const permission = levels.includes('edit') ? 'edit' : levels.includes('download') ? 'download' : 'view';
      return { id: doc.id, name: doc.name, type: doc.type, version: doc.version, created_at: doc.created_at, permission };
    });
    return { items, total, page };
  }

  async permission(org: string, user: string, id: string) {
    const doc = await this.document(org, id);
    if (doc.status === 'quarantined' || !await this.db.getRepository(User).findOneBy({ id: user, organization_id: org, status: 'active' }))
      throw new NotFoundException('Shared document not found');
    const rows = await this.db.getRepository(DocumentAccess).findBy({ document_id: id, user_id: user, is_active: true });
    const levels = rows.map(row => row.permission);
    if (levels.includes('edit')) return 'edit';
    if (levels.includes('download')) return 'download';
    if (levels.includes('view')) return 'view';
    throw new NotFoundException('Shared document not found');
  }
}
