import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum OptimizationProblemType {
  VRP = 'vrp', // Vehicle Routing Problem
  TSP = 'tsp', // Traveling Salesman Problem
  KNAPSACK = 'knapsack',
  PORTFOLIO = 'portfolio',
  SCHEDULING = 'scheduling',
  RESOURCE_ALLOCATION = 'resource_allocation',
  SUPPLY_CHAIN = 'supply_chain',
  NETWORK_FLOW = 'network_flow',
  QUADRATIC_ASSIGNMENT = 'quadratic_assignment',
  MAX_CUT = 'max_cut',
  GRAPH_COLORING = 'graph_coloring',
  CUSTOM = 'custom',
}

export enum QuantumBackendType {
  SIMULATOR = 'simulator',
  IBM_QUANTUM = 'ibm_quantum',
  GOOGLE_CIRQ = 'google_cirq',
  RIGETTI = 'rigetti',
  IONQ = 'ionq',
  DWAVES = 'dwaves',
  AWS_BRAKET = 'aws_braket',
  AZURE_QUANTUM = 'azure_quantum',
  CUSTOM = 'custom',
}

export enum OptimizationAlgorithm {
  QAOA = 'qaoa', // Quantum Approximate Optimization Algorithm
  VQE = 'vqe', // Variational Quantum Eigensolver
  QANNEALING = 'qannealing', // Quantum Annealing
  ADIABATIC = 'adiabatic',
  HYBRID_CLASSICAL = 'hybrid_classical',
  QUANTUM_WALK = 'quantum_walk',
  GROVER = 'grover',
  CUSTOM = 'custom',
}

export enum JobStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
}

export enum ResultQuality {
  OPTIMAL = 'optimal',
  NEAR_OPTIMAL = 'near_optimal',
  FEASIBLE = 'feasible',
  INFEASIBLE = 'infeasible',
  UNKNOWN = 'unknown',
}

@Entity('quantum_optimization_jobs')
@Index(['organizationId', 'status'])
@Index(['problemType', 'status'])
@Index(['backendType', 'status'])
@Index(['createdById'])
@Index(['createdAt'])
export class QuantumOptimizationJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: OptimizationProblemType,
  })
  problemType: OptimizationProblemType;

  @Column({ type: 'jsonb', nullable: true })
  problemData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  constraints: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  objectiveFunction: Record<string, any>;

  @Column({
    type: 'enum',
    enum: QuantumBackendType,
    default: QuantumBackendType.SIMULATOR,
  })
  backendType: QuantumBackendType;

  @Column({ type: 'varchar', length: 255, nullable: true })
  backendName: string;

  @Column({ type: 'jsonb', nullable: true })
  backendConfig: Record<string, any>;

  @Column({
    type: 'enum',
    enum: OptimizationAlgorithm,
    default: OptimizationAlgorithm.QAOA,
  })
  algorithm: OptimizationAlgorithm;

  @Column({ type: 'jsonb', nullable: true })
  algorithmConfig: Record<string, any>;

  @Column({ type: 'int', default: 1 })
  numQubits: number;

  @Column({ type: 'int', default: 100 })
  maxIterations: number;

  @Column({ type: 'int', default: 1000 })
  shots: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 0.001 })
  convergenceThreshold: number;

  @Column({ type: 'int', default: 3600 })
  timeoutSeconds: number;

  @Column({
    type: 'enum',
    enum: JobStatus,
    default: JobStatus.PENDING,
  })
  status: JobStatus;

  @Column({ type: 'jsonb', nullable: true })
  result: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  bestSolution: Record<string, any>;

  @Column({ type: 'decimal', precision: 20, scale: 10, nullable: true })
  bestObjectiveValue: number;

  @Column({
    type: 'enum',
    enum: ResultQuality,
    default: ResultQuality.UNKNOWN,
  })
  resultQuality: ResultQuality;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  error: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  executionTimeSeconds: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  quantumTimeSeconds: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  classicalTimeSeconds: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  costUsd: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => QuantumOptimizationIteration, (iteration) => iteration.job)
  iterations: QuantumOptimizationIteration[];

  @OneToMany(() => QuantumOptimizationComparison, (comparison) => comparison.job)
  comparisons: QuantumOptimizationComparison[];
}

@Entity('quantum_optimization_iterations')
@Index(['jobId', 'iterationNumber'])
export class QuantumOptimizationIteration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  jobId: string;

  @ManyToOne(() => QuantumOptimizationJob, (job) => job.iterations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'job_id' })
  job: QuantumOptimizationJob;

  @Column({ type: 'int' })
  iterationNumber: number;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'decimal', precision: 20, scale: 10, nullable: true })
  objectiveValue: number;

  @Column({ type: 'jsonb', nullable: true })
  solution: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  measurements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  gradients: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  timeSeconds: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  quantumTimeSeconds: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  classicalTimeSeconds: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('quantum_optimization_comparisons')
@Index(['jobId', 'classicalAlgorithm'])
export class QuantumOptimizationComparison {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  jobId: string;

  @ManyToOne(() => QuantumOptimizationJob, (job) => job.comparisons, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'job_id' })
  job: QuantumOptimizationJob;

  @Column({ type: 'varchar', length: 100 })
  classicalAlgorithm: string;

  @Column({ type: 'jsonb', nullable: true })
  classicalConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  classicalResult: Record<string, any>;

  @Column({ type: 'decimal', precision: 20, scale: 10, nullable: true })
  classicalObjectiveValue: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  classicalTimeSeconds: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  quantumAdvantage: number;

  @Column({ type: 'jsonb', nullable: true })
  comparisonMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('quantum_backends')
@Index(['organizationId', 'type'])
@Index(['type', 'status'])
export class QuantumBackend {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: QuantumBackendType,
  })
  type: QuantumBackendType;

  @Column({ type: 'jsonb', nullable: true })
  connectionConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  credentials: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['available', 'busy', 'maintenance', 'offline', 'deprecated'],
    default: 'available',
  })
  status: string;

  @Column({ type: 'int', default: 0 })
  numQubits: number;

  @Column({ type: 'jsonb', nullable: true })
  qubitTopology: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  gateFidelities: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  coherenceTimes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  supportedGates: string[];

  @Column({ type: 'jsonb', nullable: true })
  supportedAlgorithms: string[];

  @Column({ type: 'jsonb', nullable: true })
  pricing: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  rateLimits: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  lastCalibratedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastStatusCheck: Date;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('quantum_circuits')
@Index(['organizationId', 'algorithm'])
@Index(['jobId'])
export class QuantumCircuit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  jobId: string;

  @ManyToOne(() => QuantumOptimizationJob, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'job_id' })
  job: QuantumOptimizationJob;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  circuitData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  numQubits: number;

  @Column({ type: 'int', default: 0 })
  depth: number;

  @Column({ type: 'jsonb', nullable: true })
  gateCounts: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('quantum_optimization_templates')
@Index(['organizationId', 'problemType'])
@Index(['isPublic'])
export class QuantumOptimizationTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: OptimizationProblemType,
  })
  problemType: OptimizationProblemType;

  @Column({ type: 'jsonb', nullable: true })
  problemTemplate: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  defaultAlgorithmConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  defaultBackendConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parameterRanges: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('quantum_ml_models')
@Index(['organizationId', 'type'])
export class QuantumMLModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['qnn', 'qsvm', 'qgan', 'qrl', 'custom'],
  })
  type: string;

  @Column({ type: 'jsonb', nullable: true })
  architecture: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  trainedParameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  trainingData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}