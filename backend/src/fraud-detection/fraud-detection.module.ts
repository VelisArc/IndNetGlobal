import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { FraudRule } from './entities/fraud-rule.entity';
import { FraudAlert } from './entities/fraud-alert.entity';
import { FraudCase } from './entities/fraud-case.entity';
import { FraudDetectionController } from './fraud-detection.controller';
import { FraudDetectionService } from './fraud-detection.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([FraudRule, FraudAlert, FraudCase]),
  ],
  controllers: [FraudDetectionController],
  providers: [FraudDetectionService],
  exports: [FraudDetectionService],
})
export class FraudDetectionModule {}
