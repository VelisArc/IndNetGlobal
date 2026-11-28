import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Subscription } from '../subscription/entities/subscription.entity';
import { Product } from '../catalog/entities/product.entity';
import { User } from '../iam/entities/user.entity';
import { Document } from '../document/entities';
import { ProductImage } from '../catalog/entities/product-image.entity';
import { Invitation } from '../auth/entities/invitation.entity';
import { FeatureEntitlement } from './entities/feature-entitlement.entity';
import { EntitlementsService } from './entitlements.service';
import { EnhancedEntitlementsService } from './services/enhanced-entitlements.service';
import { FeatureRegistryService } from './services/feature-registry.service';
import { EntitlementsController } from './entitlements.controller';
import { EventEmitterModule } from '@nestjs/event-emitter';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Subscription,
      Product,
      User,
      Document,
      ProductImage,
      Invitation,
      FeatureEntitlement,
    ]),
    EventEmitterModule,
  ],
  controllers: [EntitlementsController],
  providers: [
    EntitlementsService,
    EnhancedEntitlementsService,
    FeatureRegistryService,
  ],
  exports: [
    EntitlementsService,
    EnhancedEntitlementsService,
    FeatureRegistryService,
  ],
})
export class EntitlementsModule {}