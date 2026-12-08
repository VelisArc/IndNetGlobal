import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { ApiCompositionService } from './services/api-composition.service';
import { ApiCompositionController } from './controllers/api-composition.controller';

import {
  ApiSubgraph,
  ApiComposition,
  CompositionSubgraph,
  ApiGateway,
  GatewayPolicy,
  GatewayRoute,
  SchemaChange,
  ApiMeshAnalytics,
  ApiDocumentation,
} from './entities/api-composition.entity';

import { Organization, User } from '../iam/entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApiSubgraph,
      ApiComposition,
      CompositionSubgraph,
      ApiGateway,
      GatewayPolicy,
      GatewayRoute,
      SchemaChange,
      ApiMeshAnalytics,
      ApiDocumentation,
      Organization,
      User,
    ]),
    EventEmitterModule.forRoot(),
    NotificationsModule,
    AuthModule,
  ],
  controllers: [ApiCompositionController],
  providers: [ApiCompositionService],
  exports: [ApiCompositionService],
})
export class ApiCompositionModule {}