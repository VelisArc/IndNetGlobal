import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { GeoSavedSearch } from './entities';
import { GeoService } from './geo.service';
import { normalizeGeoFilters } from './geo-search-filters';
import { Notification } from '../notifications/entities/notification.entity';
import { User } from '../iam/entities/user.entity';
import { JobHealthService } from '../observability/job-health.service';

// Store the notification and cursor together so a restarted worker cannot send duplicates.
@Injectable()
export class GeoSearchAlertsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GeoSearchAlertsService.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly db: DataSource, private readonly geo: GeoService,
    private readonly health: JobHealthService) {}

  onModuleInit() {
    if (process.env.GEO_SEARCH_ALERTS_ENABLED === 'false') return;
    this.timer = setInterval(() => void this.run(), 300_000);
    this.timer.unref?.();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async run(): Promise<{ notified: number }> {
    if (this.running) return { notified: 0 };
    this.running = true;
    const finish = this.health.begin('geo_search_alerts');
    try {
      const notified = await this.db.transaction(async manager => {
        const repo = manager.getRepository(GeoSavedSearch);
        const qb = repo.createQueryBuilder('s').where('s.alert_enabled = :enabled', { enabled: true })
          .orderBy('s.last_checked_at', 'ASC', 'NULLS FIRST').addOrderBy('s.id', 'ASC').take(50);
        if (this.db.options.type === 'postgres') qb.setLock('pessimistic_write').setOnLocked('skip_locked');
        const searches = await qb.getMany();
        const cutoff = new Date();
        let count = 0;
        for (const search of searches) {
          const member = await manager.getRepository(User).findOne({ where: { id: search.user_id, status: 'active' } });
          if (!member) { search.alert_enabled = false; await repo.save(search); continue; }
          let filters;
          try { filters = normalizeGeoFilters(search.filters); }
          catch (error) {
            if (!(error instanceof BadRequestException)) throw error;
            search.alert_enabled = false; await repo.save(search);
            this.logger.warn('Disabled invalid saved geo search ' + search.id);
            continue;
          }
          if (search.last_checked_at) {
            const result = await this.geo.searchListings({ ...filters, page: 1, limit: 5 }, manager,
              { since: search.last_checked_at, until: cutoff });
            if (result.total) {
              const notifications = manager.getRepository(Notification);
              await notifications.save(notifications.create({
                user_id: search.user_id, type: 'geo_search_alert', priority: 'normal',
                title: ('Geo search: ' + search.name).slice(0, 300),
                body: result.total + ' matching listing(s) were added or updated. ' +
                  result.listings.map(l => l.title).join(', '),
                action_data: { action: '/geo-commerce?search=' + search.id, saved_search_id: search.id },
              }));
              count++;
            }
          }
          search.last_checked_at = cutoff;
          await repo.save(search);
        }
        return count;
      });
      finish(); return { notified };
    } catch (error) {
      finish(true);
      this.logger.warn('Geo search alerts failed: ' + (error instanceof Error ? error.message : 'unknown error'));
      return { notified: 0 };
    } finally { this.running = false; }
  }
}
