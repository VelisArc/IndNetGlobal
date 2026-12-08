import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum IntelligenceModuleType {
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  SUPPLY_CHAIN = 'supply_chain',
  FINANCE = 'finance',
  SALES = 'sales',
  OPERATIONS = 'operations',
  HR = 'hr',
  RISK = 'risk',
  COMPLIANCE = 'compliance',
  SUSTAINABILITY = 'sustainability',
  CUSTOMER = 'customer',
  LOGISTICS = 'logistics',
  MANUFACTURING = 'manufacturing',
  QUALITY = 'quality',
  PROJECT = 'project',
}

export enum IntelligenceStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PROCESSING = 'processing',
  ERROR = 'error',
  MAINTENANCE = 'maintenance',
}

@Entity('intelligence_hub')
@Index(['organization_id', 'module_type'])
@Index(['organization_id', 'status'])
export class IntelligenceHubEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @Column({
    name: 'module_type',
    type: 'enum',
    enum: IntelligenceModuleType,
  })
  module_type: IntelligenceModuleType;

  @Column({ name: 'display_name', length: 200 })
  display_name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: IntelligenceStatus,
    default: IntelligenceStatus.ACTIVE,
  })
  status: IntelligenceStatus;

  @Column({ name: 'configuration', type: 'jsonb', default: {} })
  configuration: Record<string, any>;

  @Column({ name: 'data_sources', type: 'jsonb', default: [] })
  data_sources: string[];

  @Column({ name: 'output_channels', type: 'jsonb', default: [] })
  output_channels: string[];

  @Column({ name: 'processing_schedule', nullable: true })
  processing_schedule: string;

  @Column({ name: 'last_processed_at', type: 'timestamptz', nullable: true })
  last_processed_at: Date;

  @Column({ name: 'next_scheduled_at', type: 'timestamptz', nullable: true })
  next_scheduled_at: Date;

  @Column({ name: 'health_score', type: 'decimal', precision: 5, scale: 2, default: 100 })
  health_score: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message: string;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ name: 'created_by', nullable: true })
  created_by: string;

  @Column({ name: 'updated_by', nullable: true })
  updated_by: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}