import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { CashFlowForecast } from './entities/cash-flow-forecast.entity';
import { CashFlowForecastingController } from './cash-flow-forecasting.controller';
import { CashFlowForecastingService } from './cash-flow-forecasting.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([CashFlowForecast]),
  ],
  controllers: [CashFlowForecastingController],
  providers: [CashFlowForecastingService],
  exports: [CashFlowForecastingService],
})
export class CashFlowForecastingModule {}
