import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  PtwApproval,
  PtwCloseout,
  PtwGasTest,
  PtwIsolation,
  PtwJsaStep,
  PtwPermit,
} from './entities';
import { PermitToWorkController } from './permit-to-work.controller';
import { PermitToWorkService } from './permit-to-work.service';

/** Permit-to-work, lock-out/tag-out, atmospheric monitoring and JSA safety. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      PtwPermit,
      PtwIsolation,
      PtwGasTest,
      PtwJsaStep,
      PtwApproval,
      PtwCloseout,
    ]),
  ],
  controllers: [PermitToWorkController],
  providers: [PermitToWorkService],
  exports: [PermitToWorkService],
})
export class PermitToWorkModule {}