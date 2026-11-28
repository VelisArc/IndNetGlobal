import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { DigitalTwinEntity } from './digital-twin.entity';

export enum SimulationType {
  DISCRETE_EVENT = 'discrete_event',
  CONTINUOUS = 'continuous',
  AGENT_BASED = 'agent_based',
  MONTE_CARLO = 'monte_carlo',
  SYSTEM_DYNAMICS = 'system_dynamics',
  FINITE_ELEMENT = 'finite_element',
  CFD = 'cfd',
  THERMAL = 'thermal',
  STRUCTURAL = 'structural',
  MULTI_PHYSICS = 'multi_physics',
  OPTIMIZATION = 'optimization',
  WHAT_IF = 'what_if',
  TRAINING = 'training',
  DIGITAL_THREAD = 'digital_thread',
}

export enum SimulationStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  VALIDATING = 'validating',
}

export enum SimulationMode {
  REAL_TIME = 'real_time',
  FASTER_THAN_REAL_TIME = 'faster_than_real_time',
  SLOWER_THAN_REAL_TIME = 'slower_than_real_time',
  STEP_BY_STEP = 'step_by_step',
  BATCH = 'batch',
}

export interface SimulationParameters {
  startTime: number;
  endTime: number;
  timeStep: number;
  randomSeed?: number;
  warmupPeriod?: number;
  replications?: number;
  confidenceLevel?: number;
  outputVariables?: string[];
  inputScenarios?: Record<string, any>[];
  modelParameters?: Record<string, any>;
  boundaryConditions?: Record<string, any>;
  initialConditions?: Record<string, any>;
}

export interface SimulationResults {
  summary: {
    duration: number;
    replicationsCompleted: number;
    status: string;
  };
  kpis: Record<string, {
    mean: number;
    stdDev: number;
    min: number;
    max: number;
    percentiles: Record<string, number>;
    confidenceInterval?: { lower: number; upper: number };
  }>;
  timeSeries?: Record<string, Array<{ time: number; value: number }>>;
  events?: Array<{
    time: number;
    type: string;
    description: string;
    data?: Record<string, any>;
  }>;
  animations?: Array<{
    frame: number;
    timestamp: number;
    assetStates: Record<string, Record<string, any>>;
  }>;
  exportFiles?: Array<{
    name: string;
    format: 'csv' | 'json' | 'parquet' | 'hdf5' | 'vtk';
    url: string;
    sizeBytes: number;
  }>;
  validationMetrics?: {
    accuracy?: number;
    precision?: number;
    recall?: number;
    f1Score?: number;
    mae?: number;
    rmse?: number;
    mape?: number;
  };
}

export interface SimulationConfiguration {
  engine: 'anylogic' | 'simio' | 'flexsim' | 'arena' | 'plant_simulation' | 'custom_python' | 'custom_julia' | 'omnetpp' | 'ns3' | 'gazebo' | 'mujoco' | 'isaac_sim' | 'unity' | 'unreal';
  engineVersion?: string;
  modelFile?: string;
  modelRepository?: string;
  dockerImage?: string;
  computeResources?: {
    cpuCores: number;
    memoryGb: number;
    gpuCount?: number;
    gpuType?: string;
  };
  parallelization?: {
    enabled: boolean;
    maxWorkers: number;
    strategy: 'replication' | 'scenario' | 'time_partition';
  };
  checkpointing?: {
    enabled: boolean;
    intervalMinutes: number;
    storagePath: string;
  };
  outputConfiguration?: {
    formats: string[];
    compression: boolean;
    samplingRate?: number;
  };
}

@Entity('digital_twin_simulations')
@Index(['digitalTwinId', 'status'])
@Index(['digitalTwinId', 'type'])
@Index(['createdBy', 'createdAt'])
export class DigitalTwinSimulationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'digital_twin_id' })
  digitalTwinId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: SimulationType })
  type: SimulationType;

  @Column({ type: 'enum', enum: SimulationStatus, default: SimulationStatus.PENDING })
  status: SimulationStatus;

  @Column({ type: 'enum', enum: SimulationMode, default: SimulationMode.BATCH })
  mode: SimulationMode;

  @Column({ type: 'jsonb' })
  parameters: SimulationParameters;

  @Column({ type: 'jsonb', nullable: true })
  configuration: SimulationConfiguration;

  @Column({ type: 'jsonb', nullable: true })
  results: SimulationResults;

  @Column({ name: 'progress_percent', default: 0 })
  progressPercent: number;

  @Column({ name: 'current_step', default: 0 })
  currentStep: number;

  @Column({ name: 'total_steps', nullable: true })
  totalSteps: number;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date;

  @Column({ name: 'execution_time_seconds', nullable: true })
  executionTimeSeconds: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'job_id', nullable: true })
  jobId: string;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @Column({ name: 'is_template', default: false })
  isTemplate: boolean;

  @Column({ name: 'template_id', nullable: true })
  templateId: string;

  @Column({ name: 'parent_simulation_id', nullable: true })
  parentSimulationId: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date;

  @ManyToOne(() => DigitalTwinEntity, (twin) => twin.simulations)
  @JoinColumn({ name: 'digital_twin_id' })
  digitalTwin: DigitalTwinEntity;
}
