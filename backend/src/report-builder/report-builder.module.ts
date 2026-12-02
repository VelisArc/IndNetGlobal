import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportBuilderService } from './report-builder.service';
import { ReportBuilderController } from './report-builder.controller';
import { ReportTemplate } from './entities/report-template.entity';
import { ReportExecution } from './entities/report-execution.entity';
import { ReportSchedule } from './entities/report-schedule.entity';
import { ReportDelivery } from './entities/report-delivery.entity';
import { Product } from '../catalog/entities/product.entity';
import { Category } from '../catalog/entities/category.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ReportTemplate,
      ReportExecution,
      ReportSchedule,
      ReportDelivery,
      Product,
      Category,
    ]),
  ],
  controllers: [ReportBuilderController],
  providers: [ReportBuilderService],
  exports: [ReportBuilderService],
})
export class ReportBuilderModule {}
