import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EnterpriseIntegrationBusController as IntegrationAdminController } from './controllers/enterprise-integration-bus.controller';
import { EnterpriseIntegrationBusController as MessageBusController } from './enterprise-integration-bus.controller';
import { EnterpriseIntegrationBusService } from './enterprise-integration-bus.service';
import { IntegrationEndpoint } from './entities/integration-endpoint.entity';
import { IntegrationConnection } from './entities/integration-connection.entity';
import { IntegrationEvent } from './entities/integration-event.entity';
import { MessageReplay } from './entities/message-replay.entity';
import { IntegrationMessage } from './entities/integration-message.entity';
import { MessageSchema } from './entities/message-schema.entity';
import { RoutingRule } from './entities/routing-rule.entity';
import { Transformation } from './entities/transformation.entity';
import { DeadLetter } from './entities/dead-letter.entity';
import { EibBridge } from './eib-bridge.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IntegrationEndpoint,
      IntegrationConnection,
      IntegrationEvent,
      MessageReplay,
      IntegrationMessage,
      MessageSchema,
      RoutingRule,
      Transformation,
      DeadLetter,
    ]),
  ],
  controllers: [IntegrationAdminController, MessageBusController],
  providers: [EnterpriseIntegrationBusService, EibBridge],
  exports: [EnterpriseIntegrationBusService],
})
export class EnterpriseIntegrationBusModule {}
