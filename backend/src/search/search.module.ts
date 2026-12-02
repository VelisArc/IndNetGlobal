import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SearchSynonym, SearchHistory, SavedSearch } from './entities/search.entity';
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
      SavedSearch,
      Product,
      SupplierProfile,
    ]),
  ],
  controllers: [SearchController],
  providers: [GlobalSearchService],
  exports: [GlobalSearchService],
})
export class SearchModule {}
