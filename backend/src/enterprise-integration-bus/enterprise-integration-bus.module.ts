import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EnterpriseIntegrationBusController } from './controllers/enterprise-integration-bus.controller';
import { EnterpriseIntegrationBusService } from './enterprise-integration-bus.service';
import { IntegrationEndpoint } from './entities/integration-endpoint.entity';
import { IntegrationConnection } from './entities/integration-connection.entity';
import { IntegrationEvent } from './entities/integration-event.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IntegrationEndpoint,
      IntegrationConnection,
      IntegrationEvent,
    ]),
  ],
  controllers: [EnterpriseIntegrationBusController],
  providers: [EnterpriseIntegrationBusService],
  exports: [EnterpriseIntegrationBusService],
})
export class EnterpriseIntegrationBusModule {}