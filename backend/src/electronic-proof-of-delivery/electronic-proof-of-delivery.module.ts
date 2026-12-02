import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  EpodDelivery,
  EpodDocument,
  EpodException,
  EpodPhoto,
} from './entities';
import { EpodController } from './epod.controller';
import { EpodService } from './epod.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      EpodDelivery,
      EpodPhoto,
      EpodException,
      EpodDocument,
    ]),
  ],
  controllers: [EpodController],
  providers: [EpodService],
  exports: [EpodService],
})
export class EpodModule {}
