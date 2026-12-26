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
    let notified = 0, failures = 0;
    try {
      const candidates = await this.db.getRepository(GeoSavedSearch).createQueryBuilder('s')
        .where('s.alert_enabled = :enabled', { enabled: true })
        .orderBy('COALESCE(s.last_attempt_at, s.last_checked_at)', 'ASC', 'NULLS FIRST')
        .addOrderBy('s.id', 'ASC').take(50).getMany();
      const timestamp = (date: Date | null) => date ? new Date(date).getTime() : null;
      const unchanged = (row: GeoSavedSearch, candidate: GeoSavedSearch) =>
        timestamp(row.last_checked_at) === timestamp(candidate.last_checked_at) &&
        timestamp(row.last_attempt_at) === timestamp(candidate.last_attempt_at);
      for (const candidate of candidates) {
        try {
          const sent = await this.db.transaction(async manager => {
            const repo = manager.getRepository(GeoSavedSearch);
            const row = await repo.findOne({ where: { id: candidate.id, alert_enabled: true },
              ...(this.db.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const }, onLocked: 'skip_locked' as const } : {}) });
            if (!row || !unchanged(row, candidate)) return false;
            const cutoff = new Date();
            const member = await manager.getRepository(User).findOne({ where: { id: row.user_id, status: 'active' },
              ...(this.db.options.type === 'postgres' ? { lock: { mode: 'pessimistic_read' as const } } : {}) });
            if (!member) { row.alert_enabled = false; await repo.save(row); return false; }
            let filters;
            try { filters = normalizeGeoFilters(row.filters); }
            catch (error) {
              if (!(error instanceof BadRequestException)) throw error;
              row.alert_enabled = false; await repo.save(row);
              this.logger.warn('Disabled invalid saved geo search ' + row.id);
              return false;
            }
            let sent = false;
            if (row.last_checked_at) {
              const result = await this.geo.searchListings({ ...filters, page: 1, limit: 5 }, manager,
                { since: row.last_checked_at, until: cutoff });
              if (result.total) {
                await manager.getRepository(Notification).save({
                  user_id: row.user_id, type: 'geo_search_alert', priority: 'normal',
                  title: ('Geo search: ' + row.name).slice(0, 300),
                  body: result.total + ' matching listing(s) were added or updated. ' +
                    result.listings.map(l => l.title).join(', '),
                  action_data: { action: '/geo-commerce?search=' + row.id, saved_search_id: row.id },
                });
                sent = true;
              }
            }
            row.last_checked_at = cutoff;
            row.last_attempt_at = cutoff;
            row.consecutive_failures = 0;
            await repo.save(row);
            return sent;
          });
          if (sent) notified++;
        } catch (error) {
          failures++;
          this.logger.warn('Geo alert failed for ' + candidate.id + ': ' + (error instanceof Error ? error.message : 'unknown error'));
          try {
            await this.db.transaction(async manager => {
              const repo = manager.getRepository(GeoSavedSearch);
              const row = await repo.findOne({ where: { id: candidate.id, alert_enabled: true },
                ...(this.db.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const }, onLocked: 'skip_locked' as const } : {}) });
              if (!row || !unchanged(row, candidate)) return;
              row.last_attempt_at = new Date();
              row.consecutive_failures = Math.min(row.consecutive_failures + 1, 1000000);
              // Keep last_checked_at unchanged so the next success covers the missed window.
              await repo.save(row);
            });
          } catch (markError) {
            this.logger.warn('Could not record geo alert failure for ' + candidate.id);
          }
        }
      }
      await finish(failures > 0); return { notified };
    } catch (error) {
      await finish(true);
      this.logger.warn('Geo search alerts failed: ' + (error instanceof Error ? error.message : 'unknown error'));
      return { notified: 0 };
    } finally { this.running = false; }
  }
}
