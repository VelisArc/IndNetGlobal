import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import { IntegrationMarketplaceService } from './services/integration-marketplace.service';
import { IntegrationMarketplaceController } from './controllers/integration-marketplace.controller';

import {
  IntegrationConnector,
  IntegrationConnectorVersion,
  IntegrationConnectorReview,
  IntegrationConnectorInstallation,
  IntegrationFlow,
  IntegrationFlowExecution,
  IntegrationMarketplaceTemplate,
} from './entities/integration-marketplace.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IntegrationConnector,
      IntegrationConnectorVersion,
      IntegrationConnectorReview,
      IntegrationConnectorInstallation,
      IntegrationFlow,
      IntegrationFlowExecution,
      IntegrationMarketplaceTemplate,
    ]),
    ScheduleModule.forRoot(),
  ],
  controllers: [IntegrationMarketplaceController],
  providers: [IntegrationMarketplaceService],
  exports: [IntegrationMarketplaceService],
})
export class IntegrationMarketplaceModule {}