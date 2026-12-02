import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  ConsignmentAgreement,
  ConsignmentConsumption,
  ConsignmentSettlement,
  ConsignmentStock,
} from './entities';
import { ConsignmentController } from './consignment.controller';
import { ConsignmentService } from './consignment.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      ConsignmentAgreement,
      ConsignmentStock,
      ConsignmentConsumption,
      ConsignmentSettlement,
    ]),
  ],
  controllers: [ConsignmentController],
  providers: [ConsignmentService],
  exports: [ConsignmentService],
})
export class ConsignmentModule {}
