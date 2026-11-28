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
import { IntegrationEntity } from './integration.entity';

export enum TransformationType {
  MAP = 'map',
  FILTER = 'filter',
  AGGREGATE = 'aggregate',
  FORMAT = 'format',
  ENRICH = 'enrich',
  VALIDATE = 'validate',
  CUSTOM = 'custom',
}

export enum TransformationDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
  BIDIRECTIONAL = 'bidirectional',
}

@Entity('transformations')
@Index(['integration_id', 'direction'])
@Index(['type', 'is_active'])
export class TransformationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  integration_id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: TransformationType,
  })
  type: TransformationType;

  @Column({
    type: 'enum',
    enum: TransformationDirection,
    default: TransformationDirection.INBOUND,
  })
  direction: TransformationDirection;

  @Column({ type: 'jsonb', default: {} })
  source_schema: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  target_schema: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  mapping_rules: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  conditions: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  custom_code: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'int', default: 0 })
  execution_count: number;

  @Column({ type: 'int', default: 0 })
  error_count: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => IntegrationEntity)
  @JoinColumn({ name: 'integration_id' })
  integration: IntegrationEntity;
}
