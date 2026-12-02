import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { PredictiveSupplyChainService } from './predictive-supply-chain.service';
import { PredictiveSupplyChainController } from './predictive-supply-chain.controller';
import { PredictiveSupplyChainEntities } from './entities/predictive-supply-chain.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    TypeOrmModule.forFeature(PredictiveSupplyChainEntities),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    AuthModule,
    AuditModule,
    NotificationsModule,
    CatalogModule,
    PublicProfileModule,
    IamModule,
  ],
  controllers: [PredictiveSupplyChainController],
  providers: [PredictiveSupplyChainService],
  exports: [PredictiveSupplyChainService, TypeOrmModule],
})
export class PredictiveSupplyChainModule {}