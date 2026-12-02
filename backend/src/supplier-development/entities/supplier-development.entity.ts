import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

// ─── supplier_dev_programs ───────────────────────────────────────────────────

@Entity('supplier_dev_programs')
@Index('idx_sdp_org', ['organization_id'])
@Index('idx_sdp_status', ['organization_id', 'status'])
export class SupplierDevProgram {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 300 })
  program_name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: 'active' | 'paused' | 'completed';

  @Column({ type: Date, nullable: true })
  start_date: string | null;

  @Column({ type: Date, nullable: true })
  end_date: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  goals: Array<{ goal: string; metric: string; target_value: number }>;

  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  budget_allocated: string | null;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

// ─── supplier_dev_enrollments ────────────────────────────────────────────────

@Entity('supplier_dev_enrollments')
@Index('idx_sde_program', ['program_id'])
@Index('idx_sde_status', ['enrollment_status'])
export class SupplierDevEnrollment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  program_id: string;

  @Column({ type: 'varchar', length: 100 })
  supplier_id: string;

  @Column({ type: 'varchar', length: 300 })
  supplier_name: string;

  @Column({ type: 'varchar', length: 20, default: 'enrolled' })
  enrollment_status: 'enrolled' | 'active' | 'graduated' | 'dropped';

  @Column({ type: Date, nullable: true })
  enrollment_date: string | null;

  @Column({ type: Date, nullable: true })
  expected_graduation: string | null;

  @Column({ type: Date, nullable: true })
  actual_graduation: string | null;

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  baseline_score: string | null;

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  current_score: string | null;

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  improvement_pct: string | null;

  @Column({ type: 'uuid', nullable: true })
  assigned_mentor_id: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

// ─── supplier_dev_assessments ────────────────────────────────────────────────

@Entity('supplier_dev_assessments')
@Index('idx_sdas_enrollment', ['enrollment_id'])
@Index('idx_sdas_date', ['assessment_date'])
export class SupplierDevAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  enrollment_id: string;

  @Column({ type: 'varchar', length: 30 })
  assessment_type: 'baseline' | 'periodic' | 'final' | 'capability_audit';

  @Column({ type: Date })
  assessment_date: string;

  @Column({ type: 'uuid', nullable: true })
  assessor_id: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  dimensions: Array<{
    dimension: string;
    score: number;
    max_score: number;
    remarks?: string;
  }>;

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  total_score: string | null;

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  max_possible: string | null;

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  pct_score: string | null;

  @Column({ type: 'text', nullable: true })
  recommendations: string | null;

  @Column({ type: Date, nullable: true })
  next_assessment_date: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

// ─── supplier_dev_action_plans ───────────────────────────────────────────────

@Entity('supplier_dev_action_plans')
@Index('idx_sdap_enrollment', ['enrollment_id'])
@Index('idx_sdap_status', ['status'])
export class SupplierDevActionPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  enrollment_id: string;

  @Column({ type: 'varchar', length: 300 })
  action_title: string;

  @Column({ type: 'text', nullable: true })
  action_description: string | null;

  @Column({ type: 'varchar', length: 10, default: 'medium' })
  priority: 'critical' | 'high' | 'medium' | 'low';

  @Column({ type: Date, nullable: true })
  due_date: string | null;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: 'open' | 'in_progress' | 'completed' | 'overdue' | 'cancelled';

  @Column({ type: 'varchar', length: 200, nullable: true })
  owner_name: string | null;

  @Column({ type: 'text', nullable: true })
  completion_notes: string | null;

  @Column({ type: Date, nullable: true })
  completed_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

// ─── supplier_dev_trainings ──────────────────────────────────────────────────

@Entity('supplier_dev_trainings')
@Index('idx_sdt_program', ['program_id'])
export class SupplierDevTraining {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  program_id: string;

  @Column({ type: 'varchar', length: 300 })
  training_title: string;

  @Column({ type: 'varchar', length: 30 })
  training_type: 'workshop' | 'e_learning' | 'on_site' | 'webinar';

  @Column({ type: Date, nullable: true })
  delivery_date: string | null;

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  duration_hours: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  trainer_name: string | null;

  @Column({ type: 'text', nullable: true })
  materials_url: string | null;

  @Column({ type: 'integer', nullable: true })
  max_participants: number | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

// ─── supplier_dev_training_attendance ───────────────────────────────────────

@Entity('supplier_dev_training_attendance')
@Index('idx_sdta_training', ['training_id'])
@Index('idx_sdta_enrollment', ['enrollment_id'])
export class SupplierDevTrainingAttendance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  training_id: string;

  @Column({ type: 'uuid' })
  enrollment_id: string;

  @Column({ type: 'varchar', length: 20, default: 'registered' })
  attendance_status: 'registered' | 'attended' | 'absent' | 'completed';

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  completion_score: string | null;

  @Column({ type: 'text', nullable: true })
  certificate_url: string | null;

  @Column({ type: Date, nullable: true })
  attended_at: Date | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}
