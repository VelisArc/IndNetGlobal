import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EnterpriseIntegrationBusController } from './enterprise-integration-bus.controller';
import { EnterpriseIntegrationBusService } from './enterprise-integration-bus.service';
import { EibBridge } from './eib-bridge.service';
import { IntegrationMessage } from './entities/integration-message.entity';
import { MessageSchema } from './entities/message-schema.entity';
import { RoutingRule } from './entities/routing-rule.entity';
import { Transformation } from './entities/transformation.entity';
import { DeadLetter } from './entities/dead-letter.entity';
import { MessageReplay } from './entities/message-replay.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { EventsModule } from '../events/domain-events.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IntegrationMessage,
      MessageSchema,
      RoutingRule,
      Transformation,
      DeadLetter,
      MessageReplay,
    ]),
    AuditModule,
    NotificationsModule,
    EventsModule,
  ],
  controllers: [EnterpriseIntegrationBusController],
  providers: [EnterpriseIntegrationBusService, EibBridge],
  exports: [EnterpriseIntegrationBusService, EibBridge],
})
export class EnterpriseIntegrationBusModule {}
