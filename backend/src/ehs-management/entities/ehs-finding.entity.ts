import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { EhsInspection } from './ehs-inspection.entity';

export const EHS_FINDING_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export const EHS_FINDING_STATUSES = ['open', 'in_progress', 'resolved', 'closed', 'reopened'] as const;

export type EhsFindingSeverity = (typeof EHS_FINDING_SEVERITIES)[number];
export type EhsFindingStatus = (typeof EHS_FINDING_STATUSES)[number];

@Entity('ehs_findings')
@Index(['inspection_id'])
@Index(['status'])
@Index(['severity'])
export class EhsFinding {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  inspection_id: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  severity: EhsFindingSeverity;

  @Column({ type: 'varchar', length: 30, default: 'open' })
  status: EhsFindingStatus;

  @Column({ type: 'text', default: '' })
  regulation_reference: string;

  @Column({ type: 'text', default: '' })
  corrective_action: string;

  @Column({ type: Date, nullable: true })
  due_date: Date | null;

  @Column({ type: Date, nullable: true })
  resolved_date: Date | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  assigned_to: string | null;

  @Column({ type: 'text', default: '' })
  evidence_url: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => EhsInspection, (inspection) => inspection.findings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'inspection_id' })
  inspection: EhsInspection;
}
