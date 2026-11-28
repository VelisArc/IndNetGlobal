import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { ErpIntegration } from './erp-integration.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum MappingType {
  FIELD = 'field',
  VALUE = 'value',
  TRANSFORMATION = 'transformation',
  LOOKUP = 'lookup',
}

export enum MappingDirection {
  ERP_TO_PLATFORM = 'erp_to_platform',
  PLATFORM_TO_ERP = 'platform_to_erp',
  BIDIRECTIONAL = 'bidirectional',
}

@Entity('erp_mappings')
@Index(['integration_id', 'entity_type', 'platform_field'])
@Unique(['integration_id', 'entity_type', 'platform_field', 'direction'])
export class ErpMapping {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'integration_id' })
  integration_id: string;

  @ManyToOne(() => ErpIntegration, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'integration_id' })
  integration: ErpIntegration;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'entity_type', length: 50 })
  entity_type: string;

  @Column({ name: 'platform_field', length: 100 })
  platform_field: string;

  @Column({ name: 'erp_field', length: 100 })
  erp_field: string;

  @Column({ name: 'erp_table', length: 100, nullable: true })
  erp_table: string;

  @Column({ type: 'enum', enum: MappingType, default: MappingType.FIELD })
  type: MappingType;

  @Column({ type: 'enum', enum: MappingDirection, default: MappingDirection.BIDIRECTIONAL })
  direction: MappingDirection;

  @Column({ name: 'is_required', default: false })
  is_required: boolean;

  @Column({ name: 'is_primary_key', default: false })
  is_primary_key: boolean;

  @Column({ name: 'default_value', nullable: true })
  default_value: string;

  @Column({ name: 'transformation', type: 'jsonb', nullable: true })
  transformation: {
    type: 'direct' | 'format' | 'lookup' | 'formula' | 'conditional' | 'script';
    config: Record<string, any>;
  };

  @Column({ name: 'lookup_values', type: 'jsonb', nullable: true })
  lookup_values: Record<string, string>;

  @Column({ name: 'validation_rules', type: 'jsonb', nullable: true })
  validation_rules: Array<{
    type: 'required' | 'format' | 'range' | 'custom';
    config: Record<string, any>;
    error_message: string;
  }>;

  @Column({ name: 'priority', default: 100 })
  priority: number;

  @Column({ name: 'is_active', default: true })
  is_active: boolean;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}