import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  CommandCenterWidget,
  OperationalAlert,
  MetricSnapshot,
} from './entities/index';
import { OperationsCommandCenterController } from './operations-command-center.controller';
import { OperationsCommandCenterService } from './operations-command-center.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([CommandCenterWidget, OperationalAlert, MetricSnapshot]),
  ],
  controllers: [OperationsCommandCenterController],
  providers: [OperationsCommandCenterService],
  exports: [OperationsCommandCenterService],
})
export class OperationsCommandCenterModule {}
