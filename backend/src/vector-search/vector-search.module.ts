import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VectorSearchController } from './vector-search.controller';
import { VectorSearchService } from './vector-search.service';
import { EmbeddingService } from './services/embedding.service';
import { VectorIndexService } from './services/vector-index.service';
import { SemanticSearchService } from './services/semantic-search.service';
import { HybridSearchService } from './services/hybrid-search.service';
import { VectorSearchEntity } from './entities/vector-search.entity';
import { EmbeddingModelEntity } from './entities/embedding-model.entity';
import { VectorIndexEntity } from './entities/vector-index.entity';
import { SearchAnalyticsEntity } from './entities/search-analytics.entity';
import { QueryRewriteService } from './services/query-rewrite.service';
import { RerankingService } from './services/reranking.service';
import { VectorSearchScheduler } from './vector-search.scheduler';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VectorSearchEntity,
      EmbeddingModelEntity,
      VectorIndexEntity,
      SearchAnalyticsEntity,
    ]),
  ],
  controllers: [VectorSearchController],
  providers: [
    VectorSearchService,
    EmbeddingService,
    VectorIndexService,
    SemanticSearchService,
    HybridSearchService,
    QueryRewriteService,
    RerankingService,
    VectorSearchScheduler,
  ],
  exports: [
    VectorSearchService,
    EmbeddingService,
    VectorIndexService,
    SemanticSearchService,
    HybridSearchService,
  ],
})
export class VectorSearchModule {}