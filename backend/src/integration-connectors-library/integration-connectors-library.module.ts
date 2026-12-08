import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { HttpModule } from '@nestjs/axios';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

import {
  Connector,
  ConnectorVersion,
  ConnectorTemplate,
  ConnectorExecution,
  ConnectorExecutionStep,
  ConnectorCredential,
  CredentialRotationHistory,
  ConnectorMarketplaceListing,
  ConnectorInstallation,
  ConnectorReview,
} from './entities';

import { IntegrationConnectorsLibraryService } from './services/integration-connectors-library.service';
import { IntegrationConnectorsLibraryController } from './controllers/integration-connectors-library.controller';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    HttpModule.register({ timeout: 30000, maxRedirects: 0 }),
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      Connector,
      ConnectorVersion,
      ConnectorTemplate,
      ConnectorExecution,
      ConnectorExecutionStep,
      ConnectorCredential,
      CredentialRotationHistory,
      ConnectorMarketplaceListing,
      ConnectorInstallation,
      ConnectorReview,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [IntegrationConnectorsLibraryController],
  providers: [IntegrationConnectorsLibraryService],
  exports: [IntegrationConnectorsLibraryService],
})
export class IntegrationConnectorsLibraryModule {}