import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { HttpModule } from '@nestjs/axios';

import { IntegrationMarketplaceService } from './services/integration-marketplace.service';
import { IntegrationMarketplaceController } from './controllers/integration-marketplace.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { IntegrationConnectorsModule } from '../integration-connectors/module';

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
    HttpModule,
    NotificationsModule,
    forwardRef(() => IntegrationConnectorsModule),
  ],
  controllers: [IntegrationMarketplaceController],
  providers: [IntegrationMarketplaceService],
  exports: [IntegrationMarketplaceService],
})
export class IntegrationMarketplaceModule {}