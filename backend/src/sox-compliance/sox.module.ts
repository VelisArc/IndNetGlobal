import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  SoxControl,
  SoxControlTest,
  SoxDeficiency,
  SoxEvent,
  SoxSodConflict,
  SoxSodRule,
} from './entities';
import { SoxController } from './sox.controller';
import { SoxService } from './sox.service';

/** SOX / ICFR controls, testing, deficiencies and segregation-of-duties. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      SoxControl,
      SoxControlTest,
      SoxDeficiency,
      SoxSodRule,
      SoxSodConflict,
      SoxEvent,
    ]),
  ],
  controllers: [SoxController],
  providers: [SoxService],
  exports: [SoxService],
})
export class SoxModule {}