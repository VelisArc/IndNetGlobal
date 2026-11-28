import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { ProcessInstanceEntity } from './process-instance.entity';
import { ProcessVariantEntity } from './process-variant.entity';

export enum ProcessModelType {
  PURCHASE_TO_PAY = 'purchase_to_pay',
  ORDER_TO_CASH = 'order_to_cash',
  PROCUREMENT = 'procurement',
  INVENTORY_MANAGEMENT = 'inventory_management',
  WAREHOUSE_OPERATIONS = 'warehouse_operations',
  TRANSPORTATION = 'transportation',
  SUPPLIER_ONBOARDING = 'supplier_onboarding',
  CONTRACT_MANAGEMENT = 'contract_management',
  QUALITY_CONTROL = 'quality_control',
  RETURNS_MANAGEMENT = 'returns_management',
  CUSTOM = 'custom',
}

export enum ProcessModelStatus {
  DRAFT = 'draft',
  DISCOVERING = 'discovering',
  DISCOVERED = 'discovered',
  VALIDATING = 'validating',
  VALIDATED = 'validated',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
}

export interface ProcessModelGraph {
  nodes: Array<{
    id: string;
    label: string;
    type: 'start' | 'end' | 'activity' | 'decision' | 'parallel' | 'loop';
    position: { x: number; y: number };
    metadata?: Record<string, any>;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    label?: string;
    condition?: string;
    probability?: number;
    metadata?: Record<string, any>;
  }>;
}

export interface ProcessModelMetrics {
  totalInstances: number;
  activeInstances: number;
  completedInstances: number;
  avgDuration: number;
  medianDuration: number;
  minDuration: number;
  maxDuration: number;
  throughput: number; // instances per day
  automationRate: number;
  complianceRate: number;
  reworkRate: number;
  bottleneckActivities: Array<{
    activityId: string;
    activityName: string;
    avgWaitTime: number;
    frequency: number;
  }>;
}

@Entity('process_models')
@Index(['organizationId', 'type'])
@Index(['organizationId', 'status'])
export class ProcessModelEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ProcessModelType })
  type: ProcessModelType;

  @Column({ type: 'enum', enum: ProcessModelStatus, default: ProcessModelStatus.DRAFT })
  status: ProcessModelStatus;

  @Column({ type: 'jsonb', nullable: true })
  graph: ProcessModelGraph;

  @Column({ type: 'jsonb', nullable: true })
  metrics: ProcessModelMetrics;

  @Column({ name: 'discovery_config', type: 'jsonb', nullable: true })
  discoveryConfig: {
    eventLogSource: string;
    caseIdColumn: string;
    activityColumn: string;
    timestampColumn: string;
    resourceColumn?: string;
    filters?: Record<string, any>;
    timeRange?: { from: string; to: string };
  };

  @Column({ name: 'conformance_config', type: 'jsonb', nullable: true })
  conformanceConfig: {
    enabled: boolean;
    threshold: number;
    checkFrequency: 'realtime' | 'hourly' | 'daily' | 'weekly';
    alertOnDeviation: boolean;
  };

  @Column({ name: 'version', default: '1.0.0' })
  version: string;

  @Column({ name: 'previous_version_id', nullable: true })
  previousVersionId: string;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @Column({ name: 'validated_by', nullable: true })
  validatedBy: string;

  @Column({ name: 'validated_at', type: 'timestamptz', nullable: true })
  validatedAt: Date;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ProcessInstanceEntity, (instance) => instance.processModel)
  instances: ProcessInstanceEntity[];

  @OneToMany(() => ProcessVariantEntity, (variant) => variant.processModel)
  variants: ProcessVariantEntity[];
}
