import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataImportController } from './data-import.controller';
import { DataImportService } from './data-import.service';
import { DataImportJob } from './entities/data-import-job.entity';
import { DataImportRow } from './entities/data-import-row.entity';
import { DataImportTemplate } from './entities/data-import-template.entity';
import { DataImportFieldMapping } from './entities/data-import-field-mapping.entity';
import { AuditModule } from '../audit/audit.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { IamModule } from '../iam/iam.module';
import { CostCenter } from '../procurement/entities/cost-center.entity';
import { Budget } from '../procurement/entities/budget.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DataImportJob,
      DataImportRow,
      DataImportTemplate,
      DataImportFieldMapping,
      CostCenter,
      Budget,
    ]),
    AuditModule,
    CatalogModule,
    PublicProfileModule,
    ProcurementModule,
    IamModule,
  ],
  controllers: [DataImportController],
  providers: [DataImportService],
  exports: [DataImportService],
})
export class DataImportModule {}
