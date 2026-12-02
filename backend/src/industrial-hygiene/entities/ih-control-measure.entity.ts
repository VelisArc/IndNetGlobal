import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { IhControlHierarchy } from './ih-exposure-assessment.entity';

export const IH_CONTROL_STATUSES = [
  'planned',
  'implemented',
  'verified',
  'ineffective',
  'superseded',
] as const;
export type IhControlStatus = (typeof IH_CONTROL_STATUSES)[number];

/**
 * A control measure traced back to an assessment. Verification records the
 * residual exposure index once the control is in place so effectiveness can be
 * measured against the pre-control index.
 */
@Entity('ih_controls')
@Check(
  'CHK_ih_control_hierarchy',
  "hierarchy_level IN ('elimination','substitution','engineering','administrative','ppe')",
)
@Check(
  'CHK_ih_control_status',
  "status IN ('planned','implemented','verified','ineffective','superseded')",
)
@Check(
  'CHK_ih_control_values',
  'effectiveness_rating >= 1 AND effectiveness_rating <= 5 AND residual_index >= 0',
)
@Index('UQ_ih_control_number', ['organization_id', 'control_number'], {
  unique: true,
})
@Index('IDX_ih_control_org_status', ['organization_id', 'status', 'verification_date'])
@Index('IDX_ih_control_org_assessment', ['organization_id', 'assessment_id'])
@Index('IDX_ih_control_org_hierarchy', ['organization_id', 'hierarchy_level'])
export class IhControlMeasure {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  control_number: string;

  @Column('uuid')
  assessment_id: string;

  @Column({ length: 40, default: '' })
  assessment_number: string;

  @Column({ type: 'varchar', length: 20, default: 'engineering' })
  hierarchy_level: IhControlHierarchy;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: Date, nullable: true })
  implemented_date: string | null;

  /** 1 (ineffective) … 5 (fully effective). */
  @Column({ type: 'integer', default: 3 })
  effectiveness_rating: number;

  @Column({ type: Date, nullable: true })
  verification_date: string | null;

  /** Exposure index remaining after the control is in place. */
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  residual_index: number;

  @Column('uuid', { nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ type: 'varchar', length: 20, default: 'planned' })
  status: IhControlStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
