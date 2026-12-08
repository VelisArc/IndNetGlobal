import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  Index,
  JoinColumn,
} from 'typeorm';
import { MLModel } from './ml-model.entity';

export enum MLModelVersionStatus {
  PENDING = 'pending',
  PASSED = 'passed',
  FAILED = 'failed',
  DEPLOYED = 'deployed',
  ARCHIVED = 'archived',
}

@Entity('ml_model_versions')
@Index(['organizationId', 'status'])
export class MLModelVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  modelId: string;

  @ManyToOne(() => MLModel, (model) => model.version)
  @JoinColumn({ name: 'modelId' })
  model: MLModel;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'int' })
  version: number;

  @Column({ nullable: true })
  modelPath: string;

  @Column({ nullable: true })
  artifactPath: string;

  @Column({ nullable: true })
  checkpointPath: string;

  @Column({ type: 'enum', enum: MLModelVersionStatus, default: MLModelVersionStatus.PENDING })
  status: MLModelVersionStatus;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, number>;

  @Column({ nullable: true })
  trainedById: string;

  @Column({ nullable: true })
  trainedAt: Date;

  @Column({ nullable: true })
  approvedById: string;

  @Column({ nullable: true })
  approvedAt: Date;

  @Column({ nullable: true })
  approvalNotes: string;

  @Column({ nullable: true })
  deployedById: string;

  @Column({ nullable: true })
  deployedAt: Date;

  @Column({ type: 'simple-json', nullable: true })
  deploymentConfig: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ nullable: true })
  createdAt: Date;

  @Column({ nullable: true })
  updatedAt: Date;
}