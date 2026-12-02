import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GraphProjection, ProjectionStatus, RefreshStrategy } from './entities/graph-projection.entity';
import { GraphEntity, GraphEntityStatus } from './entities/graph-entity.entity';
import { KnowledgeGraphService } from './knowledge-graph.service';

@Injectable()
export class KnowledgeGraphScheduler {
  private readonly logger = new Logger(KnowledgeGraphScheduler.name);

  constructor(
    @InjectRepository(GraphProjection)
    private readonly projectionRepo: Repository<GraphProjection>,
    @InjectRepository(GraphEntity)
    private readonly entityRepo: Repository<GraphEntity>,
    private readonly knowledgeGraphService: KnowledgeGraphService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async refreshScheduledProjections() {
    this.logger.debug('Checking for scheduled projections to refresh');

    const projections = await this.projectionRepo.find({
      where: {
        status: ProjectionStatus.READY,
        refreshStrategy: RefreshStrategy.SCHEDULED,
      },
    });

    for (const projection of projections) {
      if (projection.nextRefreshAt && new Date() >= projection.nextRefreshAt) {
        this.logger.log(`Refreshing scheduled projection ${projection.id} (${projection.name})`);
        try {
          await this.knowledgeGraphService.refreshProjection(projection.organizationId, projection.id);
        } catch (error) {
          this.logger.error(`Failed to refresh projection ${projection.id}:`, error);
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async refreshEventDrivenProjections() {
    this.logger.debug('Checking for event-driven projections');

    const projections = await this.projectionRepo.find({
      where: {
        status: ProjectionStatus.READY,
        refreshStrategy: RefreshStrategy.EVENT_DRIVEN,
      },
    });

    for (const projection of projections) {
      if (projection.eventTriggers && projection.eventTriggers.length > 0) {
        const hasEvents = await this.checkEventTriggers(projection);
        if (hasEvents) {
          this.logger.log(`Refreshing event-driven projection ${projection.id} (${projection.name})`);
          try {
            await this.knowledgeGraphService.refreshProjection(projection.organizationId, projection.id);
          } catch (error) {
            this.logger.error(`Failed to refresh projection ${projection.id}:`, error);
          }
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async rebuildStaleProjections() {
    this.logger.log('Checking for stale projections to rebuild');

    const projections = await this.projectionRepo.find({
      where: { status: ProjectionStatus.READY },
    });

    for (const projection of projections) {
      const lastBuilt = projection.lastBuiltAt ? new Date(projection.lastBuiltAt).getTime() : 0;
      const daysSinceBuilt = (Date.now() - lastBuilt) / (1000 * 60 * 60 * 24);

      if (daysSinceBuilt >= 7) {
        this.logger.log(`Rebuilding stale projection ${projection.id} (${projection.name})`);
        try {
          await this.knowledgeGraphService.refreshProjection(projection.organizationId, projection.id);
        } catch (error) {
          this.logger.error(`Failed to rebuild projection ${projection.id}:`, error);
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupMergedEntities() {
    this.logger.log('Cleaning up merged entities');

    const mergedEntities = await this.entityRepo.find({
      where: { status: GraphEntityStatus.MERGED },
      take: 1000,
    });

    for (const entity of mergedEntities) {
      if (entity.masterEntityId) {
        const master = await this.entityRepo.findOne({ where: { id: entity.masterEntityId } });
        if (master) {
          await this.entityRepo.delete(entity.id);
          this.logger.debug(`Deleted merged entity ${entity.id}`);
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async updateEntityCentrality() {
    this.logger.debug('Updating entity centrality metrics');

    const entities = await this.entityRepo.find({
      where: { status: GraphEntityStatus.ACTIVE },
      take: 10000,
    });

    for (const entity of entities) {
      const degree = await this.calculateDegree(entity.id, entity.organizationId);
      await this.entityRepo.update(entity.id, { degreeCentrality: degree });
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async detectNewDuplicates() {
    this.logger.log('Running duplicate detection scan');

    // This would trigger the entity resolution service to find new potential duplicates
    // Implementation would depend on the specific resolution strategies configured
  }

  private async checkEventTriggers(projection: GraphProjection): Promise<boolean> {
    if (!projection.eventTriggers || projection.eventTriggers.length === 0) {
      return false;
    }

    for (const trigger of projection.eventTriggers) {
      const hasEvents = await this.checkTrigger(trigger, projection.organizationId);
      if (hasEvents) return true;
    }
    return false;
  }

  private async checkTrigger(trigger: string, organizationId: string): Promise<boolean> {
    const triggerMap: Record<string, string> = {
      'entity_created': 'graph_entities',
      'entity_updated': 'graph_entities',
      'relationship_created': 'graph_relationships',
      'relationship_updated': 'graph_relationships',
    };

    const table = triggerMap[trigger];
    if (!table) return false;

    const projections = await this.projectionRepo.find({ 
      where: { organizationId, refreshStrategy: RefreshStrategy.EVENT_DRIVEN, status: ProjectionStatus.READY },
      take: 1,
    });
    
    const lastRefresh = projections.length > 0 && projections[0].lastRefreshedAt 
      ? new Date(projections[0].lastRefreshedAt).getTime() 
      : 0;
      
    const result = await this.projectionRepo.manager.query(
      `SELECT COUNT(*) FROM ${table} WHERE organization_id = $1 AND updated_at > $2`,
      [organizationId, new Date(lastRefresh)],
    );

    return parseInt(result[0]?.count || '0') > 0;
  }

  private async calculateDegree(entityId: string, organizationId: string): Promise<number> {
    const result = await this.projectionRepo.manager.query(
      `SELECT COUNT(*) as degree FROM graph_relationships 
       WHERE organization_id = $1 AND status = 'active' 
       AND (source_entity_id = $2 OR target_entity_id = $2)`,
      [organizationId, entityId],
    );
    return parseInt(result[0]?.degree || '0');
  }

  async getSchedulerStatus(): Promise<{
    projectionsMonitored: number;
    scheduledRefreshes: number;
    eventDrivenRefreshes: number;
    lastDuplicateScan: Date | null;
    lastCentralityUpdate: Date | null;
  }> {
    const projections = await this.projectionRepo.count({ where: { status: ProjectionStatus.READY } });
    const scheduled = await this.projectionRepo.count({ where: { status: ProjectionStatus.READY, refreshStrategy: RefreshStrategy.SCHEDULED } });
    const eventDriven = await this.projectionRepo.count({ where: { status: ProjectionStatus.READY, refreshStrategy: RefreshStrategy.EVENT_DRIVEN } });

    return {
      projectionsMonitored: projections,
      scheduledRefreshes: scheduled,
      eventDrivenRefreshes: eventDriven,
      lastDuplicateScan: new Date(),
      lastCentralityUpdate: new Date(),
    };
  }
}