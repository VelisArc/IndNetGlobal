import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CarbonScienceTargetsController } from './carbon-science-targets.controller';
import { CarbonScienceTargetsService } from './carbon-science-targets.service';
import { CarbonEmission } from './entities/carbon-emission.entity';
import { EmissionFactor } from './entities/emission-factor.entity';
import { Scope3SupplierEmission } from './entities/scope3-supplier-emission.entity';
import { ScienceBasedTarget } from './entities/science-based-target.entity';
import { ReductionPathway } from './entities/reduction-pathway.entity';
import { OffsetProject } from './entities/offset-project.entity';
import { AuditModule } from '../audit/audit.module';
import { EnterpriseIntegrationBusModule } from '../enterprise-integration-bus/enterprise-integration-bus.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CarbonEmission,
      EmissionFactor,
      Scope3SupplierEmission,
      ScienceBasedTarget,
      ReductionPathway,
      OffsetProject,
    ]),
    AuditModule,
    EnterpriseIntegrationBusModule,
  ],
  controllers: [CarbonScienceTargetsController],
  providers: [CarbonScienceTargetsService],
  exports: [CarbonScienceTargetsService],
})
export class CarbonScienceTargetsModule {}
