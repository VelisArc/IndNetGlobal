import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

import { AiProcurementIntelligenceService } from './ai-procurement-intelligence.service';
import { AiProcurementIntelligenceController } from './ai-procurement-intelligence.controller';
import { SpendAnalysisEngine } from './engines/spend-analysis.engine';
import { SupplierRecommendationEngine } from './engines/supplier-recommendation.engine';
import { CategoryStrategyEngine } from './engines/category-strategy.engine';
import { SavingsIdentificationEngine } from './engines/savings-identification.engine';
import { ProcurementBenchmarkEngine } from './engines/procurement-benchmark.engine';
import { ContractIntelligenceEngine } from './engines/contract-intelligence.engine';
import { DemandSensingEngine } from './engines/demand-sensing.engine';
import { SpendForecastingEngine } from './engines/spend-forecasting.engine';
import { SupplierRiskScoringEngine } from './engines/supplier-risk-scoring.engine';
import { PriceOptimizationEngine } from './engines/price-optimization.engine';
import { NegotiationAdvisorEngine } from './engines/negotiation-advisor.engine';

import {
  SpendAnalysis,
  SpendCategory,
  SpendTrend,
  SavingsOpportunity,
  SupplierRecommendation,
  CategoryStrategy,
  ProcurementBenchmark,
  ContractAnalysis,
  ContractClause,
  ContractRisk,
  DemandSignal,
  SpendForecast,
  SupplierRiskScore,
  PriceOptimization,
  NegotiationStrategy,
  ProcurementInsight,
  MarketIntelligence,
  CategoryTaxonomy,
} from './entities';

import { CatalogModule } from '../catalog/catalog.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import { ContractsModule } from '../contracts/contracts.module';
import { InventoryModule } from '../inventory/inventory.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { AiIntelligenceModule } from '../ai-intelligence/ai-intelligence.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { TaxInvoice } from '../compliance/entities/tax-invoice.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { QualityInspection } from '../quality/entities/quality-inspection.entity';
import { Dispute } from '../dispute/entities/dispute.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SpendAnalysis,
      SpendCategory,
      SpendTrend,
      SavingsOpportunity,
      SupplierRecommendation,
      CategoryStrategy,
      ProcurementBenchmark,
      ContractAnalysis,
      ContractClause,
      ContractRisk,
      DemandSignal,
      SpendForecast,
      SupplierRiskScore,
      PriceOptimization,
      NegotiationStrategy,
      ProcurementInsight,
      MarketIntelligence,
      CategoryTaxonomy,
      OrderItem,
      TaxInvoice,
      Shipment,
      QualityInspection,
      Dispute,
    ]),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    forwardRef(() => CatalogModule),
    forwardRef(() => ProcurementModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => SpendAnalyticsModule),
    forwardRef(() => ContractsModule),
    forwardRef(() => InventoryModule),
    forwardRef(() => AnalyticsModule),
    forwardRef(() => AiIntelligenceModule),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [AiProcurementIntelligenceController],
  providers: [
    AiProcurementIntelligenceService,
    SpendAnalysisEngine,
    SupplierRecommendationEngine,
    CategoryStrategyEngine,
    SavingsIdentificationEngine,
    ProcurementBenchmarkEngine,
    ContractIntelligenceEngine,
    DemandSensingEngine,
    SpendForecastingEngine,
    SupplierRiskScoringEngine,
    PriceOptimizationEngine,
    NegotiationAdvisorEngine,
  ],
  exports: [
    AiProcurementIntelligenceService,
    SpendAnalysisEngine,
    SupplierRecommendationEngine,
    CategoryStrategyEngine,
    SavingsIdentificationEngine,
    ProcurementBenchmarkEngine,
    ContractIntelligenceEngine,
    DemandSensingEngine,
    SpendForecastingEngine,
    SupplierRiskScoringEngine,
    PriceOptimizationEngine,
    NegotiationAdvisorEngine,
  ],
})
export class AiProcurementIntelligenceModule {}