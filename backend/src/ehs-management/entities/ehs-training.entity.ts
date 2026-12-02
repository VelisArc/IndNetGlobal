import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const EHS_TRAINING_TYPES = [
  'general_safety',
  'fire_safety',
  'first_aid',
  'chemical_handling',
  'ppe',
  'ergonomics',
  'forklift',
  'confined_space',
  'lockout_tagout',
  'environmental',
] as const;

export const EHS_TRAINING_STATUSES = ['scheduled', 'completed', 'expired', 'overdue', 'cancelled'] as const;

export type EhsTrainingType = (typeof EHS_TRAINING_TYPES)[number];
export type EhsTrainingStatus = (typeof EHS_TRAINING_STATUSES)[number];

@Entity('ehs_training')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'training_type'])
@Index(['organization_id', 'expiry_date'])
export class EhsTraining {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'varchar', length: 60 })
  training_number: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  training_type: EhsTrainingType;

  @Column({ type: 'varchar', length: 30, default: 'scheduled' })
  status: EhsTrainingStatus;

  @Column({ type: Date })
  training_date: Date;

  @Column({ type: Date, nullable: true })
  expiry_date: Date | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  trainer: string | null;

  @Column({ type: 'text', default: '' })
  location: string;

  @Column({ type: 'int', default: 0 })
  attendee_count: number;

  @Column({ type: 'int', default: 0 })
  passed_count: number;

  @Column({ type: 'text', default: '' })
  curriculum: string;

  @Column({ type: 'text', default: '' })
  materials_url: string;

  @Column({ type: 'text', default: '' })
  certification_body: string;

  @Column({ type: 'boolean', default: false })
  is_mandatory: boolean;

  @Column({ type: 'int', default: 0 })
  validity_period_days: number;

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
}
