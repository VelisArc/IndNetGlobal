import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import {
  DataQualityDimension,
  DataQualitySeverity,
} from '../golden-record-enums';

/**
 * A configurable data quality rule that defines how a field on a domain is
 * validated. Rules power continuous quality scoring and issue detection.
 */
@Entity('quality_rules')
@Index(['organization_id', 'domain'])
@Index(['domain', 'dimension'])
@Index(['is_active'])
export class QualityRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'domain', length: 100 })
  domain: string;

  @Column({ name: 'dimension', length: 50 })
  dimension: DataQualityDimension;

  @Column({ name: 'field', length: 100 })
  field: string;

  @Column({ name: 'rule_type', length: 50 })
  rule_type: string;

  @Column({ type: 'jsonb', nullable: true })
  rule_config: Record<string, unknown>;

  @Column({ name: 'severity', length: 50 })
  severity: DataQualitySeverity;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
