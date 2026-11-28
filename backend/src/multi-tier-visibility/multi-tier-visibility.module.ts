import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  SupplyChainNode,
  SupplyChainLink,
  SupplyChainEvent,
  SupplyChainMap,
  RiskAssessment,
  ScenarioPlan,
  MultiTierKPI,
} from './entities/multi-tier-visibility.entity';
import { MultiTierVisibilityService } from './services/multi-tier-visibility.service';
import { MultiTierVisibilityController } from './controllers/multi-tier-visibility.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { CatalogModule } from '../catalog/catalog.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplyChainNode,
      SupplyChainLink,
      SupplyChainEvent,
      SupplyChainMap,
      RiskAssessment,
      ScenarioPlan,
      MultiTierKPI,
    ]),
    AuditModule,
    NotificationsModule,
    AuthModule,
    IamModule,
    CatalogModule,
  ],
  controllers: [MultiTierVisibilityController],
  providers: [MultiTierVisibilityService],
  exports: [MultiTierVisibilityService],
})
export class MultiTierVisibilityModule {}