import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { Repository } from 'typeorm';
import { WorkspaceSavedSearch } from './entities/saved-search.entity';
import { requireString } from '../utils/validation.util';

export type DiscoveryType = 'product' | 'supplier';

@Injectable()
export class SavedSearchService {
  constructor(@InjectRepository(WorkspaceSavedSearch) private readonly repo: Repository<WorkspaceSavedSearch>) {}

  private owner(orgId: string, userId: string) {
    if (!orgId || !userId) throw new BadRequestException('Workspace and user are required');
    return { organization_id: orgId, user_id: userId };
  }

  async list(orgId: string, userId: string) {
    const rows = await this.repo.find({ where: this.owner(orgId, userId),
      order: { created_at: 'DESC', id: 'DESC' }, take: 100 });
    return rows.map(({ id, name, query, types, created_at, alert_enabled }) => ({ id, name, query, types, created_at, alert_enabled }));
  }

  async get(orgId: string, userId: string, id: string) {
    const row = await this.repo.findOneBy({ ...this.owner(orgId, userId), id });
    if (!row) throw new NotFoundException('Saved search not found');
    const { name, query, types, created_at, alert_enabled } = row;
    return { id, name, query, types, created_at, alert_enabled };
  }

  async setAlert(orgId: string, userId: string, id: string, enabled: boolean) {
    const owner = this.owner(orgId, userId);
    if (typeof enabled !== 'boolean') throw new BadRequestException('alert_enabled must be boolean');
    return this.repo.manager.transaction(async manager => {
      const repo = manager.getRepository(WorkspaceSavedSearch);
      const row = await repo.findOne({ where: { ...owner, id },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
      if (!row) throw new NotFoundException('Saved search not found');
      if (row.alert_enabled !== enabled) {
        row.alert_enabled = enabled; row.last_checked_at = null; row.last_result_keys = null;
        await repo.save(row);
      }
      return { id, alert_enabled: row.alert_enabled };
    });
  }

  async save(orgId: string, userId: string, body: { name: string; query: string; types?: DiscoveryType[] }) {
    const owner = this.owner(orgId, userId);
    const name = requireString(body?.name, 'name', { required: true, min: 1, max: 100 });
    const query = requireString(body?.query, 'query', { required: true, min: 1, max: 500 });
    const requested = body?.types ?? ['product', 'supplier'];
    if (!Array.isArray(requested) || !requested.length || requested.some(t => !['product', 'supplier'].includes(t))) {
      throw new BadRequestException('Select product or supplier search types');
    }
    const types = [...new Set(requested)].sort() as DiscoveryType[];
    const fingerprint = createHash('sha256').update(JSON.stringify([query.toLowerCase(), types])).digest('hex');
    // The unique index makes retries and concurrent saves idempotent.
    await this.repo.createQueryBuilder().insert().values({ ...owner, name, query, types, fingerprint }).orIgnore().execute();
    const row = await this.repo.findOneBy({ ...owner, fingerprint });
    if (!row) throw new NotFoundException('Saved search not found');
    const { id, created_at } = row;
    return { id, name: row.name, query: row.query, types: row.types, created_at, alert_enabled: row.alert_enabled };
  }

  async remove(orgId: string, userId: string, id: string) {
    const result = await this.repo.delete({ ...this.owner(orgId, userId), id });
    if (!result.affected) throw new NotFoundException('Saved search not found');
    return { deleted: true };
  }
}
