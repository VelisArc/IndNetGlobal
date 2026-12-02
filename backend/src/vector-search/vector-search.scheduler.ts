import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VectorIndexEntity, IndexStatus } from './entities/vector-index.entity';
import { VectorSearchEntity, VectorContentType } from './entities/vector-search.entity';
import { VectorIndexService } from './services/vector-index.service';
import { VectorSearchService } from './vector-search.service';

@Injectable()
export class VectorSearchScheduler {
  private readonly logger = new Logger(VectorSearchScheduler.name);

  constructor(
    @InjectRepository(VectorIndexEntity)
    private readonly indexRepo: Repository<VectorIndexEntity>,
    @InjectRepository(VectorSearchEntity)
    private readonly vectorSearchRepo: Repository<VectorSearchEntity>,
    private readonly vectorIndexService: VectorIndexService,
    private readonly vectorSearchService: VectorSearchService,
  ) {}

  @Cron(CronExpression.EVERY_6_HOURS)
  async rebuildStaleIndexes() {
    this.logger.log('Starting scheduled index rebuild check');

    const indexes = await this.indexRepo.find({
      where: { status: IndexStatus.READY },
    });

    for (const index of indexes) {
      try {
        const needsRebuild = await this.checkIndexNeedsRebuild(index);
        if (needsRebuild) {
          this.logger.log(`Scheduling rebuild for index ${index.id} (${index.name})`);
          await this.vectorIndexService.buildIndex(index.id, { forceRebuild: true });
        }
      } catch (error) {
        this.logger.error(`Failed to check/rebuild index ${index.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async optimizeIndexes() {
    this.logger.log('Starting scheduled index optimization');

    const indexes = await this.indexRepo.find({
      where: { status: IndexStatus.READY },
    });

    for (const index of indexes) {
      try {
        const lastOptimized = index.lastOptimizedAt ? new Date(index.lastOptimizedAt).getTime() : 0;
        const daysSinceOptimized = (Date.now() - lastOptimized) / (1000 * 60 * 60 * 24);

        if (daysSinceOptimized >= 7) {
          this.logger.log(`Optimizing index ${index.id} (${index.name})`);
          await this.vectorIndexService.optimizeIndex(index.id);
        }
      } catch (error) {
        this.logger.error(`Failed to optimize index ${index.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async updateIndexStats() {
    const indexes = await this.indexRepo.find({
      where: { status: IndexStatus.READY },
    });

    for (const index of indexes) {
      try {
        const stats = await this.vectorIndexService.getIndexStats(index.id);
        await this.indexRepo.update(index.id, {
          vectorCount: stats.vectorCount,
          indexSizeBytes: stats.indexSizeBytes,
          avgSearchTimeMs: stats.avgSearchTimeMs,
        });
      } catch (error) {
        this.logger.error(`Failed to update stats for index ${index.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupDeletedVectors() {
    this.logger.log('Starting cleanup of deleted vectors');

    const indexes = await this.indexRepo.find({
      where: { status: IndexStatus.READY },
    });

    for (const index of indexes) {
      try {
        const tableName = `vector_index_${index.id.replace(/-/g, '_')}`;
        const result = await this.indexRepo.manager.query(
          `DELETE FROM ${tableName} WHERE id IN (
            SELECT v.id FROM vector_search_documents v
            WHERE v.is_deleted = true AND v.organization_id = $1 AND v.content_type = $2
          )`,
          [index.organizationId, index.contentType],
        );

        if (result && result.length > 0) {
          this.logger.log(`Cleaned up ${result.length} deleted vectors from index ${index.id}`);
        }
      } catch (error) {
        this.logger.error(`Failed to cleanup deleted vectors for index ${index.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_12_HOURS)
  async reindexNewDocuments() {
    this.logger.log('Checking for new documents to index');

    const contentTypes = Object.values(VectorContentType);

    for (const content_type of contentTypes) {
      const indexes = await this.indexRepo.find({
        where: { contentType: content_type, status: IndexStatus.READY, isDefault: true },
      });

      for (const index of indexes) {
        try {
          const newDocs = await this.vectorSearchRepo
            .createQueryBuilder('v')
            .where('v.organization_id = :organization_id', { organization_id: index.organizationId })
            .andWhere('v.content_type = :content_type', { content_type })
            .andWhere('v.is_active = true')
            .andWhere('v.is_deleted = false')
            .andWhere('v.embedding IS NOT NULL')
            .andWhere('v.last_indexed_at > COALESCE(v.updated_at, v.created_at)')
            .limit(1000)
            .getMany();

          if (newDocs.length > 0) {
            this.logger.log(`Indexing ${newDocs.length} new/updated documents for ${content_type} in org ${index.organizationId}`);
            await this.vectorIndexService.addVectors(index.id, newDocs);
          }
        } catch (error) {
          this.logger.error(`Failed to reindex new documents for ${content_type} in org ${index.organizationId}:`, error);
        }
      }
    }
  }

  private async checkIndexNeedsRebuild(index: VectorIndexEntity): Promise<boolean> {
    const lastBuilt = index.lastBuiltAt ? new Date(index.lastBuiltAt).getTime() : 0;
    const daysSinceBuilt = (Date.now() - lastBuilt) / (1000 * 60 * 60 * 24);

    if (daysSinceBuilt >= 30) {
      return true;
    }

    const currentVectorCount = await this.vectorSearchRepo.count({
      where: {
        organization_id: index.organizationId,
        content_type: index.contentType as VectorContentType,
        is_active: true,
        is_deleted: false,
      },
    });

    if (currentVectorCount > index.vectorCount * 1.5) {
      return true;
    }

    if (index.vectorCount > 0 && currentVectorCount < index.vectorCount * 0.5) {
      return true;
    }

    return false;
  }

  async triggerIndexRebuild(indexId: string): Promise<void> {
    await this.vectorIndexService.buildIndex(indexId, { forceRebuild: true });
  }

  async triggerIndexOptimization(indexId: string): Promise<void> {
    await this.vectorIndexService.optimizeIndex(indexId);
  }

  async getSchedulerStatus(): Promise<{
    indexesMonitored: number;
    lastRebuildCheck: Date | null;
    lastOptimization: Date | null;
    lastCleanup: Date | null;
    lastReindex: Date | null;
  }> {
    const indexes = await this.indexRepo.count({ where: { status: IndexStatus.READY } });

    return {
      indexesMonitored: indexes,
      lastRebuildCheck: new Date(),
      lastOptimization: new Date(),
      lastCleanup: new Date(),
      lastReindex: new Date(),
    };
  }
}