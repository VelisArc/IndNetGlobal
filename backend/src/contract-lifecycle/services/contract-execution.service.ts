import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  ContractEntity,
  ContractStatus,
  ContractTerms,
  ContractFinancials,
  ContractPerformance,
} from '../entities/contract.entity';
import {
  ContractWorkflowEntity,
  WorkflowType,
  WorkflowStatus,
  TaskType,
  WorkflowStep,
} from '../entities/contract-workflow.entity';
import {
  ContractObligationEntity,
  ObligationType,
  ObligationStatus,
  ObligationFrequency,
} from '../entities/contract-obligation.entity';

export interface ExecutionPlan {
  contractId: string;
  milestones: Array<{
    id: string;
    name: string;
    description: string;
    dueDate: Date;
    dependencies: string[];
    assignee: string;
    deliverables: Array<{
      name: string;
      format: string;
      acceptanceCriteria: string[];
    }>;
  }>;
  obligations: Array<{
    type: ObligationType;
    title: string;
    description: string;
    schedule: {
      frequency: ObligationFrequency;
      startDate: Date;
      endDate?: Date;
      timezone: string;
      gracePeriodDays: number;
    };
    assignee: string;
    acceptanceCriteria: string[];
  }>;
  kpis: Array<{
    id: string;
    name: string;
    target: number;
    unit: string;
    frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly';
    dataSource: string;
  }>;
  slas: Array<{
    id: string;
    metric: string;
    target: number;
    penalty: number;
    measurementFrequency: string;
  }>;
}

export interface PerformanceSnapshot {
  contractId: string;
  timestamp: Date;
  kpis: Array<{
    id: string;
    name: string;
    target: number;
    actual: number;
    unit: string;
    status: 'on_track' | 'at_risk' | 'off_track';
    trend: 'improving' | 'stable' | 'declining';
  }>;
  slas: Array<{
    id: string;
    metric: string;
    target: number;
    actual: number;
    penaltyAccrued: number;
    status: 'met' | 'breached' | 'at_risk';
  }>;
  milestones: Array<{
    id: string;
    name: string;
    dueDate: Date;
    status: 'pending' | 'completed' | 'delayed' | 'cancelled';
    completionDate?: Date;
  }>;
  obligations: Array<{
    id: string;
    type: string;
    title: string;
    dueDate: Date;
    status: 'pending' | 'completed' | 'overdue' | 'waived';
    completionDate?: Date;
  }>;
  financials: {
    totalValue: number;
    invoicedToDate: number;
    paidToDate: number;
    outstanding: number;
    accruedPenalties: number;
  };
  riskIndicators: Array<{
    indicator: string;
    value: number;
    threshold: number;
    status: 'green' | 'yellow' | 'red';
  }>;
}

@Injectable()
export class ContractExecutionService {
  private readonly logger = new Logger(ContractExecutionService.name);

  constructor(
    @InjectRepository(ContractEntity)
    private readonly contractRepo: Repository<ContractEntity>,
    @InjectRepository(ContractWorkflowEntity)
    private readonly workflowRepo: Repository<ContractWorkflowEntity>,
    @InjectRepository(ContractObligationEntity)
    private readonly obligationRepo: Repository<ContractObligationEntity>,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async activateContract(contractId: string, activatedBy: string): Promise<ContractEntity> {
    const contract = await this.contractRepo.findOne({ where: { id: contractId } });
    if (!contract) throw new NotFoundException('Contract not found');

    if (contract.status !== ContractStatus.APPROVED && contract.status !== ContractStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Contract must be approved before activation');
    }

    contract.status = ContractStatus.ACTIVE;
    contract.activatedAt = new Date();
    contract.updatedBy = activatedBy;
    await this.contractRepo.save(contract);

    // Create execution workflow
    await this.createExecutionWorkflow(contractId);

    // Initialize obligations
    await this.initializeObligations(contractId);

    // Initialize performance tracking
    await this.initializePerformanceTracking(contractId);

    this.eventEmitter.emit('contract.activated', { contractId, activatedBy });
    return contract;
  }

  private async createExecutionWorkflow(contractId: string): Promise<void> {
    const workflow = this.workflowRepo.create({
      contractId,
      type: WorkflowType.EXECUTION,
      name: `Execution Workflow`,
      description: 'Contract execution and performance management',
      status: WorkflowStatus.IN_PROGRESS,
      steps: [
        { id: 'step_onboard', name: 'Onboard Parties', description: 'Confirm both parties and onboarding requirements.', type: TaskType.REVIEW, assignee: { type: 'role' as const, id: 'contract_manager', name: 'Contract Manager' }, estimatedDurationHours: 8, dependencies: [] },
        { id: 'step_kickoff', name: 'Kickoff Meeting', description: 'Hold the contract kickoff meeting.', type: TaskType.REVIEW, assignee: { type: 'role' as const, id: 'project_lead', name: 'Project Lead' }, estimatedDurationHours: 4, dependencies: ['step_onboard'] },
        { id: 'step_deliver', name: 'Manage Deliverables', description: 'Track contractual deliverables.', type: TaskType.CUSTOM, assignee: { type: 'role' as const, id: 'delivery_lead', name: 'Delivery Lead' }, estimatedDurationHours: 0, dependencies: ['step_kickoff'] },
        { id: 'step_monitor', name: 'Performance Monitoring', description: 'Review KPIs, SLAs, and milestones.', type: TaskType.REVIEW, assignee: { type: 'role' as const, id: 'contract_manager', name: 'Contract Manager' }, estimatedDurationHours: 0, dependencies: ['step_kickoff'] },
        { id: 'step_renewal', name: 'Renewal Planning', description: 'Prepare for renewal or expiry decisions.', type: TaskType.REVIEW, assignee: { type: 'role' as const, id: 'contract_manager', name: 'Contract Manager' }, estimatedDurationHours: 8, dependencies: [] },
      ] as WorkflowStep[],
      instance: {
        workflowId: `exec_${contractId}`,
        workflowName: `Execution ${contractId}`,
        status: WorkflowStatus.IN_PROGRESS,
        currentStep: 'step_onboard',
        startedAt: new Date().toISOString(),
        assignedTo: 'contract_manager',
        progress: 0,
        steps: [
          { stepId: 'step_onboard', status: WorkflowStatus.IN_PROGRESS, assignee: 'contract_manager', outputs: {}, comments: '' },
          { stepId: 'step_kickoff', status: WorkflowStatus.NOT_STARTED, assignee: 'project_lead', outputs: {}, comments: '' },
          { stepId: 'step_deliver', status: WorkflowStatus.NOT_STARTED, assignee: 'delivery_lead', outputs: {}, comments: '' },
          { stepId: 'step_monitor', status: WorkflowStatus.NOT_STARTED, assignee: 'contract_manager', outputs: {}, comments: '' },
          { stepId: 'step_renewal', status: WorkflowStatus.NOT_STARTED, assignee: 'contract_manager', outputs: {}, comments: '' },
        ],
        variables: {},
      },
      createdBy: 'system',
    });

    await this.workflowRepo.save(workflow);
  }

  private async initializeObligations(contractId: string): Promise<void> {
    const contract = await this.contractRepo.findOne({ where: { id: contractId } });
    if (!contract) return;

    const obligations = this.extractObligationsFromContract(contract);

    for (const obl of obligations) {
      const obligation = this.obligationRepo.create({
        contractId,
        type: obl.type,
        title: obl.title,
        description: obl.description,
        status: ObligationStatus.PENDING,
        assigneeId: obl.assignee,
        assigneeName: obl.assignee,
        assigneeEmail: `${obl.assignee}@company.com`,
        ownerId: obl.assignee,
        ownerName: obl.assignee,
        details: {
          description: obl.description,
          acceptanceCriteria: obl.acceptanceCriteria,
          deliverables: obl.deliverables.map(d => ({ name: d.name, format: d.format, dueDate: d.dueDate || '', status: 'pending' as const })),
          dependencies: [],
          resources: [],
        },
        schedule: obl.schedule,
        dueDate: new Date(obl.schedule.endDate || obl.schedule.startDate),
        priority: 'normal',
        riskLevel: 'low',
        createdBy: 'system',
      });

      await this.obligationRepo.save(obligation);
    }
  }

  private extractObligationsFromContract(contract: ContractEntity): Array<{
    type: ObligationType;
    title: string;
    description: string;
    schedule: any;
    assignee: string;
    acceptanceCriteria: string[];
    deliverables: Array<{ name: string; format: string; dueDate?: string }>;
  }> {
    const obligations = [];

    // Payment obligations
    if (contract.financials?.billingSchedule) {
      for (const billing of contract.financials.billingSchedule) {
        obligations.push({
          type: ObligationType.PAYMENT,
          title: `Payment: ${billing.milestone}`,
          description: `Process payment for ${billing.milestone}`,
          schedule: {
            frequency: ObligationFrequency.ONE_TIME,
            startDate: billing.dueDate,
            endDate: billing.dueDate,
            timezone: 'UTC',
            businessDaysOnly: true,
            gracePeriodDays: 5,
            reminderDays: [7, 3, 1],
          },
          assignee: 'accounts_payable',
          acceptanceCriteria: ['Invoice received', 'Goods/services accepted', 'Payment authorized'],
          deliverables: [{ name: 'Payment confirmation', format: 'PDF', dueDate: billing.dueDate }],
        });
      }
    }

    // Delivery obligations from performance milestones
    if (contract.performance?.milestones) {
      for (const milestone of contract.performance.milestones) {
        obligations.push({
          type: ObligationType.MILESTONE,
          title: `Milestone: ${milestone.name}`,
          description: milestone.name,
          schedule: {
            frequency: ObligationFrequency.ONE_TIME,
            startDate: milestone.dueDate,
            endDate: milestone.dueDate,
            timezone: 'UTC',
            businessDaysOnly: true,
            gracePeriodDays: 3,
            reminderDays: [14, 7, 3, 1],
          },
          assignee: 'delivery_lead',
          acceptanceCriteria: ['Deliverable submitted', 'Quality review passed', 'Stakeholder sign-off'],
          deliverables: [{ name: milestone.name, format: 'As specified', dueDate: milestone.dueDate }],
        });
      }
    }

    // SLA obligations
    if (contract.performance?.slas) {
      for (const sla of contract.performance.slas) {
        obligations.push({
          type: ObligationType.SLA,
          title: `SLA: ${sla.metric}`,
          description: `Maintain ${sla.metric} at or above ${sla.target}`,
          schedule: {
            frequency: ObligationFrequency.MONTHLY,
            startDate: contract.terms.effectiveDate,
            endDate: contract.terms.expirationDate,
            timezone: 'UTC',
            businessDaysOnly: true,
            gracePeriodDays: 0,
            reminderDays: [],
          },
          assignee: 'operations_lead',
          acceptanceCriteria: [`${sla.metric} >= ${sla.target}`],
          deliverables: [{ name: 'SLA Report', format: 'Dashboard', dueDate: 'Monthly' }],
        });
      }
    }

    // Reporting obligations
    obligations.push({
      type: ObligationType.REPORTING,
      title: 'Monthly Performance Report',
      description: 'Submit monthly performance report',
      schedule: {
        frequency: ObligationFrequency.MONTHLY,
        startDate: contract.terms.effectiveDate,
        endDate: contract.terms.expirationDate,
        timezone: 'UTC',
        businessDaysOnly: true,
        gracePeriodDays: 5,
        reminderDays: [3, 1],
      },
      assignee: 'contract_manager',
      acceptanceCriteria: ['Report submitted', 'All KPIs included', 'Variance explained'],
      deliverables: [{ name: 'Monthly Report', format: 'PDF', dueDate: '5th business day' }],
    });

    return obligations;
  }

  private async initializePerformanceTracking(contractId: string): Promise<void> {
    const contract = await this.contractRepo.findOne({ where: { id: contractId } });
    if (!contract) return;

    const performance: ContractPerformance = {
      kpis: contract.performance?.kpis || [],
      slas: contract.performance?.slas || [],
      milestones: contract.performance?.milestones || [],
      deliverables: contract.performance?.deliverables || [],
    };

    contract.performance = performance;
    await this.contractRepo.save(contract);
  }

  async recordPerformanceData(
    contractId: string,
    data: {
      kpis?: Array<{ id: string; actual: number; timestamp: Date }>;
      slas?: Array<{ id: string; actual: number; timestamp: Date }>;
      milestones?: Array<{ id: string; status: 'completed' | 'delayed'; completionDate?: Date }>;
      deliverables?: Array<{ id: string; status: 'delivered' | 'accepted' | 'rejected'; qualityScore?: number }>;
    },
  ): Promise<ContractEntity> {
    const contract = await this.contractRepo.findOne({ where: { id: contractId } });
    if (!contract) throw new NotFoundException('Contract not found');

    if (!contract.performance) throw new BadRequestException('Performance tracking not initialized');

    // Update KPIs
    if (data.kpis) {
      for (const kpiData of data.kpis) {
        const kpi = contract.performance.kpis.find(k => k.id === kpiData.id);
        if (kpi) {
          kpi.actual = kpiData.actual;
          kpi.status = this.evaluateKPIStatus(kpi);
          kpi.trend = this.evaluateKPITrend(kpi, kpiData.timestamp);
        }
      }
    }

    // Update SLAs
    if (data.slas) {
      for (const slaData of data.slas) {
        const sla = contract.performance.slas.find(s => s.id === slaData.id);
        if (sla) {
          const breached = slaData.actual < sla.target;
          sla.status = breached ? 'breached' : 'met';
        }
      }
    }

    // Update milestones
    if (data.milestones) {
      for (const msData of data.milestones) {
        const ms = contract.performance.milestones.find(m => m.id === msData.id);
        if (ms) {
          ms.status = msData.status;
          if (msData.completionDate) ms.completionDate = msData.completionDate.toISOString();
        }
      }
    }

    // Update deliverables
    if (data.deliverables) {
      for (const delData of data.deliverables) {
        const del = contract.performance.deliverables.find(d => d.id === delData.id);
        if (del) {
          del.status = delData.status;
          if (delData.qualityScore !== undefined) del.qualityScore = delData.qualityScore;
        }
      }
    }

    contract.updatedAt = new Date();
    const saved = await this.contractRepo.save(contract);
    this.eventEmitter.emit('contract.performance_updated', { contractId, data });
    return saved;
  }

  private evaluateKPIStatus(kpi: any): 'on_track' | 'at_risk' | 'off_track' {
    if (!kpi.target || !kpi.actual) return 'on_track';
    const variance = Math.abs(kpi.actual - kpi.target) / kpi.target;
    if (variance <= 0.05) return 'on_track';
    if (variance <= 0.15) return 'at_risk';
    return 'off_track';
  }

  private evaluateKPITrend(kpi: any, timestamp: Date): 'improving' | 'stable' | 'declining' {
    // Would compare with historical data
    return 'stable';
  }

  async getPerformanceSnapshot(contractId: string): Promise<any> {
    const contract = await this.contractRepo.findOne({ where: { id: contractId } });
    if (!contract) throw new NotFoundException('Contract not found');

    const obligations = await this.obligationRepo.find({ where: { contractId } });

    return {
      contractId,
      timestamp: new Date(),
      kpis: contract.performance?.kpis || [],
      slas: contract.performance?.slas || [],
      milestones: contract.performance?.milestones || [],
      obligations: obligations.map(o => ({
        id: o.id,
        type: o.type,
        title: o.title,
        dueDate: o.dueDate,
        status: o.status,
        completionDate: o.completedAt,
      })),
      financials: {
        totalValue: contract.financials.totalValue,
        invoicedToDate: contract.financials.billingSchedule
          .filter(b => b.status === 'invoiced' || b.status === 'paid')
          .reduce((sum, b) => sum + b.amount, 0),
        paidToDate: contract.financials.billingSchedule
          .filter(b => b.status === 'paid')
          .reduce((sum, b) => sum + b.amount, 0),
        outstanding: contract.financials.billingSchedule
          .filter(b => b.status === 'invoiced' || b.status === 'overdue')
          .reduce((sum, b) => sum + b.amount, 0),
        accruedPenalties: contract.performance?.slas
          ?.filter(s => s.status === 'breached')
          .reduce((sum, s) => sum + s.penalty, 0) || 0,
      },
      riskIndicators: this.calculateRiskIndicators(contract),
    };
  }

  private calculateRiskIndicators(contract: ContractEntity): Array<{ indicator: string; value: number; threshold: number; status: 'green' | 'yellow' | 'red' }> {
    const indicators = [];

    // SLA compliance
    const slas = contract.performance?.slas || [];
    if (slas.length > 0) {
      const breached = slas.filter(s => s.status === 'breached').length;
      const complianceRate = (slas.length - breached) / slas.length;
      indicators.push({
        indicator: 'SLA Compliance Rate',
        value: complianceRate * 100,
        threshold: 95,
        status: complianceRate >= 0.95 ? 'green' : complianceRate >= 0.9 ? 'yellow' : 'red',
      });
    }

    // KPI on-track rate
    const kpis = contract.performance?.kpis || [];
    if (kpis.length > 0) {
      const onTrack = kpis.filter(k => k.status === 'on_track').length;
      const onTrackRate = onTrack / kpis.length;
      indicators.push({
        indicator: 'KPI On-Track Rate',
        value: onTrackRate * 100,
        threshold: 80,
        status: onTrackRate >= 0.8 ? 'green' : onTrackRate >= 0.6 ? 'yellow' : 'red',
      });
    }

    // Milestone on-time rate
    const milestones = contract.performance?.milestones || [];
    if (milestones.length > 0) {
      const onTime = milestones.filter(m => m.status === 'completed').length;
      const onTimeRate = onTime / milestones.length;
      indicators.push({
        indicator: 'Milestone On-Time Rate',
        value: onTimeRate * 100,
        threshold: 90,
        status: onTimeRate >= 0.9 ? 'green' : onTimeRate >= 0.75 ? 'yellow' : 'red',
      });
    }

    // Obligation overdue rate
    // Would query obligation repo

    return indicators;
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkUpcomingObligations(): Promise<void> {
    const upcomingDate = new Date(Date.now() + 7 * 86400000); // Next 7 days

    const obligations = await this.obligationRepo.find({
      where: {
        status: ObligationStatus.PENDING,
        dueDate: LessThan(upcomingDate),
      },
    });

    for (const obl of obligations) {
      // Send reminders based on schedule
      const daysUntilDue = Math.ceil((obl.dueDate!.getTime() - Date.now()) / 86400000);
      const reminderDays = obl.schedule?.reminderDays || [7, 3, 1];

      if (reminderDays.includes(daysUntilDue)) {
        this.eventEmitter.emit('contract.obligation_reminder', {
          obligationId: obl.id,
          contractId: obl.contractId,
          assignee: obl.assigneeId,
          daysUntilDue,
        });
      }

      // Check for overdue
      if (daysUntilDue < 0 && obl.status === ObligationStatus.PENDING) {
        obl.status = ObligationStatus.OVERDUE;
        await this.obligationRepo.save(obl);
        this.eventEmitter.emit('contract.obligation_overdue', { obligationId: obl.id });
      }
    }
  }

  @Cron(CronExpression.EVERY_1ST_DAY_OF_MONTH_AT_MIDNIGHT)
  async generateMonthlyPerformanceReport(): Promise<void> {
    const activeContracts = await this.contractRepo.find({
      where: { status: ContractStatus.ACTIVE },
    });

    for (const contract of activeContracts) {
      const snapshot = await this.getPerformanceSnapshot(contract.id);
      this.eventEmitter.emit('contract.monthly_report', { contractId: contract.id, snapshot });
    }
  }

  async completeObligation(obligationId: string, completedBy: string, deliverables?: any[]): Promise<ContractObligationEntity> {
    const obligation = await this.obligationRepo.findOne({ where: { id: obligationId } });
    if (!obligation) throw new NotFoundException('Obligation not found');

    obligation.status = ObligationStatus.COMPLETED;
    obligation.completedAt = new Date();
    obligation.updatedBy = completedBy;

    if (deliverables) {
      obligation.details = obligation.details || {} as any;
      obligation.details.deliverables = deliverables;
    }

    const saved = await this.obligationRepo.save(obligation);
    this.eventEmitter.emit('contract.obligation_completed', { obligation: saved });
    return saved;
  }
}
