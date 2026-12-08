import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { DecisionRegisterModule } from '../decision-register/decision-register.module';
import { ConflictMineralsReport } from './entities/conflict-minerals-report.entity';
import { ConflictMineralsController } from './conflict-minerals.controller';
import { ConflictMineralsService } from './conflict-minerals.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    DecisionRegisterModule,
    TypeOrmModule.forFeature([ConflictMineralsReport]),
  ],
  controllers: [ConflictMineralsController],
  providers: [ConflictMineralsService],
  exports: [ConflictMineralsService],
})
export class ConflictMineralsModule {}
