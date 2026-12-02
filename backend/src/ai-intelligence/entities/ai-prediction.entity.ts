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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AiModel } from './ai-model.entity';

export enum AiPredictionStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  EXPIRED = 'expired',
}

export enum AiPredictionTargetType {
  PRODUCT = 'product',
  SUPPLIER = 'supplier',
  PURCHASE_ORDER = 'purchase_order',
  INVENTORY_ITEM = 'inventory_item',
  CATEGORY = 'category',
  ORGANIZATION = 'organization',
  CONTRACT = 'contract',
  SHIPMENT = 'shipment',
  INVOICE = 'invoice',
  CUSTOM = 'custom',
}

@Entity('ai_predictions')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'target_type', 'target_id'])
@Index(['model_id', 'created_at'])
@Index(['organization_id', 'created_at'])
export class AiPrediction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  model_id: string;

  @ManyToOne(() => AiModel)
  @JoinColumn({ name: 'model_id' })
  model: AiModel;

  @Column({ type: 'simple-enum', enum: AiPredictionTargetType })
  target_type: AiPredictionTargetType;

  @Column({ type: 'uuid' })
  target_id: string;

  @Column({ type: 'simple-enum', enum: AiPredictionStatus, default: AiPredictionStatus.PENDING })
  status: AiPredictionStatus;

  @Column({ type: 'simple-json', nullable: true })
  input_features: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  prediction_result: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  confidence_score: number;

  @Column({ type: 'simple-json', nullable: true })
  explanation: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  shap_values: Record<string, any>;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: 'uuid', nullable: true })
  requested_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'requested_by' })
  requester: User;

  @Column({ type: 'boolean', default: false })
  is_batch: boolean;

  @Column({ type: 'uuid', nullable: true })
  batch_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}