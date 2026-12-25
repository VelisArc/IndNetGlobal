import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SearchSynonym, SearchHistory } from './entities/search.entity';
import { WorkspaceSavedSearch } from './entities/saved-search.entity';
import { SavedSearchService } from './saved-search.service';
import { SavedSearchAlertsService } from './saved-search-alerts.service';
import { GlobalSearchService } from './global-search.service';
import { SearchController } from './search.controller';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      SearchSynonym,
      SearchHistory,
      WorkspaceSavedSearch,
      Product,
      SupplierProfile,
    ]),
  ],
  controllers: [SearchController],
  providers: [GlobalSearchService, SavedSearchService, SavedSearchAlertsService],
  exports: [GlobalSearchService],
})
export class SearchModule {}
