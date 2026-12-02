import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  ProcurementPolicy,
  ApprovalMatrix,
  DelegationOfAuthority,
  PolicyEvaluation,
} from './entities';
import { ProcurementPolicyController } from './procurement-policy.controller';
import { ProcurementPolicyService } from './procurement-policy.service';

/** Procurement policy engine, approval matrices, delegation of authority and policy evaluation. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([ProcurementPolicy, ApprovalMatrix, DelegationOfAuthority, PolicyEvaluation]),
  ],
  controllers: [ProcurementPolicyController],
  providers: [ProcurementPolicyService],
  exports: [ProcurementPolicyService],
})
export class ProcurementPolicyModule {}
