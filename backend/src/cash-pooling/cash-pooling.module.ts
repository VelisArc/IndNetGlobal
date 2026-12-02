import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  CashPool,
  LiquidityForecast,
  LiquidityPosition,
  PoolAccount,
  SweepExecution,
  SweepInstruction,
} from './entities';
import { CashPoolingController } from './cash-pooling.controller';
import { CashPoolingService } from './cash-pooling.service';

/** Cash concentration pools, sweeps, liquidity positions and forecasts. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      CashPool,
      PoolAccount,
      SweepInstruction,
      SweepExecution,
      LiquidityPosition,
      LiquidityForecast,
    ]),
  ],
  controllers: [CashPoolingController],
  providers: [CashPoolingService],
  exports: [CashPoolingService],
})
export class CashPoolingModule {}
