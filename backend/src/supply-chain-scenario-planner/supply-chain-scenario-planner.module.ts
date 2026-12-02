import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { ScenarioPlannerService } from './services/scenario-planner.service';
import { ScenarioPlannerController } from './controllers/scenario-planner.controller';

import {
  SupplyChainScenario,
  ScenarioRun,
  ScenarioComparison,
  ScenarioTemplate,
  WhatIfAnalysis,
} from './entities/scenario.entity';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { RiskModule } from '../risk/risk.module';
import { ForecastingModule } from '../forecasting/forecasting.module';
import { CrossModuleIntelligenceModule } from '../cross-module-intelligence/cross-module-intelligence.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplyChainScenario,
      ScenarioRun,
      ScenarioComparison,
      ScenarioTemplate,
      WhatIfAnalysis,
      Organization,
      User,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => InventoryModule),
    forwardRef(() => ProcurementModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => RiskModule),
    forwardRef(() => ForecastingModule),
    forwardRef(() => CrossModuleIntelligenceModule),
  ],
  controllers: [ScenarioPlannerController],
  providers: [ScenarioPlannerService],
  exports: [
    ScenarioPlannerService,
    TypeOrmModule,
  ],
})
export class SupplyChainScenarioPlannerModule {}