import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { DecisionOption, DecisionRecord, DecisionReview } from './entities';
import { DecisionRegisterController } from './decision-register.controller';
import { DecisionRegisterService } from './decision-register.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([DecisionRecord, DecisionOption, DecisionReview]),
  ],
  controllers: [DecisionRegisterController],
  providers: [DecisionRegisterService],
  exports: [DecisionRegisterService],
})
export class DecisionRegisterModule {}