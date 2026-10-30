import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Subscription } from '../subscription/entities/subscription.entity';
import { Product } from '../catalog/entities/product.entity';
import { User } from '../iam/entities/user.entity';
import { Document } from '../document/entities';
import { ProductImage } from '../catalog/entities/product-image.entity';
import { Invitation } from '../auth/entities/invitation.entity';
import { EntitlementsService } from './entitlements.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Subscription,
      Product,
      User,
      Document,
      ProductImage,
      Invitation,
    ]),
  ],
  providers: [EntitlementsService],
  exports: [EntitlementsService],
})
export class EntitlementsModule {}
