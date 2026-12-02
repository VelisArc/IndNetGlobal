import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import { AiProcurementNegotiationService } from './ai-procurement-negotiation.service';
import { AiProcurementNegotiationController } from './ai-procurement-negotiation.controller';
import { NegotiationStrategyEngine } from './engines/negotiation-strategy.engine';
import { SupplierBehaviorAnalyzer } from './engines/supplier-behavior.analyzer';
import { PriceOptimizationEngine } from './engines/price-optimization.engine';
import { ContractTermsOptimizer } from './engines/contract-terms.optimizer';
import { NegotiationSessionManager } from './services/negotiation-session.manager';
import { NegotiationMessageProcessor } from './services/negotiation-message.processor';
import { CounterOfferGenerator } from './services/counter-offer.generator';

import { NegotiationSession } from './entities/negotiation-session.entity';
import { NegotiationMessage } from './entities/negotiation-message.entity';
import { NegotiationStrategy } from './entities/negotiation-strategy.entity';
import { SupplierNegotiationProfile } from './entities/supplier-negotiation-profile.entity';
import { NegotiationTemplate } from './entities/negotiation-template.entity';
import { NegotiationOutcome } from './entities/negotiation-outcome.entity';
import { PriceBenchmark } from './entities/price-benchmark.entity';
import { NegotiationRule } from './entities/negotiation-rule.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { QualityNcr } from '../quality/entities/quality-ncr.entity';
import { Product } from '../catalog/entities/product.entity';
import { Contract } from '../contracts/entities/contract.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { UtilsModule } from '../utils/utils.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      NegotiationSession,
      NegotiationMessage,
      NegotiationStrategy,
      SupplierNegotiationProfile,
      NegotiationTemplate,
      NegotiationOutcome,
      PriceBenchmark,
      NegotiationRule,
      OrderItem,
      QualityNcr,
      Product,
      Contract,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => ProcurementModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => UtilsModule),
  ],
  controllers: [AiProcurementNegotiationController],
  providers: [
    AiProcurementNegotiationService,
    NegotiationStrategyEngine,
    SupplierBehaviorAnalyzer,
    PriceOptimizationEngine,
    ContractTermsOptimizer,
    NegotiationSessionManager,
    NegotiationMessageProcessor,
    CounterOfferGenerator,
  ],
  exports: [
    AiProcurementNegotiationService,
    NegotiationStrategyEngine,
    SupplierBehaviorAnalyzer,
    PriceOptimizationEngine,
    ContractTermsOptimizer,
    NegotiationSessionManager,
    NegotiationMessageProcessor,
    CounterOfferGenerator,
  ],
})
export class AiProcurementNegotiationModule {}