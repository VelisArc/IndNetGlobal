import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { RevenueForecast } from './entities/revenue-forecast.entity';
import { RevenueForecastScenario } from './entities/revenue-forecast-scenario.entity';
import { RevenueForecastController } from './revenue-forecasting.controller';
import { RevenueForecastService } from './revenue-forecasting.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([RevenueForecast, RevenueForecastScenario]),
  ],
  controllers: [RevenueForecastController],
  providers: [RevenueForecastService],
  exports: [RevenueForecastService],
})
export class RevenueForecastingModule {}
