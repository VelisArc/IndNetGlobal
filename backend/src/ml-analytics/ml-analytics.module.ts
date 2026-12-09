import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MLAnalyticsService } from './services/ml-analytics.service';
import { MLAnalyticsController } from './controllers/ml-analytics.controller';
import {
  MLModel,
  MLPrediction,
  MLTrainingJob,
  MLFeature,
  MLFeatureValue,
  MLAnomalyAlert,
} from './entities/ml-model.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MLModel,
      MLPrediction,
      MLTrainingJob,
      MLFeature,
      MLFeatureValue,
      MLAnomalyAlert,
      Organization,
      User,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [MLAnalyticsController],
  providers: [MLAnalyticsService],
  exports: [MLAnalyticsService],
})
export class MLAnalyticsModule {}