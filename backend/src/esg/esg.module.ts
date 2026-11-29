import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { EsgController } from './esg.controller';
import { EsgService } from './esg.service';
import { EmissionRecord } from './entities/emission-record.entity';
import { EsgTarget } from './entities/esg-target.entity';
import { SupplierEsgAssessment } from './entities/supplier-esg-assessment.entity';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([EmissionRecord, SupplierEsgAssessment, EsgTarget]),
  ],
  controllers: [EsgController],
  providers: [EsgService],
  exports: [EsgService],
})
export class EsgModule {}