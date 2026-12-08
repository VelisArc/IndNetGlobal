import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RevenueForecastingController } from './revenue-forecasting.controller';
import { RevenueForecastService } from './revenue-forecasting.service';
import { RevenueForecast } from './entities/revenue-forecast.entity';
import { RevenueForecastScenario } from './entities/revenue-forecast-scenario.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RevenueForecast,
      RevenueForecastScenario,
    ]),
  ],
  controllers: [RevenueForecastingController],
  providers: [RevenueForecastService],
  exports: [RevenueForecastService],
})
export class RevenueForecastingModule {}