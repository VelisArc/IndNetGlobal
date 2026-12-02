import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  SupplierDevActionPlan,
  SupplierDevAssessment,
  SupplierDevEnrollment,
  SupplierDevProgram,
  SupplierDevTraining,
  SupplierDevTrainingAttendance,
} from './entities/supplier-development.entity';
import { SupplierDevelopmentService } from './supplier-development.service';
import { SupplierDevelopmentController } from './supplier-development.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplierDevProgram,
      SupplierDevEnrollment,
      SupplierDevAssessment,
      SupplierDevActionPlan,
      SupplierDevTraining,
      SupplierDevTrainingAttendance,
    ]),
  ],
  controllers: [SupplierDevelopmentController],
  providers: [SupplierDevelopmentService],
  exports: [SupplierDevelopmentService],
})
export class SupplierDevelopmentModule {}
