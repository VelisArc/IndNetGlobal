import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  RmaInspection,
  RmaPickup,
  RmaRefund,
  RmaReturn,
  RmaReturnLine,
} from './entities/index';
import { ReturnManagementController } from './return-management.controller';
import { ReturnManagementService } from './return-management.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      RmaReturn,
      RmaReturnLine,
      RmaPickup,
      RmaInspection,
      RmaRefund,
    ]),
  ],
  controllers: [ReturnManagementController],
  providers: [ReturnManagementService],
  exports: [ReturnManagementService],
})
export class ReturnManagementModule {}
