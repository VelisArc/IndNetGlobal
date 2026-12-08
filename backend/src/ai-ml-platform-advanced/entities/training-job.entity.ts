import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { DistributedTrainingJob } from './distributed-training.entity';

@Entity('training_jobs')
@Index(['distributedTrainingJobId', 'status'])
@Index(['workerId', 'status'])
export class TrainingJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  distributedTrainingJobId: string;

  @ManyToOne(() => DistributedTrainingJob, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'distributed_training_job_id' })
  distributedTrainingJob: DistributedTrainingJob;

  @Column({ length: 100 })
  workerId: string;

  @Column({ type: 'int' })
  rank: number;

  @Column({ type: 'int' })
  localRank: number;

  @Column({ type: 'int' })
  worldSize: number;

  @Column({ type: 'varchar', length: 20 })
  status: 'pending' | 'initializing' | 'running' | 'completed' | 'failed' | 'preempted' | 'restarting';

  @Column({ type: 'jsonb', nullable: true })
  assignedNode: {
    nodeName: string;
    nodeIp: string;
    gpuIds: number[];
    cpuIds: number[];
    memoryMb: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    currentLoss: number;
    currentLearningRate: number;
    epoch: number;
    step: number;
    samplesProcessed: number;
    tokensProcessed: number;
    throughputSamplesPerSec: number;
    throughputTokensPerSec: number;
    gpuUtilization: number;
    gpuMemoryUtilization: number;
    cpuUtilization: number;
    memoryUtilization: number;
    networkBytesInPerSec: number;
    networkBytesOutPerSec: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  logs: Array<{
    level: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
    message: string;
    timestamp: Date;
  }>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', default: 0 })
  restartCount: number;

  @CreateDateColumn()
  createdAt: Date;
}