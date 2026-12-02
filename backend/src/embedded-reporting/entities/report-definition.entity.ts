import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ReportStatus, ReportFormat } from '../embedded-reporting-enums';

/**
 * A report definition captures a reusable query (dataset + columns + filters),
 * output format, and optional schedule. It is the authoring artifact that
 * business users build in the embedded report designer.
 */
@Entity('embedded_report_definitions')
@Index(['organization_id', 'module'])
@Index(['organization_id', 'status'])
@Index(['owner_user_id'])
export class ReportDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ name: 'module', length: 100 })
  module: string;

  @Column({ name: 'dataset', length: 200 })
  dataset: string;

  @Column({ type: 'jsonb', nullable: true })
  columns: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, unknown>;

  @Column({
    type: 'enum',
    enum: ReportStatus,
    default: ReportStatus.DRAFT,
  })
  status: ReportStatus;

  @Column({
    type: 'enum',
    enum: ReportFormat,
    default: ReportFormat.PDF,
  })
  format: ReportFormat;

  @Column({ name: 'is_scheduled', type: 'boolean', default: false })
  is_scheduled: boolean;

  @Column({ name: 'owner_user_id', type: 'uuid' })
  owner_user_id: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
