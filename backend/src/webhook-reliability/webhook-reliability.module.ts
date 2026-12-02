import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhookRetry } from './entities/webhook-retry.entity';
import { WebhookDeadLetter } from './entities/webhook-dead-letter.entity';
import { WebhookCircuit } from './entities/webhook-circuit.entity';
import { WebhookReliabilityController } from './webhook-reliability.controller';
import { WebhookReliabilityService } from './webhook-reliability.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      WebhookRetry,
      WebhookDeadLetter,
      WebhookCircuit,
    ]),
  ],
  controllers: [WebhookReliabilityController],
  providers: [WebhookReliabilityService],
  exports: [WebhookReliabilityService],
})
export class WebhookReliabilityModule {}
