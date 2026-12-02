import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WarehouseRobot } from './entities/warehouse-robot.entity';
import { WarehouseAutomationController } from './warehouse-automation.controller';
import { WarehouseAutomationService } from './warehouse-automation.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([WarehouseRobot]),
  ],
  controllers: [WarehouseAutomationController],
  providers: [WarehouseAutomationService],
  exports: [WarehouseAutomationService],
})
export class WarehouseAutomationModule {}
