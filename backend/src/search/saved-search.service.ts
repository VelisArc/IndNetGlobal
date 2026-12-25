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
    return rows.map(({ id, name, query, types, created_at }) => ({ id, name, query, types, created_at }));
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
    return { id, name: row.name, query: row.query, types: row.types, created_at };
  }

  async remove(orgId: string, userId: string, id: string) {
    const result = await this.repo.delete({ ...this.owner(orgId, userId), id });
    if (!result.affected) throw new NotFoundException('Saved search not found');
    return { deleted: true };
  }
}
