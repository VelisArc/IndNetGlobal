import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { WorkspaceSavedSearch } from './entities/saved-search.entity';
import { GlobalSearchService } from './global-search.service';
import { Notification } from '../notifications/entities/notification.entity';
import { User } from '../iam/entities/user.entity';
import { JobHealthService } from '../observability/job-health.service';

@Injectable()
export class SavedSearchAlertsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SavedSearchAlertsService.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly db: DataSource, private readonly search: GlobalSearchService,
    private readonly health: JobHealthService) {}

  onModuleInit() {
    if (process.env.SAVED_SEARCH_ALERTS_ENABLED === 'false') return;
    this.timer = setInterval(() => void this.run(), 300_000);
    this.timer.unref?.();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async run() {
    if (this.running) return { notified: 0, failures: 0 };
    this.running = true;
    const finish = this.health.begin('saved_search_alerts');
    let notified = 0, failures = 0;
    try {
      const candidates = await this.db.getRepository(WorkspaceSavedSearch).createQueryBuilder('s')
        .where('s.alert_enabled = :enabled', { enabled: true })
        .orderBy('s.last_checked_at', 'ASC', 'NULLS FIRST').addOrderBy('s.id', 'ASC').take(50).getMany();
      for (const candidate of candidates) {
        let keys: string[] | undefined;
        try {
          const results = await this.search.globalSearch(candidate.organization_id, candidate.query, candidate.types, 100,
            undefined, { recordHistory: false, strict: true });
          keys = results.map(result => `${result.type}:${result.id}`);
        } catch (error) {
          failures++;
          this.logger.warn(`Saved search ${candidate.id} failed: ${error instanceof Error ? error.message : 'unknown error'}`);
        }
        try {
          const sent = await this.db.transaction(async manager => {
            const repo = manager.getRepository(WorkspaceSavedSearch);
            const row = await repo.findOne({ where: { id: candidate.id, alert_enabled: true },
              ...(this.db.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const }, onLocked: 'skip_locked' as const } : {}) });
            if (!row || (row.last_checked_at?.getTime() ?? null) !== (candidate.last_checked_at?.getTime() ?? null)) return false;
            const member = await manager.getRepository(User).findOne({ where: { id: row.user_id,
              organization_id: row.organization_id, status: 'active' },
              ...(this.db.options.type === 'postgres' ? { lock: { mode: 'pessimistic_read' as const } } : {}) });
            if (!member) { row.alert_enabled = false; row.last_result_keys = null; await repo.save(row); return false; }
            const previous = row.last_result_keys && new Set(row.last_result_keys);
            const added = keys && previous ? keys.filter(key => !previous.has(key)).length : 0;
            if (keys) row.last_result_keys = keys;
            // Rotate failed attempts too, while preserving the last successful baseline.
            row.last_checked_at = new Date();
            await repo.save(row);
            if (!added) return false;
            await manager.getRepository(Notification).save({ user_id: row.user_id, type: 'saved_search_alert', priority: 'normal',
              title: ('Discovery search: ' + row.name).slice(0, 300),
              body: `${added} new result(s) appeared in the top 100 matches. Open your saved search to review.`,
              action_data: { action: `/workspace/discovery?search=${row.id}`, saved_search_id: row.id } });
            return true;
          });
          if (sent) notified++;
        } catch (error) {
          failures++;
          this.logger.warn(`Could not update saved search ${candidate.id}: ${error instanceof Error ? error.message : 'unknown error'}`);
        }
      }
    } catch (error) {
      failures++;
      this.logger.warn('Saved search alerts failed: ' + (error instanceof Error ? error.message : 'unknown error'));
    } finally { this.running = false; await finish(failures > 0); }
    return { notified, failures };
  }
}
