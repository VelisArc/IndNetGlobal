import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  SearchIndex,
  SearchQuery,
  SearchAnalytics,
  SearchSuggestion,
  SearchSynonym,
  SearchRule,
} from './entities';
import { AdvancedSearchService } from './services/advanced-search.service';
import { ElasticsearchAdapterService } from './services/elasticsearch-adapter.service';
import { MeilisearchAdapterService } from './services/meilisearch-adapter.service';
import { TypesenseAdapterService } from './services/typesense-adapter.service';
import { OpenSearchAdapterService } from './services/opensearch-adapter.service';
import { PostgresFtsAdapterService } from './services/postgres-fts-adapter.service';
import { AdvancedSearchController } from './controllers/advanced-search.controller';
import { AuditModule } from '../audit/audit.module';
import { CacheModule } from '../cache/cache.module';
import { IamModule } from '../iam/iam.module';
import { AuthModule } from '../auth/auth.module';
import { DocumentModule } from '../document/document.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SearchIndex,
      SearchQuery,
      SearchAnalytics,
      SearchSuggestion,
      SearchSynonym,
      SearchRule,
    ]),
    ScheduleModule,
    EventEmitterModule,
    AuditModule,
    CacheModule,
    IamModule,
    forwardRef(() => AuthModule),
    DocumentModule,
    forwardRef(() => AiMlModule),
  ],
  controllers: [AdvancedSearchController],
  providers: [
    AdvancedSearchService,
    ElasticsearchAdapterService,
    MeilisearchAdapterService,
    TypesenseAdapterService,
    OpenSearchAdapterService,
    PostgresFtsAdapterService,
  ],
  exports: [AdvancedSearchService],
})
export class AdvancedSearchModule {}
