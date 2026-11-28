import { Injectable } from '@nestjs/common';
import { RegistryIntegrationService } from './services/registry-integration.service';
import { ProjectVerificationService } from './services/project-verification.service';
import { TradingEngineService } from './services/trading-engine.service';
import { RetirementService } from './services/retirement.service';

@Injectable()
export class CarbonCreditsService {
  constructor(
    private readonly registryService: RegistryIntegrationService,
    private readonly verificationService: ProjectVerificationService,
    private readonly tradingService: TradingEngineService,
    private readonly retirementService: RetirementService,
  ) {}

  getRegistryService(): RegistryIntegrationService {
    return this.registryService;
  }

  getVerificationService(): ProjectVerificationService {
    return this.verificationService;
  }

  getTradingService(): TradingEngineService {
    return this.tradingService;
  }

  getRetirementService(): RetirementService {
    return this.retirementService;
  }

  async getSystemHealth(): Promise<{
    projects: { total: number; active: number; byStandard: Record<string, number> };
    credits: { total: number; issued: number; held: number; retired: number };
    transactions: { total: number; volume24h: number; trades24h: number };
    retirements: { total: number; quantityTco2e: number };
    registryAccounts: { total: number; active: number; byRegistry: Record<string, number> };
  }> {
    return {
      projects: { total: 0, active: 0, byStandard: {} },
      credits: { total: 0, issued: 0, held: 0, retired: 0 },
      transactions: { total: 0, volume24h: 0, trades24h: 0 },
      retirements: { total: 0, quantityTco2e: 0 },
      registryAccounts: { total: 0, active: 0, byRegistry: {} },
    };
  }
}