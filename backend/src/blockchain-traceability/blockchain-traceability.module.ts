import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  BlockchainTraceability,
  BlockchainTransaction,
  SmartContract,
  Token,
  Wallet,
} from './entities';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { UtilsModule } from '../utils/utils.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BlockchainTraceability,
      BlockchainTransaction,
      SmartContract,
      Token,
      Wallet,
    ]),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuthModule),
    forwardRef(() => IamModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => UtilsModule),
    forwardRef(() => StorageModule),
  ],
  controllers: [],
  providers: [],
  exports: [],
})
export class BlockchainTraceabilityModule {}