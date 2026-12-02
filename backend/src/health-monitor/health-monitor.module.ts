import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HealthMonitorService } from './health-monitor.service';
import { HealthMonitorController } from './health-monitor.controller';
import { HealthCheck } from './entities/health-check.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([HealthCheck]), AuditModule],
  providers: [HealthMonitorService],
  controllers: [HealthMonitorController],
  exports: [HealthMonitorService],
})
export class HealthMonitorModule {}
