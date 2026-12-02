import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  HazMatDeclaration,
  HazMatIncompatibility,
  HazMatRegister,
  HazMatSds,
  HazMatStorageZone,
} from './entities';
import { HazmatController } from './hazmat.controller';
import { HazmatService } from './hazmat.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      HazMatRegister,
      HazMatSds,
      HazMatDeclaration,
      HazMatIncompatibility,
      HazMatStorageZone,
    ]),
  ],
  controllers: [HazmatController],
  providers: [HazmatService],
  exports: [HazmatService],
})
export class HazmatModule {}
