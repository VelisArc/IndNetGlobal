import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, OneToMany, ManyToOne, JoinColumn } from 'typeorm';
import { TrainingJob } from './training-job.entity';
import { TrainingCluster, ClusterType } from './training-cluster.entity';
// Sub-entities live in their own files and are re-exported here for the entity barrel.
export { TrainingJob } from './training-job.entity';
export { TrainingCluster, ClusterType } from './training-cluster.entity';

export enum DistributedTrainingStrategy {
  DATA_PARALLEL = 'data_parallel',
  MODEL_PARALLEL = 'model_parallel',
  PIPELINE_PARALLEL = 'pipeline_parallel',
  TENSOR_PARALLEL = 'tensor_parallel',
  SEQUENCE_PARALLEL = 'sequence_parallel',
  ZERO = 'zero',
  FSDP = 'fsdp',
  DEEPSPEED = 'deepspeed',
  MEGATRON = 'megatron',
  HOROVOD = 'horovod',
  RAY = 'ray',
  CUSTOM = 'custom',
}

export enum DistributedTrainingStatus {
  PENDING = 'pending',
  PROVISIONING = 'provisioning',
  INITIALIZING = 'initializing',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PREEMPTED = 'preempted',
}

@Entity('distributed_training_jobs')
@Index(['name', 'organizationId'], { unique: true })
@Index(['strategy', 'status'])
@Index(['clusterId', 'status'])
@Index(['status', 'createdAt'])
@Index(['createdBy', 'createdAt'])
export class DistributedTrainingJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  clusterId: string;

  @ManyToOne(() => TrainingCluster, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cluster_id' })
  cluster: TrainingCluster;

  @Column({
    type: 'enum',
    enum: DistributedTrainingStrategy,
  })
  strategy: DistributedTrainingStrategy;

  @Column({
    type: 'enum',
    enum: DistributedTrainingStatus,
    default: DistributedTrainingStatus.PENDING,
  })
  status: DistributedTrainingStatus;

  @Column({ type: 'jsonb' })
  model: {
    architecture: string;
    framework: 'PYTORCH' | 'TENSORFLOW' | 'JAX' | 'MXNET' | 'HUGGINGFACE' | 'CUSTOM';
    frameworkVersion: string;
    modelConfig: Record<string, any>;
    checkpointPath?: string;
    pretrainedModelPath?: string;
    modelSizeParams: number;
    modelSizeMb: number;
  };

  @Column({ type: 'jsonb' })
  dataset: {
    trainDataSource: {
      type: 'TABLE' | 'VIEW' | 'QUERY' | 'FILE' | 'STREAM' | 'DATASET_VERSION';
      connectionId?: string;
      tableName?: string;
      query?: string;
      filePath?: string;
      datasetVersionId?: string;
      format?: 'csv' | 'parquet' | 'json' | 'avro' | 'orc' | 'tfrecord' | 'webdataset';
    };
    validationDataSource?: {
      type: 'TABLE' | 'VIEW' | 'QUERY' | 'FILE' | 'STREAM' | 'DATASET_VERSION';
      connectionId?: string;
      tableName?: string;
      query?: string;
      filePath?: string;
      datasetVersionId?: string;
      format?: 'csv' | 'parquet' | 'json' | 'avro' | 'orc' | 'tfrecord' | 'webdataset';
    };
    dataLoading: {
      batchSizePerWorker: number;
      numWorkers: number;
      prefetchFactor: number;
      pinMemory: boolean;
      persistentWorkers: boolean;
      shuffle: boolean;
      seed?: number;
    };
    preprocessing?: {
      tokenization?: Record<string, any>;
      augmentation?: Record<string, any>;
      normalization?: Record<string, any>;
    };
  };

  @Column({ type: 'jsonb' })
  trainingConfig: {
    epochs: number;
    maxSteps?: number;
    optimizer: {
      type: 'AdamW' | 'Adam' | 'SGD' | 'Adafactor' | 'LAMB' | 'Novograd' | 'RMSprop' | 'Custom';
      learningRate: number;
      weightDecay: number;
      betas?: [number, number];
      eps?: number;
      momentum?: number;
      nesterov?: boolean;
      customConfig?: Record<string, any>;
    };
    scheduler: {
      type: 'cosine' | 'linear' | 'polynomial' | 'constant' | 'cosine_with_restarts' | 'inverse_sqrt' | 'reduce_on_plateau' | 'custom';
      warmupSteps: number;
      warmupRatio?: number;
      minLrRatio?: number;
      customConfig?: Record<string, any>;
    };
    gradientAccumulationSteps: number;
    maxGradNorm: number;
    fp16: boolean;
    bf16: boolean;
    tf32: boolean;
    gradientCheckpointing: boolean;
    activationCheckpointing: boolean;
    compileModel: boolean;
  };

  @Column({ type: 'jsonb' })
  parallelism: {
    dataParallelSize: number;
    tensorParallelSize: number;
    pipelineParallelSize: number;
    sequenceParallelSize: number;
    expertParallelSize?: number;
    zeroStage?: 1 | 2 | 3;
    offloadOptimizer?: boolean;
    offloadParam?: boolean;
    offloadToCpu?: boolean;
    offloadToNvme?: boolean;
  };

  @Column({ type: 'jsonb' })
  resources: {
    numNodes: number;
    gpusPerNode: number;
    gpuType?: string;
    cpuPerWorker: number;
    memoryPerWorkerGb: number;
    storagePerWorkerGb: number;
    networkGbps: number;
    sharedMemoryGb?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  communication: {
    backend: 'NCCL' | 'GLOO' | 'MPI' | 'CCL' | 'CUDA_IPC';
    initMethod?: 'env' | 'tcp' | 'shared_file' | 'mpi';
    masterAddr?: string;
    masterPort?: number;
    timeoutSeconds: number;
    bucketCapMb: number;
    findUnusedParameters: boolean;
    broadcastBuffers: boolean;
    staticGraph: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  checkpointing: {
    enabled: boolean;
    intervalSteps: number;
    intervalSeconds?: number;
    maxCheckpoints: number;
    saveOptimizer: boolean;
    saveScheduler: boolean;
    saveRngState: boolean;
    storagePath: string;
    asyncSave: boolean;
    compression?: 'none' | 'gzip' | 'zstd' | 'lz4';
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoring: {
    logIntervalSteps: number;
    logIntervalSeconds?: number;
    tensorboardEnabled: boolean;
    tensorboardPath?: string;
    wandbEnabled: boolean;
    wandbProject?: string;
    wandbEntity?: string;
    mlflowEnabled: boolean;
    mlflowExperiment?: string;
    prometheusEnabled: boolean;
    prometheusPort?: number;
    customMetrics?: string[];
    alertOnLossSpike: boolean;
    lossSpikeThreshold?: number;
    alertOnGradientExplosion: boolean;
    gradientNormThreshold?: number;
    alertOnNanLoss: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  faultTolerance: {
    maxRestarts: number;
    restartWindowSeconds: number;
    autoRestart: boolean;
    elasticTraining: boolean;
    minNodes: number;
    maxNodes: number;
    nodeFailureTimeoutSeconds: number;
    jobRecoveryTimeoutSeconds: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  currentState: {
    epoch: number;
    step: number;
    globalStep: number;
    samplesProcessed: number;
    tokensProcessed: number;
    currentLoss: number;
    currentLearningRate: number;
    epochStartTime: Date;
    stepStartTime: Date;
    estimatedTimeRemaining: number;
    throughputSamplesPerSec: number;
    throughputTokensPerSec: number;
    gpuUtilization: number;
    gpuMemoryUtilization: number;
    cpuUtilization: number;
    memoryUtilization: number;
    networkUtilization: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  bestMetrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  finalMetrics: Record<string, number>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => TrainingJob, (job) => job.distributedTrainingJob)
  trainingJobs: TrainingJob[];
}

