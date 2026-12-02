import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  Complaint,
  ComplaintEscalation,
  ComplaintFeedback,
  ComplaintSLAPolicy,
} from './entities/index';
import { ComplaintManagementController } from './complaint-management.controller';
import { ComplaintManagementService } from './complaint-management.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      Complaint,
      ComplaintEscalation,
      ComplaintFeedback,
      ComplaintSLAPolicy,
    ]),
  ],
  controllers: [ComplaintManagementController],
  providers: [ComplaintManagementService],
  exports: [ComplaintManagementService],
})
export class ComplaintManagementModule {}
