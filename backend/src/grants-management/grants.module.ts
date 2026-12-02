import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  GrantApplication,
  GrantAward,
  GrantCompliance,
  GrantEvent,
  GrantMilestone,
  GrantProgram,
} from './entities';
import { GrantsController } from './grants.controller';
import { GrantsService } from './grants.service';

/** Grants, awards, milestones, disbursements and compliance obligations. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      GrantProgram,
      GrantApplication,
      GrantAward,
      GrantMilestone,
      GrantCompliance,
      GrantEvent,
    ]),
  ],
  controllers: [GrantsController],
  providers: [GrantsService],
  exports: [GrantsService],
})
export class GrantsModule {}
