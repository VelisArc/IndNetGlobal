import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataExportService } from './data-export.service';
import { DataExportController } from './data-export.controller';
import { DataExportJob } from './entities/data-export-job.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([DataExportJob]), AuditModule],
  providers: [DataExportService],
  controllers: [DataExportController],
  exports: [DataExportService],
})
export class DataExportModule {}
