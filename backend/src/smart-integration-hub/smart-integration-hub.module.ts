import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IntegrationHubService } from './integration-hub.service';
import { IntegrationHubController } from './integration-hub.controller';
import { IntegrationConnector } from './entities/integration-connector.entity';
import { IntegrationInstance } from './entities/integration-instance.entity';
import { IntegrationSync } from './entities/integration-sync.entity';
import { IntegrationMapping } from './entities/integration-mapping.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IntegrationConnector,
      IntegrationInstance,
      IntegrationSync,
      IntegrationMapping,
    ]),
  ],
  controllers: [IntegrationHubController],
  providers: [IntegrationHubService],
  exports: [IntegrationHubService],
})
export class SmartIntegrationHubModule {}
