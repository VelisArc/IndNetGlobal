import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { Product } from '../catalog/entities/product.entity';
import { InboundPlan } from '../inbound/entities/inbound.entity';
import { Blueprint } from '../procurement/entities/blueprint.entity';
import { BlueprintItem } from '../procurement/entities/blueprint-item.entity';
import { ProductionComponentIssue } from './entities/production-component-issue.entity';
import { ProductionMrpRun } from './entities/production-mrp-run.entity';
import { ProductionWorkOrder } from './entities/production-work-order.entity';
import { ProductionController } from './production.controller';
import { ProductionService } from './production.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      ProductionWorkOrder,
      ProductionComponentIssue,
      ProductionMrpRun,
      Blueprint,
      BlueprintItem,
      Product,
      InboundPlan,
    ]),
  ],
  controllers: [ProductionController],
  providers: [ProductionService],
  exports: [ProductionService],
})
export class ProductionModule {}