import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

export enum ProcessModelType {
  PETRI_NET = 'petri_net',
  BPMN = 'bpmn',
  HEURISTICS_NET = 'heuristics_net',
  FUZZY = 'fuzzy',
  INDUCTIVE = 'inductive',
  ALPHA = 'alpha',
}

export enum ProcessModelStatus {
  DRAFT = 'draft',
  DISCOVERED = 'discovered',
  VALIDATED = 'validated',
  DEPLOYED = 'deployed',
  ARCHIVED = 'archived',
}

export enum ConformanceStatus {
  CONFORMANT = 'conformant',
  NON_CONFORMANT = 'non_conformant',
  PARTIAL = 'partial',
  UNKNOWN = 'unknown',
}

export enum EventLogStatus {
  UPLOADING = 'uploading',
  PROCESSING = 'processing',
  READY = 'ready',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

@Entity('pm_event_logs')
@Index(['name'], { unique: true })
@Index(['status'])
@Index(['sourceSystem'])
export class EventLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  sourceSystem: string; // e.g., 'SAP', 'Salesforce', 'ServiceNow', 'Custom'

  @Column({ length: 100 })
  processName: string; // e.g., 'Order-to-Cash', 'Procure-to-Pay', 'Incident Management'

  @Column({
    type: 'enum',
    enum: EventLogStatus,
    default: EventLogStatus.UPLOADING,
  })
  status: EventLogStatus;

  @Column({ type: 'jsonb', nullable: true })
  schema: {
    caseIdColumn: string;
    activityColumn: string;
    timestampColumn: string;
    resourceColumn?: string;
    lifecycleColumn?: string;
    delimiter?: string;
    additionalColumns?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalEvents?: number;
    totalCases?: number;
    uniqueActivities?: number;
    uniqueResources?: number;
    startDate?: Date;
    endDate?: Date;
    avgCaseDuration?: number; // in seconds
    medianCaseDuration?: number;
    minCaseDuration?: number;
    maxCaseDuration?: number;
    variantsCount?: number;
    completeness?: number; // 0-1
  };

  @Column({ type: 'jsonb', nullable: true })
  qualityMetrics: {
    missingTimestamps?: number;
    missingResources?: number;
    duplicateEvents?: number;
    incompleteCases?: number;
    timestampAnomalies?: number;
    score?: number; // 0-100
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    uploadedBy?: string;
    fileName?: string;
    fileSize?: number;
    format?: 'csv' | 'xes' | 'json' | 'parquet';
    delimiter?: string;
    encoding?: string;
    tags?: string[];
    complianceLabels?: string[];
  };

  @Column({ nullable: true })
  processingStartedAt: Date;

  @Column({ nullable: true })
  processingCompletedAt: Date;

  @Column({ type: 'text', nullable: true })
  processingError: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @OneToMany(() => ProcessModelEntity, (model) => model.eventLog)
  models: ProcessModelEntity[];

  @OneToMany(() => ConformanceCheckEntity, (check) => check.eventLog)
  conformanceChecks: ConformanceCheckEntity[];

  @OneToMany(() => ProcessVariantEntity, (variant) => variant.eventLog)
  variants: ProcessVariantEntity[];
}

@Entity('pm_process_models')
@Index(['eventLogId', 'name'], { unique: true })
@Index(['type', 'status'])
export class ProcessModelEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ProcessModelType,
    default: ProcessModelType.INDUCTIVE,
  })
  type: ProcessModelType;

  @Column({
    type: 'enum',
    enum: ProcessModelStatus,
    default: ProcessModelStatus.DRAFT,
  })
  status: ProcessModelStatus;

  @Column({ type: 'jsonb', nullable: true })
  modelData: {
    // Petri net representation
    places?: Array<{ id: string; name: string; initial?: boolean; final?: boolean }>;
    transitions?: Array<{ id: string; name: string; label?: string; invisible?: boolean }>;
    arcs?: Array<{ id: string; source: string; target: string; weight?: number }>;
    // BPMN representation
    bpmnXml?: string;
    // Heuristics net
    dependencyMatrix?: Record<string, Record<string, number>>;
    // Inductive miner
    processTree?: any;
  };

  @Column({ type: 'jsonb', nullable: true })
  discoveryParameters: {
    noiseThreshold?: number;
    frequencyThreshold?: number;
    activityFilter?: string[];
    caseFilter?: Record<string, any>;
    algorithmSpecific?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  qualityMetrics: {
    fitness?: number; // 0-1
    precision?: number; // 0-1
    generalization?: number; // 0-1
    simplicity?: number; // 0-1
    fScore?: number; // harmonic mean of fitness and precision
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    placesCount?: number;
    transitionsCount?: number;
    arcsCount?: number;
    reachableMarkings?: number;
    deadTransitions?: number;
    implicitPlaces?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    discoveredBy?: string;
    algorithm?: string;
    algorithmVersion?: string;
    tags?: string[];
    documentationUrl?: string;
  };

  @Column({ nullable: true })
  discoveredAt: Date;

  @Column({ nullable: true })
  validatedAt: Date;

  @Column({ nullable: true })
  deployedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => EventLogEntity, (log) => log.models, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'eventLogId' })
  eventLog: EventLogEntity;

  @Column({ name: 'eventLogId' })
  eventLogId: string;

  @OneToMany(() => ConformanceCheckEntity, (check) => check.processModel)
  conformanceChecks: ConformanceCheckEntity[];

  @OneToMany(() => ProcessSimulationEntity, (sim) => sim.processModel)
  simulations: ProcessSimulationEntity[];
}

@Entity('pm_process_variants')
@Index(['eventLogId', 'variantId'], { unique: true })
@Index(['frequency'])
export class ProcessVariantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  variantId: string; // Hash or identifier of the variant

  @Column({ type: 'jsonb' })
  activities: string[]; // Ordered list of activities

  @Column({ type: 'jsonb', nullable: true })
  transitions: Array<{
    from: string;
    to: string;
    frequency: number;
    avgDuration?: number;
  }>;

  @Column()
  frequency: number; // Number of cases following this variant

  @Column()
  percentage: number; // Percentage of total cases

  @Column({ nullable: true })
  avgDuration: number; // Average case duration in seconds

  @Column({ nullable: true })
  medianDuration: number;

  @Column({ nullable: true })
  minDuration: number;

  @Column({ nullable: true })
  maxDuration: number;

  @Column({ type: 'jsonb', nullable: true })
  resources: string[]; // Unique resources involved

  @Column({ type: 'jsonb', nullable: true })
  attributes: Record<string, any>; // Case attributes for this variant

  @Column({ nullable: true })
  firstOccurrence: Date;

  @Column({ nullable: true })
  lastOccurrence: Date;

  @CreateDateColumn()
  createdAt: Date;

  // Relations
  @ManyToOne(() => EventLogEntity, (log) => log.variants, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'eventLogId' })
  eventLog: EventLogEntity;

  @Column({ name: 'eventLogId' })
  eventLogId: string;
}

@Entity('pm_conformance_checks')
@Index(['eventLogId', 'processModelId'])
@Index(['status'])
@Index(['executedAt'])
export class ConformanceCheckEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'eventLogId' })
  eventLogId: string;

  @Column({ name: 'processModelId' })
  processModelId: string;

  @Column({
    type: 'enum',
    enum: ConformanceStatus,
    default: ConformanceStatus.UNKNOWN,
  })
  status: ConformanceStatus;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    alignmentAlgorithm?: 'token_replay' | 'alignment' | 'heuristic';
    costModel?: Record<string, number>;
    maxAlignments?: number;
    timeoutSeconds?: number;
    caseFilter?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  results: {
    totalCases?: number;
    conformantCases?: number;
    nonConformantCases?: number;
    fitness?: number;
    precision?: number;
    avgFitness?: number;
    avgPrecision?: number;
    deviations?: Array<{
      type: 'missing' | 'extra' | 'wrong_order' | 'skipped' | 'rework' | 'loop';
      activity?: string;
      expectedActivity?: string;
      caseId?: string;
      position?: number;
      severity: 'low' | 'medium' | 'high' | 'critical';
      count: number;
      description: string;
    }>;
    caseResults?: Array<{
      caseId: string;
      status: ConformanceStatus;
      fitness: number;
      deviations: Array<{
        type: string;
        activity: string;
        description: string;
      }>;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    executionTimeMs?: number;
    memoryUsedMb?: number;
    alignmentsComputed?: number;
  };

  @Column({ nullable: true })
  executedAt: Date;

  @Column({ nullable: true })
  executedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  // Relations
  @ManyToOne(() => EventLogEntity, (log) => log.conformanceChecks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'eventLogId' })
  eventLog: EventLogEntity;

  @ManyToOne(() => ProcessModelEntity, (model) => model.conformanceChecks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'processModelId' })
  processModel: ProcessModelEntity;
}

@Entity('pm_process_simulations')
@Index(['processModelId', 'status'])
export class ProcessSimulationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'processModelId' })
  processModelId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['monte_carlo', 'discrete_event', 'what_if', 'optimization'],
    default: 'monte_carlo',
  })
  simulationType: string;

  @Column({ type: 'jsonb' })
  parameters: {
    numCases?: number;
    duration?: number; // simulation time
    resourcePools?: Array<{
      name: string;
      capacity: number;
      costPerHour?: number;
      schedule?: {
        type: 'fixed' | 'shift' | 'calendar';
        config: Record<string, any>;
      };
    }>;
    arrivalRate?: {
      type: 'constant' | 'poisson' | 'distribution';
      config: Record<string, any>;
    };
    processingTimes?: Record<string, {
      type: 'constant' | 'normal' | 'exponential' | 'uniform' | 'distribution';
      config: Record<string, any>;
    }>;
    routingProbabilities?: Record<string, Record<string, number>>;
    whatIfChanges?: Array<{
      type: 'add_resource' | 'remove_resource' | 'change_capacity' | 'change_processing_time' | 'add_activity' | 'remove_activity' | 'change_routing';
      config: Record<string, any>;
    }>;
  };

  @Column({
    type: 'enum',
    enum: ['pending', 'running', 'completed', 'failed', 'cancelled'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  results: {
    totalCasesCompleted?: number;
    avgCycleTime?: number;
    medianCycleTime?: number;
    throughputPerHour?: number;
    resourceUtilization?: Record<string, {
      utilization: number;
      avgQueueLength: number;
      maxQueueLength: number;
      idleTime: number;
      busyTime: number;
      cost?: number;
    }>;
    bottlenecks?: Array<{
      activity: string;
      avgWaitTime: number;
      maxWaitTime: number;
      queueLength: number;
    }>;
    costAnalysis?: {
      totalCost: number;
      costPerCase: number;
      resourceCosts: Record<string, number>;
    };
    kpiComparison?: Record<string, {
      baseline: number;
      simulated: number;
      change: number;
      changePercent: number;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    executionTimeMs?: number;
    eventsProcessed?: number;
    statesExplored?: number;
  };

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @ManyToOne(() => ProcessModelEntity, (model) => model.simulations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'processModelId' })
  processModel: ProcessModelEntity;
}

@Entity('pm_process_analytics')
@Index(['eventLogId', 'analysisType'])
@Index(['executedAt'])
export class ProcessAnalyticsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'eventLogId' })
  eventLogId: string;

  @Column({
    type: 'enum',
    enum: [
      'performance',
      'bottleneck',
      'rework',
      'compliance',
      'resource',
      'variant',
      'social_network',
      'decision_point',
      'predictive',
      'root_cause',
    ],
  })
  analysisType: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  visualizations: Array<{
    type: 'chart' | 'graph' | 'heatmap' | 'sankey' | 'timeline' | 'dashboard';
    config: Record<string, any>;
    data: any;
  }>;

  @Column({ nullable: true })
  executedAt: Date;

  @Column({ nullable: true })
  executedBy: string;

  @CreateDateColumn()
  createdAt: Date;
}