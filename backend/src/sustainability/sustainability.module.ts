import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiIntelligenceModule } from '../ai-intelligence/ai-intelligence.module';
import {
  EmissionRecord,
  EmissionFactor,
  SustainabilityTarget,
  SustainabilityReport,
  SupplierSustainabilityAssessment,
  ProductSustainability,
  SustainabilityInitiative,
  SustainabilityAnalytics,
} from './entities/sustainability.entity';
import { SustainabilityController } from './sustainability.controller';
import { SustainabilityService } from './sustainability.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      EmissionRecord,
      EmissionFactor,
      SustainabilityTarget,
      SustainabilityReport,
      SupplierSustainabilityAssessment,
      ProductSustainability,
      SustainabilityInitiative,
      SustainabilityAnalytics,
      Organization,
      User,
      SupplierProfile,
      Product,
      PurchaseOrder,
      Shipment,
    ]),
    AuditModule,
    NotificationsModule,
    AiIntelligenceModule,
  ],
  controllers: [SustainabilityController],
  providers: [SustainabilityService],
  exports: [SustainabilityService],
})
export class SustainabilityModule {}
