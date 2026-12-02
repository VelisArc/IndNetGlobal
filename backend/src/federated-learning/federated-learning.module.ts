import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FederatedLearningController } from './federated-learning.controller';
import { FederatedLearningService } from './federated-learning.service';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  FederatedModel,
  TrainingRound,
  ModelUpdate,
  ParticipantNode,
  AggregationJob,
} from './entities';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      FederatedModel,
      TrainingRound,
      ModelUpdate,
      ParticipantNode,
      AggregationJob,
    ]),
  ],
  controllers: [FederatedLearningController],
  providers: [FederatedLearningService],
  exports: [FederatedLearningService],
})
export class FederatedLearningModule {}
