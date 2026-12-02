import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KnowledgeGraphController } from './knowledge-graph.controller';
import { KnowledgeGraphService } from './knowledge-graph.service';
import { EntityResolutionService } from './services/entity-resolution.service';
import { GraphTraversalService } from './services/graph-traversal.service';
import { GraphEmbeddingService } from './services/graph-embedding.service';
import { GraphAnalyticsService } from './services/graph-analytics.service';
import { KnowledgeGraphScheduler } from './knowledge-graph.scheduler';
import { GraphEntity } from './entities/graph-entity.entity';
import { GraphRelationship } from './entities/graph-relationship.entity';
import { GraphSchema } from './entities/graph-schema.entity';
import { GraphProjection } from './entities/graph-projection.entity';
import { GraphQuery } from './entities/graph-query.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      GraphEntity,
      GraphRelationship,
      GraphSchema,
      GraphProjection,
      GraphQuery,
    ]),
  ],
  controllers: [KnowledgeGraphController],
  providers: [
    KnowledgeGraphService,
    EntityResolutionService,
    GraphTraversalService,
    GraphEmbeddingService,
    GraphAnalyticsService,
    KnowledgeGraphScheduler,
  ],
  exports: [
    KnowledgeGraphService,
    EntityResolutionService,
    GraphTraversalService,
    GraphEmbeddingService,
    GraphAnalyticsService,
  ],
})
export class KnowledgeGraphModule {}