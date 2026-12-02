import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import { MLFeatureStoreService } from './services/ml-feature-store.service';
import { MLFeatureStoreController } from './controllers/ml-feature-store.controller';
import { MLFeatureStoreEntities } from './entities/ml-feature-store.entity';
import { AuditModule } from '../audit/audit.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    TypeOrmModule.forFeature(MLFeatureStoreEntities),
    ScheduleModule.forRoot(),
    AuditModule,
    IamModule,
  ],
  controllers: [MLFeatureStoreController],
  providers: [MLFeatureStoreService],
  exports: [MLFeatureStoreService, TypeOrmModule],
})
export class MLFeatureStoreModule {}