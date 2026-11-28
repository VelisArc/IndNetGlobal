import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CarbonCreditsService } from './carbon-credits.service';
import { CarbonCreditsController } from './carbon-credits.controller';
import { RegistryIntegrationService } from './services/registry-integration.service';
import { ProjectVerificationService } from './services/project-verification.service';
import { TradingEngineService } from './services/trading-engine.service';
import { RetirementService } from './services/retirement.service';
import { CarbonProjectEntity } from './entities/carbon-project.entity';
import { CarbonCreditEntity } from './entities/carbon-credit.entity';
import { CarbonTransactionEntity } from './entities/carbon-transaction.entity';
import { RegistryAccountEntity } from './entities/registry-account.entity';
import { VerificationEntity } from './entities/verification.entity';
import { RetirementEntity } from './entities/retirement.entity';

@Module({
  imports: [TypeOrmModule.forFeature([
    CarbonProjectEntity,
    CarbonCreditEntity,
    CarbonTransactionEntity,
    RegistryAccountEntity,
    VerificationEntity,
    RetirementEntity,
  ])],
  controllers: [CarbonCreditsController],
  providers: [
    CarbonCreditsService,
    RegistryIntegrationService,
    ProjectVerificationService,
    TradingEngineService,
    RetirementService,
  ],
  exports: [CarbonCreditsService, RegistryIntegrationService, ProjectVerificationService, TradingEngineService, RetirementService],
})
export class CarbonCreditsModule {}
