import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { OperationsModule } from '../operations/operations.module';
import { QualityInspection } from './entities/quality-inspection.entity';
import { QualityNcr } from './entities/quality-ncr.entity';
import { QualityController } from './quality.controller';
import { QualityService } from './quality.service';

@Module({
  imports: [
    AuditModule,
    OperationsModule,
    TypeOrmModule.forFeature([QualityInspection, QualityNcr]),
  ],
  controllers: [QualityController],
  providers: [QualityService],
  exports: [QualityService],
})
export class QualityModule {}
