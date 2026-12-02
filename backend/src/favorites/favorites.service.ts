import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { UserFavorite } from './entities/user-favorite.entity';

export interface FavoriteActor {
  id: string;
  organization_id: string;
}

export interface SyncFavoritesInput {
  product_ids?: unknown;
}

export interface SyncResult {
  product_ids: string[];
  added: number;
  removed: number;
  total: number;
}

const MAX_FAVORITES = 2000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Server-side favourite store backing `/private/favorites`.
 *
 * `sync` is a full replacement performed in one transaction: the client's
 * local list is merged with the server copy before it is sent, so removing a
 * favourite from one device must not resurrect it from another. Invalid IDs
 * are rejected instead of being silently stored as unresolvable links.
 */
@Injectable()
export class FavoritesService {
  constructor(
    @InjectRepository(UserFavorite)
    private readonly favorites: Repository<UserFavorite>,
    private readonly audit: AuditService,
  ) {}

  private normalizeIds(value: unknown): string[] {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) {
      throw new Error('product_ids must be an array');
    }
    if (value.length > MAX_FAVORITES) {
      throw new Error(`product_ids cannot exceed ${MAX_FAVORITES} entries`);
    }
    const ids = value.map((item) => String(item ?? '').trim());
    const invalid = ids.filter((id) => !UUID_RE.test(id));
    if (invalid.length) {
      throw new Error('product_ids must contain valid UUIDs');
    }
    return [...new Set(ids)];
  }

  async list(organizationId: string, user_id: string): Promise<{ product_ids: string[] }> {
    const rows = await this.favorites.find({
      where: { organization_id: organizationId, user_id: user_id },
      order: { created_at: 'ASC' },
      select: { product_id: true },
    });
    return { product_ids: rows.map((row) => row.product_id) };
  }

  async getIds(organizationId: string, user_id: string): Promise<string[]> {
    return (await this.list(organizationId, user_id)).product_ids;
  }

  async add(actor: FavoriteActor, product_id: string): Promise<{ product_ids: string[]; added: boolean }> {
    const id = String(product_id || '').trim();
    if (!UUID_RE.test(id)) throw new Error('product_id must be a valid UUID');
    const existing = await this.favorites.findOne({
      where: { organization_id: actor.organization_id, user_id: actor.id, product_id: id },
    });
    if (!existing) {
      await this.favorites.insert(
        this.favorites.create({
          organization_id: actor.organization_id,
          user_id: actor.id,
          product_id: id,
          target_type: 'product',
        }),
      );
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action: 'favorite.added',
        resource_type: 'product',
        resource_id: id,
      });
    }
    return { product_ids: await this.getIds(actor.organization_id, actor.id), added: !existing };
  }

  async remove(actor: FavoriteActor, product_id: string): Promise<{ product_ids: string[]; removed: boolean }> {
    const result = await this.favorites.delete({
      organization_id: actor.organization_id,
      user_id: actor.id,
      product_id: product_id,
    });
    const removed = Number(result.affected || 0) > 0;
    if (removed) {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action: 'favorite.removed',
        resource_type: 'product',
        resource_id: product_id,
      });
    }
    return { product_ids: await this.getIds(actor.organization_id, actor.id), removed };
  }

  async sync(actor: FavoriteActor, input: SyncFavoritesInput): Promise<SyncResult> {
    const desired = this.normalizeIds(input?.product_ids);
    return await this.favorites.manager.transaction(async (manager) => {
      const repo = manager.getRepository(UserFavorite);
      const current = await repo.find({
        where: { organization_id: actor.organization_id, user_id: actor.id },
      });
      const currentIds = current.map((row) => row.product_id);
      const desiredSet = new Set(desired);
      const toRemove = current.filter((row) => !desiredSet.has(row.product_id));
      const existingSet = new Set(currentIds);
      const toAdd = desired.filter((id) => !existingSet.has(id));

      if (toRemove.length) {
        await repo.remove(toRemove);
      }
      if (toAdd.length) {
        await repo.insert(
          toAdd.map((productId) =>
            repo.create({
              organization_id: actor.organization_id,
              user_id: actor.id,
              product_id: productId,
              target_type: 'product',
            }),
          ),
        );
      }
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action: 'favorite.synced',
        resource_type: 'favorite_set',
        resource_id: actor.id,
        metadata: { added: toAdd.length, removed: toRemove.length, total: desired.length },
      });
      return {
        product_ids: desired,
        added: toAdd.length,
        removed: toRemove.length,
        total: desired.length,
      };
    });
  }

  async summary(organizationId: string): Promise<{ total_favorites: number; active_users: number }> {
    const rows = await this.favorites
      .createQueryBuilder('favorite')
      .select('COUNT(*)', 'total_favorites')
      .addSelect('COUNT(DISTINCT favorite.user_id)', 'active_users')
      .where('favorite.organization_id = :organizationId', { organizationId })
      .getRawOne<{ total_favorites: string; active_users: string }>();
    return {
      total_favorites: Number(rows?.total_favorites || 0),
      active_users: Number(rows?.active_users || 0),
    };
  }
}
