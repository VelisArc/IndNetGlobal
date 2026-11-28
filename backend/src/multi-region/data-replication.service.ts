import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReplicationRule, ReplicationStatus } from './entities/replication-rule.entity';
import { RegionSyncStatus, SyncStatus } from './entities/region-sync-status.entity';

@Injectable()
export class DataReplicationService {
  constructor(
    @InjectRepository(ReplicationRule)
    private readonly rules: Repository<ReplicationRule>,
    @InjectRepository(RegionSyncStatus)
    private readonly syncStatuses: Repository<RegionSyncStatus>,
  ) {}

  async checkLag(ruleId: string): Promise<{
    ruleId: string;
    lagSeconds: number;
    status: ReplicationStatus;
    syncStatus: SyncStatus | null;
  }> {
    const rule = await this.rules.findOne({ where: { id: ruleId } });
    if (!rule) throw new NotFoundException('Replication rule not found');

    const sync = await this.syncStatuses.findOne({
      where: { replicationRuleId: ruleId },
      order: { lastSyncAt: 'DESC' },
    });
    const lagSeconds = Number(sync?.lagSeconds ?? rule.lagSeconds ?? 0);
    if (!Number.isFinite(lagSeconds) || lagSeconds < 0) {
      throw new Error(`Replication rule ${ruleId} has an invalid lag measurement`);
    }

    const threshold = Math.max(0, rule.maxLagSeconds ?? 0);
    const nextStatus = sync && lagSeconds > threshold
      ? ReplicationStatus.LAGGING
      : sync && rule.status === ReplicationStatus.LAGGING
        ? ReplicationStatus.ACTIVE
        : rule.status;

    if (rule.status !== nextStatus) {
      rule.status = nextStatus;
      await this.rules.save(rule);
    }

    return {
      ruleId,
      lagSeconds,
      status: nextStatus,
      syncStatus: sync?.status ?? null,
    };
  }
}
