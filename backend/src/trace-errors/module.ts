import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { TraceErrorsController } from './controller';
import { TraceErrorsService } from './service';
import { DistributedTrace, ErrorEvent, PerformanceMetric } from './entities';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([DistributedTrace, ErrorEvent, PerformanceMetric]),
  ],
  controllers: [TraceErrorsController],
  providers: [TraceErrorsService],
  exports: [TraceErrorsService],
})
export class TraceErrorsModule {}
