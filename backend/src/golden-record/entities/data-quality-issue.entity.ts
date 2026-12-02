import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { DataQualityDimension, DataQualitySeverity } from '../golden-record-enums';

/**
 * A data quality issue detected on a record, categorized by dimension and
 * severity, with an optional suggested fix and resolution workflow.
 */
@Entity('data_quality_issues')
@Index(['organization_id', 'domain'])
@Index(['organization_id', 'record_id'])
@Index(['dimension'])
@Index(['severity'])
@Index(['status'])
export class DataQualityIssue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'domain', length: 100 })
  domain: string;

  @Column({ name: 'record_id', type: 'uuid' })
  record_id: string;

  @Column({
    type: 'enum',
    enum: DataQualityDimension,
  })
  dimension: DataQualityDimension;

  @Column({
    type: 'enum',
    enum: DataQualitySeverity,
  })
  severity: DataQualitySeverity;

  @Column({ name: 'field', length: 100 })
  field: string;

  @Column({ name: 'message', type: 'text' })
  message: string;

  @Column({ name: 'suggested_fix', type: 'text', nullable: true })
  suggested_fix: string;

  @Column({ name: 'status', length: 20, default: 'open' })
  status: string;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolved_at: Date;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
