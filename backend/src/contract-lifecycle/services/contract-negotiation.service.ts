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
  ContractStatus,
} from '../entities/contract.entity';
import {
  ContractClauseEntity,
  ClauseStatus,
} from '../entities/contract-clause.entity';
import {
  ContractWorkflowEntity,
  WorkflowType,
  WorkflowStatus,
  TaskType,
} from '../entities/contract-workflow.entity';

export enum NegotiationStatus {
  PREPARING = 'preparing',
  IN_PROGRESS = 'in_progress',
  COUNTER_OFFER = 'counter_offer',
  AGREED = 'agreed',
  STALLED = 'stalled',
  WALKED_AWAY = 'walked_away',
  COMPLETED = 'completed',
}

export enum NegotiationParty {
  INTERNAL = 'internal',
  COUNTERPARTY = 'counterparty',
  MEDIATOR = 'mediator',
}

export interface NegotiationSession {
  id: string;
  contractId: string;
  status: NegotiationStatus;
  currentRound: number;
  maxRounds: number;
  startedAt: Date;
  lastActivityAt: Date;
  participants: Array<{
    party: NegotiationParty;
    userId: string;
    name: string;
    role: string;
  }>;
  issues: NegotiationIssue[];
  agreements: NegotiationAgreement[];
  concessions: NegotiationConcession[];
  timeline: NegotiationEvent[];
}

export interface NegotiationIssue {
  id: string;
  title: string;
  description: string;
  clauseId?: string;
  clauseType?: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  status: 'open' | 'discussing' | 'resolved' | 'escalated' | 'dropped';
  internalPosition: string;
  counterpartyPosition?: string;
  proposedResolution?: string;
  fallbackPosition?: string;
  estimatedValue: number;
  assignedTo: string;
  createdAt: Date;
  resolvedAt?: Date;
}

export interface NegotiationAgreement {
  id: string;
  issueId: string;
  agreedText: string;
  agreedBy: Array<{ party: NegotiationParty; userId: string; timestamp: Date }>;
  effectiveDate: Date;
  conditions?: string[];
}

export interface NegotiationConcession {
  id: string;
  issueId: string;
  fromParty: NegotiationParty;
  toParty: NegotiationParty;
  description: string;
  value: number;
  conditions?: string[];
  timestamp: Date;
}

export interface NegotiationEvent {
  id: string;
  type: 'issue_created' | 'position_stated' | 'counter_offer' | 'concession_made' | 'agreement_reached' | 'escalation' | 'break' | 'resumed';
  description: string;
  party: NegotiationParty;
  userId: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

export interface NegotiationStrategy {
  id: string;
  name: string;
  description: string;
  approach: 'collaborative' | 'competitive' | 'compromising' | 'accommodating' | 'avoiding';
  tactics: Array<{
    name: string;
    description: string;
    whenToUse: string;
    riskLevel: 'low' | 'medium' | 'high';
  }>;
  preparationChecklist: string[];
  walkAwayCriteria: string[];
}

@Injectable()
export class ContractNegotiationService {
  private readonly logger = new Logger(ContractNegotiationService.name);
  private activeSessions: Map<string, NegotiationSession> = new Map();

  constructor(
    @InjectRepository(ContractEntity)
    private readonly contractRepo: Repository<ContractEntity>,
    @InjectRepository(ContractClauseEntity)
    private readonly clauseRepo: Repository<ContractClauseEntity>,
    @InjectRepository(ContractWorkflowEntity)
    private readonly workflowRepo: Repository<ContractWorkflowEntity>,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async startNegotiation(
    contractId: string,
    input: {
      maxRounds?: number;
      participants: Array<{
        party: NegotiationParty;
        userId: string;
        name: string;
        role: string;
      }>;
      initialIssues?: Array<{
        title: string;
        description: string;
        clauseId?: string;
        clauseType?: string;
        priority: 'critical' | 'high' | 'medium' | 'low';
        internalPosition: string;
        estimatedValue: number;
        assignedTo: string;
        fallbackPosition?: string;
      }>;
      startedBy: string;
    },
  ): Promise<NegotiationSession> {
    const contract = await this.contractRepo.findOne({ where: { id: contractId } });
    if (!contract) throw new NotFoundException('Contract not found');

    if (contract.status !== ContractStatus.IN_NEGOTIATION && contract.status !== ContractStatus.DRAFT) {
      throw new BadRequestException('Contract is not in negotiable state');
    }

    const session: NegotiationSession = {
      id: `neg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      contractId,
      status: NegotiationStatus.IN_PROGRESS,
      currentRound: 1,
      maxRounds: input.maxRounds || 5,
      startedAt: new Date(),
      lastActivityAt: new Date(),
      participants: input.participants,
      issues: (input.initialIssues || []).map((issue, i) => ({
        id: `issue_${i}_${Date.now()}`,
        ...issue,
        status: 'open' as const,
        createdAt: new Date(),
      })),
      agreements: [],
      concessions: [],
      timeline: [{
        id: `evt_${Date.now()}`,
        type: 'issue_created',
        description: 'Negotiation session started',
        party: NegotiationParty.INTERNAL,
        userId: input.startedBy,
        timestamp: new Date(),
      }],
    };

    this.activeSessions.set(session.id, session);

    // Update contract status
    contract.status = ContractStatus.IN_NEGOTIATION;
    await this.contractRepo.save(contract);

    // Create negotiation workflow
    await this.createNegotiationWorkflow(contractId, session);

    this.eventEmitter.emit('contract.negotiation_started', { session });
    return session;
  }

  private async createNegotiationWorkflow(contractId: string, session: NegotiationSession): Promise<void> {
    const workflow = this.workflowRepo.create({
      contractId,
      type: WorkflowType.NEGOTIATION,
      name: `Negotiation for Contract`,
      description: `Negotiation session ${session.id}`,
      status: WorkflowStatus.IN_PROGRESS,
      steps: session.issues.map((issue, i) => ({
        id: `step_${issue.id}`,
        name: `Negotiate: ${issue.title}`,
        description: issue.description,
        type: TaskType.NEGOTIATE,
        assignee: { type: 'user' as const, id: issue.assignedTo, name: '' },
        estimatedDurationHours: 4,
        dependencies: [],
      })),
      instance: {
        workflowId: session.id,
        workflowName: `Negotiation ${session.id}`,
        status: WorkflowStatus.IN_PROGRESS,
        currentStep: session.issues[0]?.id || '',
        startedAt: session.startedAt.toISOString(),
        assignedTo: session.participants.find(p => p.party === NegotiationParty.INTERNAL)?.userId || '',
        progress: 0,
        steps: session.issues.map(issue => ({
          stepId: issue.id,
          status: WorkflowStatus.NOT_STARTED,
          assignee: issue.assignedTo,
          outputs: {},
          comments: '',
        })),
        variables: { sessionId: session.id },
      },
      createdBy: session.participants.find(p => p.party === NegotiationParty.INTERNAL)?.userId || 'system',
    });

    await this.workflowRepo.save(workflow);
  }

  async getSession(sessionId: string): Promise<NegotiationSession> {
    const session = this.activeSessions.get(sessionId);
    if (!session) throw new NotFoundException('Negotiation session not found');
    return session;
  }

  async getSessionByContract(contractId: string): Promise<NegotiationSession | null> {
    for (const session of this.activeSessions.values()) {
      if (session.contractId === contractId) return session;
    }
    return null;
  }

  async addIssue(
    sessionId: string,
    issue: {
      title: string;
      description: string;
      clauseId?: string;
      clauseType?: string;
      priority: 'critical' | 'high' | 'medium' | 'low';
      internalPosition: string;
      estimatedValue: number;
      assignedTo: string;
      fallbackPosition?: string;
    },
    addedBy: string,
  ): Promise<NegotiationIssue> {
    const session = await this.getSession(sessionId);

    const newIssue: NegotiationIssue = {
      id: `issue_${session.issues.length}_${Date.now()}`,
      ...issue,
      status: 'open',
      createdAt: new Date(),
    };

    session.issues.push(newIssue);
    session.lastActivityAt = new Date();
    session.timeline.push({
      id: `evt_${Date.now()}`,
      type: 'issue_created',
      description: `New issue added: ${issue.title}`,
      party: NegotiationParty.INTERNAL,
      userId: addedBy,
      timestamp: new Date(),
    });

    this.eventEmitter.emit('contract.negotiation_issue_added', { sessionId, issue: newIssue });
    return newIssue;
  }

  async statePosition(
    sessionId: string,
    issueId: string,
    party: NegotiationParty,
    position: string,
    userId: string,
  ): Promise<NegotiationIssue> {
    const session = await this.getSession(sessionId);
    const issue = session.issues.find(i => i.id === issueId);
    if (!issue) throw new NotFoundException('Issue not found');

    if (party === NegotiationParty.INTERNAL) {
      issue.internalPosition = position;
    } else {
      issue.counterpartyPosition = position;
    }

    issue.status = 'discussing';
    session.lastActivityAt = new Date();
    session.timeline.push({
      id: `evt_${Date.now()}`,
      type: 'position_stated',
      description: `${party} stated position on "${issue.title}"`,
      party,
      userId,
      timestamp: new Date(),
    });

    this.eventEmitter.emit('contract.negotiation_position_stated', { sessionId, issueId, party, position });
    return issue;
  }

  async makeCounterOffer(
    sessionId: string,
    issueId: string,
    proposedResolution: string,
    party: NegotiationParty,
    userId: string,
  ): Promise<NegotiationIssue> {
    const session = await this.getSession(sessionId);
    const issue = session.issues.find(i => i.id === issueId);
    if (!issue) throw new NotFoundException('Issue not found');

    issue.proposedResolution = proposedResolution;
    issue.status = 'discussing';
    session.status = NegotiationStatus.COUNTER_OFFER;
    session.currentRound++;
    session.lastActivityAt = new Date();
    session.timeline.push({
      id: `evt_${Date.now()}`,
      type: 'counter_offer',
      description: `${party} made counter-offer on "${issue.title}"`,
      party,
      userId,
      timestamp: new Date(),
    });

    this.eventEmitter.emit('contract.negotiation_counter_offer', { sessionId, issueId, party, proposedResolution });
    return issue;
  }

  async makeConcession(
    sessionId: string,
    issueId: string,
    concession: {
      description: string;
      value: number;
      conditions?: string[];
    },
    fromParty: NegotiationParty,
    userId: string,
  ): Promise<NegotiationConcession> {
    const session = await this.getSession(sessionId);
    const issue = session.issues.find(i => i.id === issueId);
    if (!issue) throw new NotFoundException('Issue not found');

    const toParty = fromParty === NegotiationParty.INTERNAL ? NegotiationParty.COUNTERPARTY : NegotiationParty.INTERNAL;

    const newConcession: NegotiationConcession = {
      id: `conc_${Date.now()}`,
      issueId,
      fromParty,
      toParty,
      description: concession.description,
      value: concession.value,
      conditions: concession.conditions,
      timestamp: new Date(),
    };

    session.concessions.push(newConcession);
    session.lastActivityAt = new Date();
    session.timeline.push({
      id: `evt_${Date.now()}`,
      type: 'concession_made',
      description: `${fromParty} made concession on "${issue.title}": ${concession.description}`,
      party: fromParty,
      userId,
      timestamp: new Date(),
    });

    this.eventEmitter.emit('contract.negotiation_concession', { sessionId, issueId, concession: newConcession });
    return newConcession;
  }

  async reachAgreement(
    sessionId: string,
    issueId: string,
    agreedText: string,
    agreedBy: Array<{ party: NegotiationParty; userId: string }>,
  ): Promise<NegotiationAgreement> {
    const session = await this.getSession(sessionId);
    const issue = session.issues.find(i => i.id === issueId);
    if (!issue) throw new NotFoundException('Issue not found');

    const agreement: NegotiationAgreement = {
      id: `agr_${Date.now()}`,
      issueId,
      agreedText,
      agreedBy: agreedBy.map(a => ({ ...a, timestamp: new Date() })),
      effectiveDate: new Date(),
    };

    session.agreements.push(agreement);
    issue.status = 'resolved';
    issue.resolvedAt = new Date();
    session.lastActivityAt = new Date();
    session.timeline.push({
      id: `evt_${Date.now()}`,
      type: 'agreement_reached',
      description: `Agreement reached on "${issue.title}"`,
      party: NegotiationParty.INTERNAL,
      userId: agreedBy[0]?.userId || '',
      timestamp: new Date(),
    });

    // Check if all critical issues resolved
    const unresolvedCritical = session.issues.filter(i =>
      i.priority === 'critical' && i.status !== 'resolved'
    ).length;

    if (unresolvedCritical === 0) {
      session.status = NegotiationStatus.AGREED;
    }

    // Update clause if linked
    if (issue.clauseId) {
      await this.clauseRepo.update(issue.clauseId, {
        content: {
          ...issue,
          text: agreedText,
        } as any,
        status: ClauseStatus.APPROVED,
      });
    }

    this.eventEmitter.emit('contract.negotiation_agreement', { sessionId, issueId, agreement });
    return agreement;
  }

  async completeNegotiation(sessionId: string, completedBy: string): Promise<ContractEntity> {
    const session = await this.getSession(sessionId);

    const unresolvedIssues = session.issues.filter(i => i.status !== 'resolved');
    if (unresolvedIssues.length > 0) {
      throw new BadRequestException(`${unresolvedIssues.length} issues remain unresolved`);
    }

    session.status = NegotiationStatus.COMPLETED;
    session.timeline.push({
      id: `evt_${Date.now()}`,
      type: 'agreement_reached',
      description: 'Negotiation completed',
      party: NegotiationParty.INTERNAL,
      userId: completedBy,
      timestamp: new Date(),
    });

    // Update contract
    const contract = await this.contractRepo.findOne({ where: { id: session.contractId } });
    if (contract) {
      contract.status = ContractStatus.PENDING_APPROVAL;
      await this.contractRepo.save(contract);
    }

    // Complete workflow
    await this.workflowRepo.update(
      { contractId: session.contractId, type: WorkflowType.NEGOTIATION },
      { status: WorkflowStatus.COMPLETED, instance: { completedAt: new Date().toISOString(), progress: 100 } as any }
    );

    this.activeSessions.delete(sessionId);
    this.eventEmitter.emit('contract.negotiation_completed', { sessionId, contractId: session.contractId });
    return contract!;
  }

  async walkAway(sessionId: string, reason: string, walkedBy: string): Promise<void> {
    const session = await this.getSession(sessionId);
    session.status = NegotiationStatus.WALKED_AWAY;
    session.timeline.push({
      id: `evt_${Date.now()}`,
      type: 'agreement_reached',
      description: `Walked away: ${reason}`,
      party: NegotiationParty.INTERNAL,
      userId: walkedBy,
      timestamp: new Date(),
    });

    const contract = await this.contractRepo.findOne({ where: { id: session.contractId } });
    if (contract) {
      contract.status = ContractStatus.DRAFT;
      await this.contractRepo.save(contract);
    }

    this.activeSessions.delete(sessionId);
    this.eventEmitter.emit('contract.negotiation_walked_away', { sessionId, reason });
  }

  // Strategy
  async getNegotiationStrategies(): Promise<NegotiationStrategy[]> {
    return [
      {
        id: 'collaborative',
        name: 'Collaborative / Win-Win',
        description: 'Focus on mutual value creation and long-term relationship',
        approach: 'collaborative',
        tactics: [
          { name: 'Expand the Pie', description: 'Find additional value to share', whenToUse: 'When both parties have complementary needs', riskLevel: 'low' },
          { name: 'Logrolling', description: 'Trade low-priority for high-priority issues', whenToUse: 'Multiple issues with different priorities', riskLevel: 'low' },
          { name: 'Joint Problem Solving', description: 'Work together to find creative solutions', whenToUse: 'Complex technical/commercial issues', riskLevel: 'medium' },
        ],
        preparationChecklist: [
          'Identify all issues and priorities',
          'Research counterparty interests',
          'Develop BATNA (Best Alternative)',
          'Prepare concession strategy',
        ],
        walkAwayCriteria: ['Core requirements unmet', 'Unacceptable risk allocation', 'Bad faith negotiation'],
      },
      {
        id: 'competitive',
        name: 'Competitive / Distributive',
        description: 'Maximize own value, treat as zero-sum game',
        approach: 'competitive',
        tactics: [
          { name: 'Anchoring', description: 'Set aggressive first offer', whenToUse: 'Opening position', riskLevel: 'medium' },
          { name: 'Limited Concessions', description: 'Make small, slow concessions', whenToUse: 'Throughout negotiation', riskLevel: 'low' },
          { name: 'Take It or Leave It', description: 'Final offer pressure', whenToUse: 'Final round', riskLevel: 'high' },
        ],
        preparationChecklist: [
          'Determine reservation price',
          'Prepare strong BATNA',
          'Research market benchmarks',
          'Plan concession pattern',
        ],
        walkAwayCriteria: ['Below reservation price', 'Unacceptable terms', 'Time pressure exploited'],
      },
      {
        id: 'compromising',
        name: 'Compromising / Split the Difference',
        description: 'Meet in the middle on all issues',
        approach: 'compromising',
        tactics: [
          { name: 'Split the Difference', description: 'Propose midpoint', whenToUse: 'Stalled on single issue', riskLevel: 'low' },
          { name: 'Trade-offs', description: 'Concede on A to gain on B', whenToUse: 'Multiple issues', riskLevel: 'low' },
        ],
        preparationChecklist: [
          'Rank issues by importance',
          'Determine acceptable ranges',
          'Identify trade-off pairs',
        ],
        walkAwayCriteria: ['Core issue compromise', 'Pattern of exploitation'],
      },
    ];
  }

  async analyzeNegotiation(sessionId: string): Promise<{
    progress: number;
    issuesResolved: number;
    issuesRemaining: number;
    concessionsMade: number;
    concessionsReceived: number;
    netConcessionValue: number;
    roundsCompleted: number;
    estimatedTimeToClose: number;
    riskLevel: 'low' | 'medium' | 'high';
    recommendations: string[];
  }> {
    const session = await this.getSession(sessionId);

    const internalConcessions = session.concessions.filter(c => c.fromParty === NegotiationParty.INTERNAL);
    const counterpartyConcessions = session.concessions.filter(c => c.fromParty === NegotiationParty.COUNTERPARTY);

    const internalValue = internalConcessions.reduce((sum, c) => sum + c.value, 0);
    const counterpartyValue = counterpartyConcessions.reduce((sum, c) => sum + c.value, 0);

    const resolvedIssues = session.issues.filter(i => i.status === 'resolved').length;
    const totalIssues = session.issues.length;

    const recommendations: string[] = [];
    if (internalValue > counterpartyValue * 1.5) {
      recommendations.push('You have conceded significantly more value - consider firming position');
    }
    if (session.currentRound >= session.maxRounds * 0.8) {
      recommendations.push('Approaching max rounds - prepare final positions');
    }
    const unresolvedCriticalIssues = session.issues.filter(
      (issue) => issue.priority === 'critical' && issue.status !== 'resolved' && issue.status !== 'dropped',
    ).length;
    if (unresolvedCriticalIssues > 0) {
      recommendations.push(`${unresolvedCriticalIssues} critical issues unresolved - prioritize`);
    }

    return {
      progress: totalIssues > 0 ? (resolvedIssues / totalIssues) * 100 : 0,
      issuesResolved: resolvedIssues,
      issuesRemaining: totalIssues - resolvedIssues,
      concessionsMade: internalConcessions.length,
      concessionsReceived: counterpartyConcessions.length,
      netConcessionValue: internalValue - counterpartyValue,
      roundsCompleted: session.currentRound,
      estimatedTimeToClose: (session.maxRounds - session.currentRound) * 2, // hours
      riskLevel: internalValue > counterpartyValue * 2 ? 'high' : internalValue > counterpartyValue ? 'medium' : 'low',
      recommendations,
    };
  }

  // Helpers
  private unresolvedCriticalIssues(session: NegotiationSession): number {
    return session.issues.filter(i => i.priority === 'critical' && i.status !== 'resolved').length;
  }
}
