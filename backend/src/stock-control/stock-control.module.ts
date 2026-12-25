import { BalanceDiagnosticsService } from './balance-diagnostics.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OperationsModule } from '../operations/operations.module';
import {
  Stocktake,
  StocktakeEvent,
  StocktakeLine,
} from './entities/stocktake.entity';
import { StockControlController } from './stock-control.controller';
import { StockControlService } from './stock-control.service';
@Module({
  imports: [
    OperationsModule,
    TypeOrmModule.forFeature([Stocktake, StocktakeLine, StocktakeEvent]),
  ],
  controllers: [StockControlController],
  providers: [StockControlService, BalanceDiagnosticsService],
})
export class StockControlModule {}
