import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { IamModule } from './iam/iam.module';
import { CatalogModule } from './catalog/catalog.module';
import { PublicProfileModule } from './public-profile/public-profile.module';
import { User } from './iam/entities/user.entity';
import { Organization } from './iam/entities/organization.entity';
import { Team } from './iam/entities/team.entity';
import { Category } from './catalog/entities/category.entity';
import { Product } from './catalog/entities/product.entity';
import { ProductVariant } from './catalog/entities/product-variant.entity';
import { Specification } from './catalog/entities/specification.entity';
import { SupplierProfile } from './public-profile/entities/supplier-profile.entity';
import { VerificationCase } from './public-profile/entities/verification-case.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqlite',
      database: 'b2b-platform.sqlite',
      entities: [
        User,
        Organization,
        Team,
        Category,
        Product,
        ProductVariant,
        Specification,
        SupplierProfile,
        VerificationCase
      ],
      synchronize: true, // Auto-create tables (Dev only)
    }),
    IamModule,
    CatalogModule,
    PublicProfileModule
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
