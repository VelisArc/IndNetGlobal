import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  AtpDemand,
  AtpSupply,
  AtpSnapshot,
  AtpPromise,
  AtpPolicy,
  AtpEvent,
} from './entities';
import { AtpController } from './atp.controller';
import { AtpService } from './atp.service';

/**
 * Available-to-Promise (ATP) / Capable-to-Promise (CTP) Engine.
 *
 * Real-time supply/demand netting across daily, weekly and monthly
 * horizons. Supports on-hand, POs, production orders, transfers,
 * forecasts and safety stock. Pure-math core, tenant-scoped,
 * audit-logged and publishes domain events on the optional webhook bus.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      AtpDemand,
      AtpSupply,
      AtpSnapshot,
      AtpPromise,
      AtpPolicy,
      AtpEvent,
    ]),
  ],
  controllers: [AtpController],
  providers: [AtpService],
  exports: [AtpService],
})
export class AtpModule {}