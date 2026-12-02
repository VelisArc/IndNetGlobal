import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import { AdvancedRiskAnalyticsService } from './advanced-risk-analytics.service';
import { IntegrationEndpoint } from '../enterprise-integration-bus/entities/integration-endpoint.entity';
import { IntegrationConnection } from '../enterprise-integration-bus/entities/integration-connection.entity';
import { IntegrationEvent } from '../enterprise-integration-bus/entities/integration-event.entity';
import { RiskRadarService } from '../risk-radar/risk-radar.service';
import { RiskRadarRisk } from '../risk-radar/entities/risk.entity';
import { IntelligenceInsight } from '../ai-decision-intelligence/entities/intelligence-insight.entity';
import { RiskRadarModule } from '../risk-radar/risk-radar.module';
import { EnterpriseIntegrationBusModule } from '../enterprise-integration-bus/enterprise-integration-bus.module';
import { AiDecisionIntelligenceModule } from '../ai-decision-intelligence/ai-decision-intelligence.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RiskRadarRisk,
      IntegrationEvent,
      IntelligenceInsight,
    ]),
    forwardRef(() => RiskRadarModule),
    forwardRef(() => EnterpriseIntegrationBusModule),
    forwardRef(() => AiDecisionIntelligenceModule),
  ],
  providers: [AdvancedRiskAnalyticsService],
  exports: [AdvancedRiskAnalyticsService],
})
export class AdvancedRiskAnalyticsModule {}