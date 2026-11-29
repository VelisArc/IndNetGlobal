import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssetModule } from '../asset/asset.module';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { ServiceController } from './service.controller';
import { ServiceDeskService } from './service.service';
import {
  ServiceTicket,
  ServiceTicketEvent,
  WarrantyRegistration,
} from './entities/service.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([WarrantyRegistration, ServiceTicket, ServiceTicketEvent]),
    AuditModule,
    AssetModule,
    WebhooksModule,
  ],
  controllers: [ServiceController],
  providers: [ServiceDeskService],
  exports: [ServiceDeskService],
})
export class ServiceModule {}