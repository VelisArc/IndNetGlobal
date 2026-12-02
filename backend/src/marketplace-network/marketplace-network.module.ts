import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MarketplaceNetworkService } from './marketplace-network.service';
import { MarketplaceNetworkController } from './marketplace-network.controller';
import { GroupBuy } from './entities/group-buy.entity';
import { GroupBuyParticipant } from './entities/group-buy-participant.entity';
import { SupplierNetwork } from './entities/supplier-network.entity';
import { MarketplaceDiscovery, MarketplaceRecommendation } from './entities/marketplace-discovery.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      GroupBuy,
      GroupBuyParticipant,
      SupplierNetwork,
      MarketplaceDiscovery,
      MarketplaceRecommendation,
      Organization,
      User,
      Product,
    ]),
  ],
  controllers: [MarketplaceNetworkController],
  providers: [MarketplaceNetworkService],
  exports: [MarketplaceNetworkService],
})
export class MarketplaceNetworkModule {}