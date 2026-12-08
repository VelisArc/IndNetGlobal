import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { CrossModuleIntelligenceService } from './services/cross-module-intelligence.service';
import { CrossModuleGraphService } from './services/cross-module-graph.service';
import { CrossModuleIntelligenceController } from './controllers/cross-module-intelligence.controller';
import { PrivateCrossModuleIntelligenceController } from './controllers/private-cross-module-intelligence.controller';

import {
  CrossModuleSignal,
  SignalCorrelation,
  CrossModuleInsight,
  InsightAction,
  KnowledgeGraphNode,
  KnowledgeGraphEdge,
  KnowledgeGraphCommunity,
  GraphTraversalPath,
} from './entities';

import { AiAgentMarketplaceModule } from '../ai-agent-marketplace/ai-agent-marketplace.module';
import { AIAgentSwarmModule } from '../ai-agent-swarm/ai-agent-swarm.module';
import { AdvancedAnalyticsDashboardModule } from '../advanced-analytics-dashboard/advanced-analytics-dashboard.module';
import { QuantumOptimizationModule } from '../quantum-optimization/quantum-optimization.module';
import { AiAgentOrchestrationModule } from '../ai-agent-orchestration/ai-agent-orchestration.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CrossModuleSignal,
      SignalCorrelation,
      CrossModuleInsight,
      InsightAction,
      KnowledgeGraphNode,
      KnowledgeGraphEdge,
      KnowledgeGraphCommunity,
      GraphTraversalPath,
    ]),
    forwardRef(() => AiAgentMarketplaceModule),
    forwardRef(() => AIAgentSwarmModule),
    forwardRef(() => AdvancedAnalyticsDashboardModule),
    forwardRef(() => QuantumOptimizationModule),
    forwardRef(() => AiAgentOrchestrationModule),
    AuthModule,
  ],
  controllers: [
    CrossModuleIntelligenceController,
    PrivateCrossModuleIntelligenceController,
  ],
  providers: [CrossModuleIntelligenceService, CrossModuleGraphService],
  exports: [CrossModuleIntelligenceService, CrossModuleGraphService],
})
export class CrossModuleIntelligenceModule {}
