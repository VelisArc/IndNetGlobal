import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { ConflictMineralDueDiligence } from './entities/conflict-mineral-due-diligence.entity';
import { ConflictMineralDueDiligenceController } from './conflict-mineral-due-diligence.controller';
import { ConflictMineralDueDiligenceService } from './conflict-mineral-due-diligence.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([ConflictMineralDueDiligence]),
  ],
  controllers: [ConflictMineralDueDiligenceController],
  providers: [ConflictMineralDueDiligenceService],
  exports: [ConflictMineralDueDiligenceService],
})
export class ConflictMineralDueDiligenceModule {}
