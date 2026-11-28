import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { MultiRegionService } from './multi-region.service';
import { MultiRegionController } from './multi-region.controller';
import { DataReplicationService } from './data-replication.service';
import { LatencyRouterService } from './latency-router.service';
import { RegionHealthService } from './region-health.service';
import {
  Region,
  RegionConfiguration,
  DataPartition,
  ReplicationRule,
  FailoverPolicy,
  FailoverEvent,
  LatencyMetrics,
  CrossRegionQuery,
  RegionSyncStatus,
} from './entities';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { PlatformFlagsModule } from '../platform-flags/platform-flags.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Region,
      RegionConfiguration,
      DataPartition,
      ReplicationRule,
      FailoverPolicy,
      FailoverEvent,
      LatencyMetrics,
      CrossRegionQuery,
      RegionSyncStatus,
    ]),
    ConfigModule,
    AuthModule,
    IamModule,
    PlatformFlagsModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [MultiRegionController],
  providers: [
    MultiRegionService,
    DataReplicationService,
    LatencyRouterService,
    RegionHealthService,
  ],
  exports: [
    MultiRegionService,
    DataReplicationService,
    LatencyRouterService,
    RegionHealthService,
  ],
})
export class MultiRegionModule {}
