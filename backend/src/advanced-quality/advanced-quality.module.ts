import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { AdvancedQualityService } from './advanced-quality.service';
import { AdvancedQualityController } from './advanced-quality.controller';
import { AdvancedQualityEntities } from './entities/advanced-quality.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    TypeOrmModule.forFeature(AdvancedQualityEntities),
    EventEmitterModule.forRoot(),
    AuthModule,
    AuditModule,
    NotificationsModule,
    CatalogModule,
    PublicProfileModule,
    IamModule,
  ],
  controllers: [AdvancedQualityController],
  providers: [AdvancedQualityService],
  exports: [AdvancedQualityService, TypeOrmModule],
})
export class AdvancedQualityModule {}