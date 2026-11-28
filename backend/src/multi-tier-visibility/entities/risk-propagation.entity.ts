import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum RiskEventType {
  SUPPLIER_FAILURE = 'supplier_failure',
  QUALITY_ISSUE = 'quality_issue',
  DELAY = 'delay',
  FINANCIAL_DISTRESS = 'financial_distress',
  NATURAL_DISASTER = 'natural_disaster',
  GEOPOLITICAL = 'geopolitical',
  CYBER_ATTACK = 'cyber_attack',
  REGULATORY_CHANGE = 'regulatory_change',
  DEMAND_SHOCK = 'demand_shock',
  CAPACITY_CONSTRAINT = 'capacity_constraint',
  LOGISTICS_DISRUPTION = 'logistics_disruption',
  ESG_INCIDENT = 'esg_incident',
  INTELLECTUAL_PROPERTY = 'intellectual_property',
  LABOR_DISPUTE = 'labor_dispute',
}

export enum PropagationDirection {
  UPSTREAM = 'upstream', // Toward raw materials
  DOWNSTREAM = 'downstream', // Toward customers
  LATERAL = 'lateral', // Same tier
  BIDIRECTIONAL = 'bidirectional',
}

export enum ImpactSeverity {
  NEGLIGIBLE = 'negligible',
  MINOR = 'minor',
  MODERATE = 'moderate',
  MAJOR = 'major',
  SEVERE = 'severe',
  CATASTROPHIC = 'catastrophic',
}

export interface RiskEvent {
  id: string;
  type: RiskEventType;
  title: string;
  description: string;
  sourceNodeId: string;
  detectedAt: Date;
  severity: ImpactSeverity;
  probability: number; // 0-1
  estimatedDuration: number; // days
  affectedProducts: string[];
  affectedRegions: string[];
  rootCause?: string;
  earlyWarnings: string[];
}

export interface PropagationPath {
  pathId: string;
  nodes: Array<{
    nodeId: string;
    nodeName: string;
    tier: string;
    arrivalTime: number; // days from source
    impactAtNode: {
      severity: ImpactSeverity;
      probability: number;
      description: string;
    };
    mitigationOptions: string[];
  }>;
  totalPaths: number;
  criticalPath: string[];
  timeToCustomer: number; // days
}

export interface MitigationStrategy {
  id: string;
  name: string;
  type: 'preventive' | 'detective' | 'corrective' | 'recovery';
  description: string;
  applicableNodes: string[];
  cost: number;
  implementationTime: number; // days
  effectiveness: number; // 0-1
  reducesProbability: number; // 0-1
  reducesImpact: number; // 0-1
  prerequisites: string[];
  status: 'proposed' | 'approved' | 'implementing' | 'active' | 'completed';
}

export interface RiskPropagationResult {
  eventId: string;
  simulatedAt: Date;
  scenarios: Array<{
    scenarioId: string;
    name: string;
    probability: number;
    propagationPaths: PropagationPath[];
    aggregatedImpact: {
      nodesAffected: number;
      tiersAffected: string[];
      maxSeverity: ImpactSeverity;
      estimatedCost: number;
      estimatedDelay: number; // days
      revenueAtRisk: number;
    };
    mitigationResults: Array<{
      strategyId: string;
      riskReduction: number;
      costBenefitRatio: number;
    }>;
  }>;
  recommendations: Array<{
    priority: number;
    action: string;
    rationale: string;
    estimatedBenefit: number;
  }>;
}

@Entity('risk_propagations')
@Index(['organizationId', 'eventType'])
@Index(['organizationId', 'status'])
@Index(['sourceNodeId'])
export class RiskPropagationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ name: 'event_type', type: 'enum', enum: RiskEventType })
  eventType: RiskEventType;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ name: 'source_node_id' })
  sourceNodeId: string;

  @Column({ type: 'jsonb' })
  event: RiskEvent;

  @Column({ type: 'enum', enum: PropagationDirection, default: PropagationDirection.DOWNSTREAM })
  direction: PropagationDirection;

  @Column({ name: 'max_tiers', default: 3 })
  maxTiers: number;

  @Column({ name: 'simulation_config', type: 'jsonb', nullable: true })
  simulationConfig: {
    monteCarloRuns: number;
    confidenceLevel: number;
    timeHorizonDays: number;
    includeSecondaryEffects: boolean;
    includeMitigations: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  result: RiskPropagationResult;

  @Column({ name: 'status', default: 'pending' })
  status: 'pending' | 'running' | 'completed' | 'failed';

  @Column({ name: 'progress_percent', default: 0 })
  progressPercent: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
