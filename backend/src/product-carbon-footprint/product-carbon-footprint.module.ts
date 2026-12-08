import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { PcfAssessment } from './entities/pcf-assessment.entity';
import { ProductCarbonFootprintController } from './product-carbon-footprint.controller';
import { ProductCarbonFootprintService } from './product-carbon-footprint.service';

@Module({
  imports: [AuditModule, TypeOrmModule.forFeature([PcfAssessment])],
  controllers: [ProductCarbonFootprintController],
  providers: [ProductCarbonFootprintService],
  exports: [ProductCarbonFootprintService],
})
export class ProductCarbonFootprintModule {}
