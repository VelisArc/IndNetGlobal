import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { EhsFinding } from './ehs-finding.entity';

export const EHS_INSPECTION_TYPES = [
  'routine',
  'incident_follow_up',
  'regulatory',
  'pre_start',
  'behavioral',
  'equipment',
  'chemical',
  'ergonomic',
  'other',
] as const;

export const EHS_INSPECTION_STATUSES = ['scheduled', 'in_progress', 'completed', 'cancelled', 'overdue'] as const;

export type EhsInspectionType = (typeof EHS_INSPECTION_TYPES)[number];
export type EhsInspectionStatus = (typeof EHS_INSPECTION_STATUSES)[number];

@Entity('ehs_inspections')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'inspection_date'])
@Index(['organization_id', 'inspection_type'])
export class EhsInspection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'varchar', length: 60 })
  inspection_number: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  inspection_type: EhsInspectionType;

  @Column({ type: 'varchar', length: 30, default: 'scheduled' })
  status: EhsInspectionStatus;

  @Column({ type: Date })
  inspection_date: Date;

  @Column({ type: Date, nullable: true })
  completed_date: Date | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  inspector: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  location: string | null;

  @Column({ type: 'text', default: '' })
  department: string;

  @Column({ type: 'int', default: 0 })
  findings_count: number;

  @Column({ type: 'int', default: 0 })
  critical_findings: number;

  @Column({ type: 'int', default: 0 })
  major_findings: number;

  @Column({ type: 'int', default: 0 })
  minor_findings: number;

  @Column({ type: 'text', default: '' })
  summary: string;

  @Column({ type: 'text', default: '' })
  recommendations: string;

  @Column({ type: 'text', default: '' })
  compliance_status: string;

  @Column({ type: 'text', nullable: true })
  report_url: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  created_by: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  updated_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
  @OneToMany(() => EhsFinding, (finding) => finding.inspection, { cascade: true })
  findings: EhsFinding[];
}
