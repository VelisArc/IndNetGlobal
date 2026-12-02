import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AuditModule } from '../audit/audit.module';
import { FreightBooking } from '../freight/entities/freight-booking.entity';
import { InsuranceManagementController } from './insurance-management.controller';
import { InsuranceManagementService } from './insurance-management.service';
import {
  ClaimAssessment,
  ClaimSettlement,
  InsuranceClaim,
  InsuranceEvent,
  InsurancePolicy,
  PolicyCoverageEntity,
} from './entities';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      InsurancePolicy,
      PolicyCoverageEntity,
      InsuranceClaim,
      ClaimAssessment,
      ClaimSettlement,
      InsuranceEvent,
      FreightBooking,
    ]),
    AuditModule,
  ],
  controllers: [InsuranceManagementController],
  providers: [InsuranceManagementService],
  exports: [InsuranceManagementService],
})
export class InsuranceManagementModule {}
