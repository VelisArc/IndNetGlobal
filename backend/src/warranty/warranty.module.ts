import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { OperationsModule } from '../operations/operations.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { User } from '../iam/entities/user.entity';
import {
  WarrantyPlan,
  WarrantyRegistration,
  WarrantyServiceTicket,
} from './entities/warranty.entity';
import { WarrantyController } from './warranty.controller';
import { WarrantyService } from './warranty.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WarrantyPlan,
      WarrantyRegistration,
      WarrantyServiceTicket,
      User,
    ]),
    AuditModule,
    OperationsModule,
    WebhooksModule,
  ],
  controllers: [WarrantyController],
  providers: [WarrantyService],
  exports: [WarrantyService],
})
export class WarrantyModule {}
