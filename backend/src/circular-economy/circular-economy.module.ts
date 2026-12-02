import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { CircularEconomyService } from './circular-economy.service';
import { CircularEconomyController } from './circular-economy.controller';
import { CircularEconomyEntities } from './entities/circular-economy.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ...CircularEconomyEntities,
      Organization,
      User,
      Product,
      SupplierProfile,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    AuthModule,
    AuditModule,
    NotificationsModule,
    CatalogModule,
    PublicProfileModule,
    IamModule,
  ],
  controllers: [CircularEconomyController],
  providers: [CircularEconomyService],
  exports: [CircularEconomyService, TypeOrmModule],
})
export class CircularEconomyModule {}