import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { WorkspaceSavedSearch } from './entities/saved-search.entity';
import { GlobalSearchService } from './global-search.service';
import { User } from '../iam/entities/user.entity';
import { JobHealthService } from '../observability/job-health.service';
import { NotificationService, StagedNotifications } from '../notifications/services/notification.service';

@Injectable()
export class SavedSearchAlertsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SavedSearchAlertsService.name);
  private timer?: NodeJS.Timeout;
  private inFlight?: Promise<{ notified: number; failures: number }>;
  private stopping = false;
  constructor(private readonly db: DataSource, private readonly search: GlobalSearchService,
    private readonly health: JobHealthService, private readonly notifications: NotificationService) {}

  onModuleInit() {
    if (process.env.SAVED_SEARCH_ALERTS_ENABLED === 'false') return;
    this.timer = setInterval(() => {
      void this.run().catch(() => this.logger.warn('Saved search alert sweep failed'));
    }, 300_000);
    this.timer.unref?.();
  }
  async onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    await this.inFlight?.catch(() => undefined);
  }

  private current(row: WorkspaceSavedSearch, candidate: WorkspaceSavedSearch) {
    return row.alert_generation === candidate.alert_generation &&
      (row.last_attempt_at?.getTime() ?? null) === (candidate.last_attempt_at?.getTime() ?? null) &&
      (row.last_checked_at?.getTime() ?? null) === (candidate.last_checked_at?.getTime() ?? null);
  }

  private async recordFailure(candidate: WorkspaceSavedSearch) {
    try {
      await this.db.transaction(async manager => {
        const repo = manager.getRepository(WorkspaceSavedSearch);
        const row = await repo.findOne({ where: { id: candidate.id, alert_enabled: true },
          ...(this.db.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const }, onLocked: 'skip_locked' as const } : {}) });
        if (!row || !this.current(row, candidate)) return;
        row.last_attempt_at = new Date();
        row.consecutive_failures = Math.min(row.consecutive_failures + 1, 1000000);
        await repo.save(row);
      });
    } catch { this.logger.warn(`Could not record saved search failure ${candidate.id}`); }
  }

  run(): Promise<{ notified: number; failures: number }> {
    if (this.stopping || this.inFlight) return Promise.resolve({ notified: 0, failures: 0 });
    const sweep = this.executeSweep();
    this.inFlight = sweep;
    void sweep.finally(() => { if (this.inFlight === sweep) this.inFlight = undefined; }).catch(() => undefined);
    return sweep;
  }

  private async executeSweep() {
    const finish = this.health.begin('saved_search_alerts');
    let notified = 0, failures = 0;
    try {
      const candidates = await this.db.getRepository(WorkspaceSavedSearch).createQueryBuilder('s')
        .where('s.alert_enabled = :enabled', { enabled: true })
        .orderBy('COALESCE(s.last_attempt_at, s.last_checked_at)', 'ASC', 'NULLS FIRST').addOrderBy('s.id', 'ASC').take(50).getMany();
      for (const candidate of candidates) {
        let staged: StagedNotifications | undefined;
        if (this.stopping) break;
        let keys: string[] | undefined;
        try {
          const results = await this.search.globalSearch(candidate.organization_id, candidate.query, candidate.types, 100,
            undefined, { recordHistory: false, strict: true });
          keys = results.map(result => `${result.type}:${result.id}`);
        } catch (error) {
          failures++;
          this.logger.warn(`Saved search ${candidate.id} failed`);
          await this.recordFailure(candidate);
          continue;
        }
        try {
          const sent = await this.db.transaction(async manager => {
            const repo = manager.getRepository(WorkspaceSavedSearch);
            const row = await repo.findOne({ where: { id: candidate.id, alert_enabled: true },
              ...(this.db.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const }, onLocked: 'skip_locked' as const } : {}) });
            if (!row || !this.current(row, candidate)) return false;
            const member = await manager.getRepository(User).findOne({ where: { id: row.user_id,
              organization_id: row.organization_id, status: 'active' },
              ...(this.db.options.type === 'postgres' ? { lock: { mode: 'pessimistic_read' as const } } : {}) });
            if (!member) { row.alert_enabled = false; row.last_result_keys = null; await repo.save(row); return false; }
            const previous = row.last_result_keys && new Set(row.last_result_keys);
            const added = keys && previous ? keys.filter(key => !previous.has(key)).length : 0;
            if (keys) row.last_result_keys = keys;
            row.last_checked_at = new Date();
            row.last_attempt_at = row.last_checked_at;
            row.consecutive_failures = 0;
            await repo.save(row);
            if (!added) return false;
            const body = `${added} new result(s) appeared in the top 100 matches. Open your saved search to review.`;
            const metadata = { action: `/workspace/discovery?search=${row.id}`, saved_search_id: row.id };
            // Saved searches belong to one user. Never send their events to a workspace webhook.
            staged = await this.notifications.stageWorkspaceNotification(manager, row.organization_id,
              { type: 'saved_search_alert', priority: 'normal', title: 'Discovery alert', body, metadata },
              { userId: row.user_id, workspaceWebhook: false });
            return staged.rows.length > 0 || staged.queued > 0;
          });
          if (staged) {
            try { await this.notifications.publishStaged([staged]); }
            catch { this.logger.warn(`Could not publish saved search update ${candidate.id}`); }
          }
          if (sent) notified++;
        } catch (error) {
          failures++;
          this.logger.warn(`Could not update saved search ${candidate.id}`);
          await this.recordFailure(candidate);
        }
      }
    } catch (error) {
      failures++;
      this.logger.warn('Saved search alerts failed: ' + (error instanceof Error ? error.message : 'unknown error'));
    } finally { await finish(failures > 0); }
    return { notified, failures };
  }
}
