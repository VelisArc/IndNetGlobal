import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum LineageDirection {
  UPSTREAM = 'upstream',
  DOWNSTREAM = 'downstream',
  BIDIRECTIONAL = 'bidirectional',
}

export enum LineageType {
  TRANSFORMATION = 'transformation',
  AGGREGATION = 'aggregation',
  FILTERING = 'filtering',
  JOIN = 'join',
  COPY = 'copy',
  DERIVATION = 'derivation',
  EXTERNAL = 'external',
}

@Entity('dg_data_lineage')
@Index(['organization_id', 'source_system', 'source_entity'])
@Index(['organization_id', 'target_system', 'target_entity'])
@Index(['organization_id', 'type'])
export class DataLineage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'lineage_code', length: 50 })
  lineage_code: string;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: LineageType })
  type: LineageType;

  @Column({ type: 'enum', enum: LineageDirection, default: LineageDirection.DOWNSTREAM })
  direction: LineageDirection;

  @Column({ name: 'source_system', length: 255 })
  source_system: string;

  @Column({ name: 'source_entity', length: 255 })
  source_entity: string;

  @Column({ name: 'source_field', length: 255, nullable: true })
  source_field: string;

  @Column({ name: 'target_system', length: 255 })
  target_system: string;

  @Column({ name: 'target_entity', length: 255 })
  target_entity: string;

  @Column({ name: 'target_field', length: 255, nullable: true })
  target_field: string;

  @Column({ name: 'transformation_logic', type: 'text', nullable: true })
  transformation_logic: string;

  @Column({ name: 'transformation_type', length: 100, nullable: true })
  transformation_type: string;

  @Column({ name: 'transformation_code', type: 'text', nullable: true })
  transformation_code: string;

  @Column({ name: 'business_rule', type: 'text', nullable: true })
  business_rule: string;

  @Column({ name: 'is_active', default: true })
  is_active: boolean;

  @Column({ name: 'confidence_score', type: 'decimal', precision: 5, scale: 2, default: 100 })
  confidence_score: number;

  @Column({ name: 'discovered_at', nullable: true })
  discovered_at: Date;

  @Column({ name: 'discovered_by', length: 100, nullable: true })
  discovered_by: string;

  @Column({ name: 'validated_by_id', nullable: true })
  validated_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'validated_by_id' })
  validated_by: User;

  @Column({ name: 'validated_at', nullable: true })
  validated_at: Date;

  @Column({ name: 'impact_analysis', type: 'jsonb', nullable: true })
  impact_analysis: {
    affected_downstream_systems: string[];
    affected_downstream_entities: string[];
    affected_reports: string[];
    affected_dashboards: string[];
    risk_level: 'low' | 'medium' | 'high' | 'critical';
    change_frequency: 'rare' | 'occasional' | 'frequent' | 'continuous';
  };

  @Column({ name: 'quality_metrics', type: 'jsonb', nullable: true })
  quality_metrics: {
    completeness: number;
    accuracy: number;
    consistency: number;
    timeliness: number;
  };

  @Column({ name: 'tags', type: 'simple-array', nullable: true })
  tags: string[];

  @Column({ name: 'created_by_id' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}