import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import { CrossModuleIntelligenceService } from './services/cross-module-intelligence.service';
import { CrossModuleIntelligenceController } from './controllers/cross-module-intelligence.controller';

import {
  CrossModuleSignal,
} from './entities/cross-module-signal.entity';

import {
  SignalCorrelation,
} from './entities/signal-correlation.entity';

import {
  CrossModuleInsight,
  InsightAction,
} from './entities/cross-module-insight.entity';

import {
  KnowledgeGraphNode,
  KnowledgeGraphEdge,
  KnowledgeGraphCommunity,
  GraphTraversalPath,
} from './entities/knowledge-graph.entity';

import {
  PredictiveModel,
  ModelTrainingRun,
  ModelPrediction,
  PredictionScenario,
  OptimizationJob,
} from './entities/predictive-intelligence.entity';

import {
  AutonomousAgent,
  AgentExecution,
  AgentChain,
  AgentLearningEvent,
} from './entities/autonomous-agent.entity';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { UtilsModule } from '../utils/utils.module';
import { AiIntelligenceModule } from '../ai-intelligence/ai-intelligence.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { RiskModule } from '../risk/risk.module';
import { ForecastingModule } from '../forecasting/forecasting.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { QualityModule } from '../quality/quality.module';
import { FinancialManagementModule } from '../financial-management/financial-management.module';
import { AnalyticsModule } from '../analytics/analytics.module';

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
      PredictiveModel,
      ModelTrainingRun,
      ModelPrediction,
      PredictionScenario,
      OptimizationJob,
      AutonomousAgent,
      AgentExecution,
      AgentChain,
      AgentLearningEvent,
      Organization,
      User,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => UtilsModule),
    forwardRef(() => AiIntelligenceModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => RiskModule),
    forwardRef(() => ForecastingModule),
    forwardRef(() => InventoryModule),
    forwardRef(() => ProcurementModule),
    forwardRef(() => QualityModule),
    forwardRef(() => FinancialManagementModule),
    forwardRef(() => AnalyticsModule),
  ],
  controllers: [CrossModuleIntelligenceController],
  providers: [CrossModuleIntelligenceService],
  exports: [
    CrossModuleIntelligenceService,
    TypeOrmModule,
  ],
})
export class CrossModuleIntelligenceModule {}