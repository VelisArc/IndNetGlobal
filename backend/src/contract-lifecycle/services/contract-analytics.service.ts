import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  ContractEntity,
  ContractType,
  ContractStatus,
  ContractCategory,
} from '../entities/contract.entity';
import {
  ContractTemplateEntity,
} from '../entities/contract-template.entity';
import {
  ContractClauseEntity,
} from '../entities/contract-clause.entity';
import {
  ContractObligationEntity,
} from '../entities/contract-obligation.entity';

export interface ContractPortfolioAnalytics {
  organizationId: string;
  generatedAt: Date;
  period: { from: Date; to: Date };
  summary: {
    totalContracts: number;
    activeContracts: number;
    expiringSoon: number; // within 90 days
    totalValue: number;
    annualizedValue: number;
    avgContractValue: number;
    byStatus: Record<ContractStatus, number>;
    byType: Record<ContractType, number>;
    byCategory: Record<ContractCategory, number>;
  };
  financials: {
    totalCommitted: number;
    totalInvoiced: number;
    totalPaid: number;
    totalOutstanding: number;
    totalAccruedPenalties: number;
    byCurrency: Record<string, { committed: number; paid: number; outstanding: number }>;
    cashFlowForecast: Array<{ month: string; expectedInflow: number; expectedOutflow: number }>;
  };
  performance: {
    avgSLACompliance: number;
    avgKPIOnTrackRate: number;
    avgMilestoneOnTimeRate: number;
    contractsAtRisk: number;
    byRiskLevel: Record<string, number>;
  };
  obligations: {
    totalObligations: number;
    completedObligations: number;
    overdueObligations: number;
    upcomingObligations: number; // next 30 days
    completionRate: number;
  };
  renewals: {
    renewalsDue: number; // next 90 days
    renewedContracts: number;
    lostContracts: number;
    renewalRate: number;
    avgRenewalValueChange: number;
  };
  counterparties: {
    uniqueCounterparties: number;
    topCounterpartiesByValue: Array<{ id: string; name: string; contractCount: number; totalValue: number }>;
    concentrationRisk: number; // Herfindahl index
  };
  templates: {
    mostUsedTemplates: Array<{ templateId: string; name: string; usageCount: number }>;
    templateUtilization: number;
  };
  cycleTimes: {
    avgNegotiationDays: number;
    avgApprovalDays: number;
    avgExecutionDays: number;
    byType: Record<ContractType, { negotiation: number; approval: number; execution: number }>;
  };
}

export interface ContractRiskAnalytics {
  contractId: string;
  riskScore: number; // 0-100
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  riskFactors: Array<{
    factor: string;
    category: 'financial' | 'legal' | 'operational' | 'counterparty' | 'performance' | 'compliance';
    score: number; // 0-100
    weight: number;
    description: string;
    trend: 'improving' | 'stable' | 'worsening';
    dataPoints: Array<{ date: Date; value: number }>;
  }>;
  scenarios: Array<{
    name: string;
    probability: number;
    impact: number; // financial
    description: string;
  }>;
  mitigationStatus: {
    totalMitigations: number;
    implemented: number;
    inProgress: number;
    notStarted: number;
  };
  earlyWarnings: Array<{
    indicator: string;
    currentValue: number;
    threshold: number;
    severity: 'info' | 'warning' | 'critical';
    message: string;
  }>;
}

export interface CounterpartyAnalytics {
  counterpartyId: string;
  name: string;
  contractCount: number;
  totalValue: number;
  activeContracts: number;
  riskScore: number;
  paymentBehavior: {
    avgPaymentDays: number;
    onTimeRate: number;
    disputesCount: number;
  };
  performance: {
    slaCompliance: number;
    qualityScore: number;
    deliveryOnTime: number;
  };
  relationship: {
    yearsActive: number;
    contractGrowthRate: number;
    shareOfWallet: number;
    strategicImportance: 'low' | 'medium' | 'high' | 'critical';
  };
  riskFactors: Array<{
    factor: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    description: string;
  }>;
  recommendations: string[];
}

export interface ClauseAnalytics {
  clauseType: string;
  usageCount: number;
  negotiationFrequency: number;
  avgNegotiationRounds: number;
  standardAdoptionRate: number;
  commonModifications: Array<{
    modification: string;
    frequency: number;
    typicalCounterpartyPosition: string;
  }>;
  riskProfile: {
    litigationRate: number;
    disputeRate: number;
    avgSettlementValue: number;
  };
  benchmarking: {
    industryStandard: string;
    deviationFromStandard: number;
  };
}

@Injectable()
export class ContractAnalyticsService {
  private readonly logger = new Logger(ContractAnalyticsService.name);

  constructor(
    @InjectRepository(ContractEntity)
    private readonly contractRepo: Repository<ContractEntity>,
    @InjectRepository(ContractTemplateEntity)
    private readonly templateRepo: Repository<ContractTemplateEntity>,
    @InjectRepository(ContractClauseEntity)
    private readonly clauseRepo: Repository<ContractClauseEntity>,
    @InjectRepository(ContractObligationEntity)
    private readonly obligationRepo: Repository<ContractObligationEntity>,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getPortfolioAnalytics(
    organizationId: string,
    period?: { from: Date; to: Date },
  ): Promise<ContractPortfolioAnalytics> {
    const to = period?.to || new Date();
    const from = period?.from || new Date(to.getTime() - 365 * 86400000);

    const contracts = await this.contractRepo.find({
      where: { organizationId },
    });

    const periodContracts = contracts.filter(c =>
      c.createdAt >= from && c.createdAt <= to
    );

    const activeContracts = contracts.filter(c => c.status === 'active');
    const expiringSoon = activeContracts.filter(c => {
      const expDate = c.terms?.expirationDate ? new Date(c.terms.expirationDate) : null;
      return expDate && expDate <= new Date(Date.now() + 90 * 86400000);
    });

    // Calculate summary
    const totalValue = contracts.reduce((sum, c) => sum + (c.financials?.totalValue || 0), 0);
    const annualizedValue = activeContracts.reduce((sum, c) => sum + (c.financials?.annualValue || 0), 0);

    // By status
    const byStatus: Record<string, number> = {};
    for (const c of contracts) {
      byStatus[c.status] = (byStatus[c.status] || 0) + 1;
    }

    // By type
    const byType: Record<string, number> = {};
    for (const c of contracts) {
      byType[c.type] = (byType[c.type] || 0) + 1;
    }

    // By category
    const byCategory: Record<string, number> = {};
    for (const c of contracts) {
      byCategory[c.category] = (byCategory[c.category] || 0) + 1;
    }

    // Financials
    const financials = this.calculateFinancialAnalytics(contracts);

    // Performance
    const performance = this.calculatePerformanceAnalytics(activeContracts);

    // Obligations
    const obligations = await this.calculateObligationAnalytics(organizationId);

    // Renewals
    const renewals = this.calculateRenewalAnalytics(activeContracts);

    // Counterparties
    const counterparties = this.calculateCounterpartyAnalytics(contracts);

    // Templates
    const templates = await this.calculateTemplateAnalytics(organizationId);

    // Cycle times
    const cycleTimes = this.calculateCycleTimeAnalytics(contracts);

    return {
      organizationId,
      generatedAt: new Date(),
      period: { from, to },
      summary: {
        totalContracts: contracts.length,
        activeContracts: activeContracts.length,
        expiringSoon: expiringSoon.length,
        totalValue,
        annualizedValue,
        avgContractValue: contracts.length > 0 ? totalValue / contracts.length : 0,
        byStatus: byStatus as any,
        byType: byType as any,
        byCategory: byCategory as any,
      },
      financials,
      performance,
      obligations,
      renewals,
      counterparties,
      templates,
      cycleTimes,
    };
  }

  private calculateFinancialAnalytics(contracts: ContractEntity[]): ContractPortfolioAnalytics['financials'] {
    const byCurrency: Record<string, { committed: number; paid: number; outstanding: number }> = {};
    let totalCommitted = 0;
    let totalInvoiced = 0;
    let totalPaid = 0;
    let totalOutstanding = 0;
    let totalAccruedPenalties = 0;

    for (const contract of contracts) {
      const currency = contract.financials?.currency || 'USD';
      const value = contract.financials?.totalValue || 0;

      if (!byCurrency[currency]) {
        byCurrency[currency] = { committed: 0, paid: 0, outstanding: 0 };
      }
      byCurrency[currency].committed += value;
      totalCommitted += value;

      // Process billing schedule
      for (const billing of contract.financials?.billingSchedule || []) {
        if (billing.status === 'paid') {
          byCurrency[currency].paid += billing.amount;
          totalInvoiced += billing.amount;
          totalPaid += billing.amount;
        } else if (billing.status === 'invoiced' || billing.status === 'overdue') {
          totalInvoiced += billing.amount;
          byCurrency[currency].outstanding += billing.amount;
          totalOutstanding += billing.amount;
        }
      }

      // Penalties
      const penalties = contract.performance?.slas
        ?.filter(s => s.status === 'breached')
        .reduce((sum, s) => sum + s.penalty, 0) || 0;
      totalAccruedPenalties += penalties;
    }

    // Cash flow forecast (simplified - next 12 months)
    const cashFlowForecast = [];
    for (let i = 0; i < 12; i++) {
      const month = new Date();
      month.setMonth(month.getMonth() + i);
      cashFlowForecast.push({
        month: month.toISOString().substring(0, 7),
        expectedInflow: 0, // Would calculate from payment schedules
        expectedOutflow: 0, // Would calculate from obligations
      });
    }

    return {
      totalCommitted,
      totalInvoiced,
      totalPaid,
      totalOutstanding,
      totalAccruedPenalties,
      byCurrency,
      cashFlowForecast,
    };
  }

  private calculatePerformanceAnalytics(activeContracts: ContractEntity[]): ContractPortfolioAnalytics['performance'] {
    let totalSLACompliance = 0;
    let totalKPIOnTrack = 0;
    let totalMilestoneOnTime = 0;
    let contractsAtRisk = 0;
    const byRiskLevel: Record<string, number> = { low: 0, medium: 0, high: 0, critical: 0 };
    let slacount = 0;
    let kpicount = 0;
    let msCount = 0;

    for (const contract of activeContracts) {
      // SLA
      const slas = contract.performance?.slas || [];
      if (slas.length > 0) {
        const met = slas.filter(s => s.status === 'met').length;
        totalSLACompliance += met / slas.length;
        slacount++;
      }

      // KPIs
      const kpis = contract.performance?.kpis || [];
      if (kpis.length > 0) {
        const onTrack = kpis.filter(k => k.status === 'on_track').length;
        totalKPIOnTrack += onTrack / kpis.length;
        kpicount++;
      }

      // Milestones
      const milestones = contract.performance?.milestones || [];
      if (milestones.length > 0) {
        const onTime = milestones.filter(m => m.status === 'completed').length;
        totalMilestoneOnTime += onTime / milestones.length;
        msCount++;
      }

      // Risk
      const riskLevel = contract.risk?.riskLevel || 'low';
      byRiskLevel[riskLevel] = (byRiskLevel[riskLevel] || 0) + 1;
      if (riskLevel === 'high' || riskLevel === 'critical') contractsAtRisk++;
    }

    return {
      avgSLACompliance: slacount > 0 ? (totalSLACompliance / slacount) * 100 : 0,
      avgKPIOnTrackRate: kpicount > 0 ? (totalKPIOnTrack / kpicount) * 100 : 0,
      avgMilestoneOnTimeRate: msCount > 0 ? (totalMilestoneOnTime / msCount) * 100 : 0,
      contractsAtRisk,
      byRiskLevel,
    };
  }

  private async calculateObligationAnalytics(organizationId: string): Promise<ContractPortfolioAnalytics['obligations']> {
    const obligations = await this.obligationRepo
      .createQueryBuilder('o')
      .innerJoin('o.contract', 'c')
      .where('c.organization_id = :orgId', { orgId: organizationId })
      .getMany();

    const total = obligations.length;
    const completed = obligations.filter(o => o.status === 'completed').length;
    const overdue = obligations.filter(o => o.status === 'overdue').length;
    const upcoming = obligations.filter(o =>
      o.dueDate && o.dueDate <= new Date(Date.now() + 30 * 86400000) && o.status === 'pending'
    ).length;

    return {
      totalObligations: total,
      completedObligations: completed,
      overdueObligations: overdue,
      upcomingObligations: upcoming,
      completionRate: total > 0 ? (completed / total) * 100 : 0,
    };
  }

  private calculateRenewalAnalytics(activeContracts: ContractEntity[]): ContractPortfolioAnalytics['renewals'] {
    const expiringSoon = activeContracts.filter(c => {
      const expDate = c.terms?.expirationDate ? new Date(c.terms.expirationDate) : null;
      return expDate && expDate <= new Date(Date.now() + 90 * 86400000);
    });

    // In production, would track historical renewals
    return {
      renewalsDue: expiringSoon.length,
      renewedContracts: 0, // Would track from history
      lostContracts: 0,
      renewalRate: 0,
      avgRenewalValueChange: 0,
    };
  }

  private calculateCounterpartyAnalytics(contracts: ContractEntity[]): ContractPortfolioAnalytics['counterparties'] {
    const counterpartyMap = new Map<string, { id: string; name: string; contractCount: number; totalValue: number }>();

    for (const contract of contracts) {
      const cpId = contract.counterpartyId;
      const cpName = contract.parties?.counterparty?.name || cpId;
      const value = contract.financials?.totalValue || 0;

      if (!counterpartyMap.has(cpId)) {
        counterpartyMap.set(cpId, { id: cpId, name: cpName, contractCount: 0, totalValue: 0 });
      }
      const cp = counterpartyMap.get(cpId)!;
      cp.contractCount++;
      cp.totalValue += value;
      cp.totalValue += value;
    }

    const topCounterparties = Array.from(counterpartyMap.values())
      .sort((a, b) => b.totalValue - a.totalValue)
      .slice(0, 10);

    // Herfindahl-Hirschman Index for concentration
    const totalValue = Array.from(counterpartyMap.values()).reduce((sum, c) => sum + c.totalValue, 0);
    let hhi = 0;
    if (totalValue > 0) {
      for (const cp of counterpartyMap.values()) {
        const share = cp.totalValue / totalValue;
        hhi += share * share;
      }
    }

    return {
      uniqueCounterparties: counterpartyMap.size,
      topCounterpartiesByValue: topCounterparties,
      concentrationRisk: hhi,
    };
  }

  private async calculateTemplateAnalytics(organizationId: string): Promise<ContractPortfolioAnalytics['templates']> {
    const templates = await this.templateRepo.find({
      where: { organizationId },
    });

    const mostUsed = templates
      .sort((a, b) => b.usageCount - a.usageCount)
      .slice(0, 5)
      .map(t => ({ templateId: t.id, name: t.name, usageCount: t.usageCount }));

    const totalUsage = templates.reduce((sum, t) => sum + t.usageCount, 0);
    const activeTemplates = templates.filter(t => t.isActive && t.usageCount > 0).length;
    const utilization = templates.length > 0 ? activeTemplates / templates.length * 100 : 0;

    return { mostUsedTemplates: mostUsed, templateUtilization: utilization };
  }

  private calculateCycleTimeAnalytics(contracts: ContractEntity[]): ContractPortfolioAnalytics['cycleTimes'] {
    // In production, would track actual dates from workflow
    // For now, return mock data based on contract type
    const byType: Record<string, { negotiation: number; approval: number; execution: number }> = {};

    for (const contract of contracts) {
      if (!byType[contract.type]) {
        byType[contract.type] = { negotiation: 0, approval: 0, execution: 0 };
      }
      // Mock estimates
      byType[contract.type].negotiation += 14;
      byType[contract.type].approval += 7;
      byType[contract.type].execution += 3;
    }

    // Average
    for (const type of Object.keys(byType)) {
      const count = contracts.filter(c => c.type === type).length;
      if (count > 0) {
        byType[type].negotiation = Math.round(byType[type].negotiation / count);
        byType[type].approval = Math.round(byType[type].approval / count);
        byType[type].execution = Math.round(byType[type].execution / count);
      }
    }

    const avgNegotiation = contracts.length > 0
      ? contracts.reduce((sum, c) => sum + (byType[c.type]?.negotiation || 0), 0) / contracts.length
      : 0;
    const avgApproval = contracts.length > 0
      ? contracts.reduce((sum, c) => sum + (byType[c.type]?.approval || 0), 0) / contracts.length
      : 0;
    const avgExecution = contracts.length > 0
      ? contracts.reduce((sum, c) => sum + (byType[c.type]?.execution || 0), 0) / contracts.length
      : 0;

    return {
      avgNegotiationDays: Math.round(avgNegotiation),
      avgApprovalDays: Math.round(avgApproval),
      avgExecutionDays: Math.round(avgExecution),
      byType: byType as any,
    };
  }

  // Individual Contract Risk Analytics
  async getContractRiskAnalytics(contractId: string): Promise<ContractRiskAnalytics> {
    const contract = await this.contractRepo.findOne({ where: { id: contractId } });
    if (!contract) throw new NotFoundException('Contract not found');

    const riskFactors = this.calculateRiskFactors(contract);
    const totalScore = riskFactors.reduce((sum, f) => sum + f.score * f.weight, 0) /
                       riskFactors.reduce((sum, f) => sum + f.weight, 0);

    const riskLevel = totalScore >= 75 ? 'critical' : totalScore >= 50 ? 'high' : totalScore >= 25 ? 'medium' : 'low';

    return {
      contractId,
      riskScore: Math.round(totalScore),
      riskLevel,
      riskFactors,
      scenarios: this.generateRiskScenarios(contract),
      mitigationStatus: {
        totalMitigations: contract.risk?.riskFactors?.length || 0,
        implemented: contract.risk?.riskFactors?.filter(f => f.mitigation && f.mitigation !== 'Pending').length || 0,
        inProgress: 0,
        notStarted: 0,
      },
      earlyWarnings: this.generateEarlyWarnings(contract),
    };
  }

  private calculateRiskFactors(contract: ContractEntity): ContractRiskAnalytics['riskFactors'] {
    const factors: ContractRiskAnalytics['riskFactors'] = [];

    // Financial risk
    const value = contract.financials?.totalValue || 0;
    if (value > 10000000) {
      factors.push({
        factor: 'High contract value',
        category: 'financial',
        score: Math.min(90, 50 + (value / 10000000) * 10),
        weight: 0.2,
        description: `Contract value of ${value} exceeds $10M threshold`,
        trend: 'stable',
        dataPoints: [{ date: new Date(), value: value }],
      });
    }

    // Concentration risk
    // Would check counterparty concentration

    // Performance risk
    const slas = contract.performance?.slas || [];
    if (slas.length > 0) {
      const breached = slas.filter(s => s.status === 'breached').length;
      const breachRate = breached / slas.length;
      if (breachRate > 0.1) {
        factors.push({
          factor: 'SLA breach rate',
          category: 'performance',
          score: Math.min(95, 30 + breachRate * 100),
          weight: 0.15,
          description: `${(breachRate * 100).toFixed(1)}% of SLAs breached`,
          trend: breachRate > 0.2 ? 'worsening' : 'stable',
          dataPoints: [{ date: new Date(), value: breachRate * 100 }],
        });
      }
    }

    // Compliance risk
    const complianceStatus = contract.compliance?.complianceStatus || 'unknown';
    if (complianceStatus === 'non_compliant') {
      factors.push({
        factor: 'Regulatory non-compliance',
        category: 'compliance',
        score: 85,
        weight: 0.2,
        description: 'Contract has outstanding compliance issues',
        trend: 'stable',
        dataPoints: [],
      });
    }

    // Counterparty risk
    // Would integrate with external risk data

    // Legal risk
    const contractAge = (Date.now() - contract.createdAt.getTime()) / 86400000;
    if (contractAge > 1095 && !contract.terms?.autoRenewal) { // > 3 years, no auto-renewal
      factors.push({
        factor: 'Contract approaching expiration without renewal clause',
        category: 'legal',
        score: 60,
        weight: 0.1,
        description: 'Long-running contract without automatic renewal',
        trend: 'worsening',
        dataPoints: [{ date: new Date(), value: contractAge }],
      });
    }

    // Default baseline factors
    if (factors.length === 0) {
      factors.push({
        factor: 'Baseline risk',
        category: 'operational',
        score: 10,
        weight: 1.0,
        description: 'Standard operational risk',
        trend: 'stable',
        dataPoints: [],
      });
    }

    return factors;
  }

  private generateRiskScenarios(contract: ContractEntity): ContractRiskAnalytics['scenarios'] {
    return [
      {
        name: 'Counterparty insolvency',
        probability: 0.02,
        impact: contract.financials?.totalValue || 0,
        description: 'Counterparty becomes insolvent during contract term',
      },
      {
        name: 'Regulatory change',
        probability: 0.1,
        impact: (contract.financials?.totalValue || 0) * 0.1,
        description: 'New regulation requires contract modification',
      },
      {
        name: 'Force majeure event',
        probability: 0.05,
        impact: (contract.financials?.totalValue || 0) * 0.3,
        description: 'Natural disaster or pandemic disrupts performance',
      },
      {
        name: 'Key personnel departure',
        probability: 0.15,
        impact: (contract.financials?.totalValue || 0) * 0.05,
        description: 'Critical personnel leaves counterparty organization',
      },
    ];
  }

  private generateEarlyWarnings(contract: ContractEntity): ContractRiskAnalytics['earlyWarnings'] {
    const warnings = [];

    // Expiration warning
    if (contract.terms?.expirationDate) {
      const expDate = new Date(contract.terms.expirationDate);
      const daysUntilExpiry = (expDate.getTime() - Date.now()) / 86400000;
      if (daysUntilExpiry <= 90 && daysUntilExpiry > 0) {
        warnings.push({
          indicator: 'Contract Expiration',
          currentValue: daysUntilExpiry,
          threshold: 90,
          severity: daysUntilExpiry <= 30 ? 'critical' : 'warning',
          message: `Contract expires in ${Math.round(daysUntilExpiry)} days`,
        });
      }
    }

    // SLA breach trend
    const slas = contract.performance?.slas || [];
    if (slas.length > 0) {
      const recentBreaches = slas.filter(s => s.status === 'breached').length;
      if (recentBreaches > 0) {
        warnings.push({
          indicator: 'SLA Breaches',
          currentValue: recentBreaches,
          threshold: 0,
          severity: recentBreaches > 2 ? 'critical' : 'warning',
          message: `${recentBreaches} SLA breaches detected`,
        });
      }
    }

    // Payment overdue
    const overduePayments = contract.financials?.billingSchedule
      ?.filter(b => b.status === 'overdue').length || 0;
    if (overduePayments > 0) {
      warnings.push({
        indicator: 'Overdue Payments',
        currentValue: overduePayments,
        threshold: 0,
        severity: 'critical',
        message: `${overduePayments} payments overdue`,
      });
    }

    return warnings;
  }

  // Counterparty Analytics
  async getCounterpartyAnalytics(counterpartyId: string): Promise<CounterpartyAnalytics> {
    const contracts = await this.contractRepo.find({ where: { counterpartyId } });
    if (contracts.length === 0) throw new NotFoundException('No contracts found for counterparty');

    const name = contracts[0].parties?.counterparty?.name || counterpartyId;
    const totalValue = contracts.reduce((sum, c) => sum + (c.financials?.totalValue || 0), 0);
    const activeContracts = contracts.filter(c => c.status === 'active').length;

    // Calculate risk score
    const riskScore = this.calculateCounterpartyRiskScore(contracts);

    // Payment behavior
    const paymentBehavior = this.analyzePaymentBehavior(contracts);

    // Performance
    const performance = this.analyzeCounterpartyPerformance(contracts);

    // Relationship
    const firstContract = contracts.reduce((oldest, c) =>
      c.createdAt < oldest.createdAt ? c : oldest, contracts[0]);
    const yearsActive = (Date.now() - firstContract.createdAt.getTime()) / (365 * 86400000);

    return {
      counterpartyId,
      name,
      contractCount: contracts.length,
      totalValue,
      activeContracts,
      riskScore,
      paymentBehavior,
      performance,
      relationship: {
        yearsActive,
        contractGrowthRate: 0,
        shareOfWallet: 0,
        strategicImportance: totalValue > 10000000 ? 'critical' : totalValue > 1000000 ? 'high' : 'medium',
      },
      riskFactors: this.identifyCounterpartyRiskFactors(contracts),
      recommendations: this.generateCounterpartyRecommendations(contracts),
    };
  }

  private calculateCounterpartyRiskScore(contracts: ContractEntity[]): number {
    let score = 20; // Base

    // Financial health indicators
    const overdueRate = contracts.reduce((sum, c) => {
      const overdue = c.financials?.billingSchedule?.filter(b => b.status === 'overdue').length || 0;
      const total = c.financials?.billingSchedule?.length || 1;
      return sum + overdue / total;
    }, 0) / contracts.length;
    score += overdueRate * 30;

    // SLA performance
    const slaBreachRate = contracts.reduce((sum, c) => {
      const slas = c.performance?.slas || [];
      if (slas.length === 0) return sum;
      const breached = slas.filter(s => s.status === 'breached').length;
      return sum + breached / slas.length;
    }, 0) / contracts.length;
    score += slaBreachRate * 25;

    // Dispute history
    // Would check dispute module

    return Math.min(100, Math.max(0, score));
  }

  private analyzePaymentBehavior(contracts: ContractEntity[]): CounterpartyAnalytics['paymentBehavior'] {
    let totalPayments = 0;
    let onTimePayments = 0;
    let totalDays = 0;
    let disputes = 0;

    for (const contract of contracts) {
      for (const billing of contract.financials?.billingSchedule || []) {
        if (billing.status === 'paid') {
          totalPayments++;
          // Would calculate actual vs due date
          onTimePayments++; // Simplified
        }
      }
    }

    return {
      avgPaymentDays: totalPayments > 0 ? 30 : 0, // Simplified
      onTimeRate: totalPayments > 0 ? (onTimePayments / totalPayments) * 100 : 100,
      disputesCount: disputes,
    };
  }

  private analyzeCounterpartyPerformance(contracts: ContractEntity[]): CounterpartyAnalytics['performance'] {
    let totalSlas = 0;
    let metSlas = 0;
    let totalKpis = 0;
    let onTrackKpis = 0;
    let totalMilestones = 0;
    let onTimeMilestones = 0;

    for (const contract of contracts) {
      for (const sla of contract.performance?.slas || []) {
        totalSlas++;
        if (sla.status === 'met') metSlas++;
      }
      for (const kpi of contract.performance?.kpis || []) {
        totalKpis++;
        if (kpi.status === 'on_track') onTrackKpis++;
      }
      for (const ms of contract.performance?.milestones || []) {
        totalMilestones++;
        if (ms.status === 'completed') onTimeMilestones++;
      }
    }

    return {
      slaCompliance: totalSlas > 0 ? (metSlas / totalSlas) * 100 : 100,
      qualityScore: totalKpis > 0 ? (onTrackKpis / totalKpis) * 100 : 100,
      deliveryOnTime: totalMilestones > 0 ? (onTimeMilestones / totalMilestones) * 100 : 100,
    };
  }

  private identifyCounterpartyRiskFactors(contracts: ContractEntity[]): CounterpartyAnalytics['riskFactors'] {
    const factors: CounterpartyAnalytics['riskFactors'] = [];

    // Payment delays
    const overdueCount = contracts.reduce((sum, c) =>
      sum + (c.financials?.billingSchedule?.filter(b => b.status === 'overdue').length || 0), 0);
    if (overdueCount > 0) {
      factors.push({
        factor: 'Payment delays',
        severity: overdueCount > 5 ? 'high' : overdueCount > 2 ? 'medium' : 'low',
        description: `${overdueCount} overdue payments across contracts`,
      });
    }

    // SLA breaches
    const totalBreaches = contracts.reduce((sum, c) =>
      sum + (c.performance?.slas?.filter(s => s.status === 'breached').length || 0), 0);
    if (totalBreaches > 0) {
      factors.push({
        factor: 'SLA breaches',
        severity: totalBreaches > 5 ? 'high' : totalBreaches > 2 ? 'medium' : 'low',
        description: `${totalBreaches} SLA breaches across contracts`,
      });
    }

    // Contract concentration
    const totalValue = contracts.reduce((sum, c) => sum + (c.financials?.totalValue || 0), 0);
    if (totalValue > 50000000) {
      factors.push({
        factor: 'High concentration risk',
        severity: 'medium',
        description: `Total contract value ${totalValue} represents significant exposure`,
      });
    }

    return factors;
  }

  private generateCounterpartyRecommendations(contracts: ContractEntity[]): string[] {
    const recommendations: string[] = [];

    const overdueCount = contracts.reduce((sum, c) =>
      sum + (c.financials?.billingSchedule?.filter(b => b.status === 'overdue').length || 0), 0);
    if (overdueCount > 0) {
      recommendations.push('Implement stricter payment terms and escalation process');
    }

    const slaBreaches = contracts.reduce((sum, c) =>
      sum + (c.performance?.slas?.filter(s => s.status === 'breached').length || 0), 0);
    if (slaBreaches > 0) {
      recommendations.push('Schedule quarterly performance reviews with counterparty');
    }

    const expiringSoon = contracts.filter(c => {
      const expDate = c.terms?.expirationDate ? new Date(c.terms.expirationDate) : null;
      return expDate && expDate <= new Date(Date.now() + 90 * 86400000);
    }).length;
    if (expiringSoon > 0) {
      recommendations.push(`Initiate renewal discussions for ${expiringSoon} contracts expiring within 90 days`);
    }

    return recommendations;
  }

  // Clause Analytics
  async getClauseAnalytics(organizationId: string): Promise<ClauseAnalytics[]> {
    const clauses = await this.clauseRepo
      .createQueryBuilder('c')
      .innerJoin('c.contract', 'ct')
      .where('ct.organization_id = :orgId', { orgId: organizationId })
      .getMany();

    const byType = new Map<string, ContractClauseEntity[]>();
    for (const clause of clauses) {
      if (!byType.has(clause.clauseType)) byType.set(clause.clauseType, []);
      byType.get(clause.clauseType)!.push(clause);
    }

    const analytics: ClauseAnalytics[] = [];

    for (const [clauseType, typeClauses] of byType) {
      const negotiated = typeClauses.filter(c => c.status !== 'standard').length;
      const standardRate = (typeClauses.length - negotiated) / typeClauses.length * 100;

      // Mock additional analytics
      analytics.push({
        clauseType,
        usageCount: typeClauses.length,
        negotiationFrequency: negotiated / typeClauses.length * 100,
        avgNegotiationRounds: 2.5,
        standardAdoptionRate: standardRate,
        commonModifications: [
          { modification: 'Liability cap adjustment', frequency: 30, typicalCounterpartyPosition: 'Higher cap' },
          { modification: 'Termination notice period', frequency: 25, typicalCounterpartyPosition: 'Longer notice' },
          { modification: 'Indemnification scope', frequency: 20, typicalCounterpartyPosition: 'Broader coverage' },
        ],
        riskProfile: {
          litigationRate: 0.02,
          disputeRate: 0.05,
          avgSettlementValue: 50000,
        },
        benchmarking: {
          industryStandard: 'Standard clause with moderate negotiation',
          deviationFromStandard: 0.15,
        },
      });
    }

    return analytics;
  }
}
