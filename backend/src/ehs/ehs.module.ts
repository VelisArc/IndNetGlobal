import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { EhsController } from './ehs.controller';
import { EhsService } from './ehs.service';
import {
  EhsCorrectiveAction,
  EhsHazard,
  EhsIncident,
  EhsInspection,
  EhsPermit,
} from './entities/ehs.entity';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      EhsHazard,
      EhsIncident,
      EhsCorrectiveAction,
      EhsInspection,
      EhsPermit,
    ]),
  ],
  controllers: [EhsController],
  providers: [EhsService],
  exports: [EhsService],
})
export class EhsModule {}
