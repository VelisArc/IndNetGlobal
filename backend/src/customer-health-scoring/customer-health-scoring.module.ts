import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerHealthScoringController } from './customer-health-scoring.controller';
import { CustomerHealthScoringService } from './customer-health-scoring.service';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  CustomerHealthScore,
  ChurnPrediction,
  SuccessPlaybook,
  HealthIntervention,
  CustomerSegmentation,
  HealthMetric,
} from './entities';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      CustomerHealthScore,
      ChurnPrediction,
      SuccessPlaybook,
      HealthIntervention,
      CustomerSegmentation,
      HealthMetric,
    ]),
  ],
  controllers: [CustomerHealthScoringController],
  providers: [CustomerHealthScoringService],
  exports: [CustomerHealthScoringService],
})
export class CustomerHealthScoringModule {}
