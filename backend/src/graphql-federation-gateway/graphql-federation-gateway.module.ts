import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';

import { FederationGatewayService } from './services/federation-gateway.service';
import { FederationGatewayController } from './controllers/federation-gateway.controller';

import {
  FederationGatewayEntity,
  SubgraphEntity,
  FederationPolicyEntity,
  GatewayMetricsEntity,
} from './entities/federation-gateway.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      FederationGatewayEntity,
      SubgraphEntity,
      FederationPolicyEntity,
      GatewayMetricsEntity,
    ]),
    EventEmitterModule.forRoot(),
    HttpModule,
    ConfigModule,
    AuditModule,
    NotificationsModule,
  ],
  controllers: [FederationGatewayController],
  providers: [FederationGatewayService],
  exports: [
    FederationGatewayService,
    TypeOrmModule,
  ],
})
export class GraphQLFederationGatewayModule {}