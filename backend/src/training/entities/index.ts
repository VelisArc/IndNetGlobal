import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type CourseStatus = 'draft' | 'active' | 'retired';
export type DeliveryMode = 'online' | 'classroom' | 'on_the_job' | 'external';
export type AssigneeType = 'employee' | 'supplier_contact' | 'user';
export type AssignmentStatus =
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'failed'
  | 'expired'
  | 'waived';
export type CertificateStatus = 'valid' | 'expired' | 'revoked';
export type SkillLevel = number;

/** Governed training catalogue entry with a version and validity window. */
@Entity('training_courses')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class TrainingCourse {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  title!: string;

  @Column({ length: 80, nullable: true })
  category?: string | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', name: 'delivery_mode', length: 20, default: 'online' })
  deliveryMode!: DeliveryMode;

  @Column({ name: 'duration_minutes', default: 60 })
  durationMinutes!: number;

  @Column({ name: 'validity_months', default: 12 })
  validityMonths!: number;

  @Column({ name: 'passing_score', type: 'decimal', precision: 5, scale: 2, default: 70 })
  passingScore!: number;

  @Column({ default: false })
  mandatory!: boolean;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: CourseStatus;

  @Column({ type: 'int', default: 1 })
  version!: number;

  @Column({ length: 120, nullable: true })
  department?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Role/department requirement used to derive a compliance matrix and gaps. */
@Entity('training_requirements')
@Index(['organizationId'])
@Index(['organizationId', 'courseId'])
@Index(['organizationId', 'role'])
export class TrainingRequirement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'course_id', type: 'uuid' })
  courseId!: string;

  @Column({ length: 80 })
  role!: string;

  @Column({ length: 120, nullable: true })
  department?: string | null;

  @Column({ default: true })
  mandatory!: boolean;

  @Column({ name: 'recurrence_months', default: 12 })
  recurrenceMonths!: number;

  @Column({ name: 'effective_from', type: Date, nullable: true })
  effectiveFrom?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: 'active' | 'inactive';

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A person's obligation for one course, with an auditable completion record. */
@Entity('training_assignments')
@Index(['organizationId'])
@Index(['organizationId', 'courseId'])
@Index(['organizationId', 'assigneeRef'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'dueDate'])
export class TrainingAssignment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'course_id', type: 'uuid' })
  courseId!: string;

  @Column({ type: 'varchar', name: 'assignee_type', length: 30, default: 'employee' })
  assigneeType!: AssigneeType;

  @Column({ name: 'assignee_ref', length: 100 })
  assigneeRef!: string;

  @Column({ name: 'assignee_name', length: 200, nullable: true })
  assigneeName?: string | null;

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'normal' })
  priority!: 'low' | 'normal' | 'high' | 'critical';

  @Column({ type: 'varchar', length: 20, default: 'assigned' })
  status!: AssignmentStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  score!: number;

  @Column({ type: 'int', default: 0 })
  attempts!: number;

  @Column({ name: 'started_at', type: Date, nullable: true })
  startedAt?: Date | null;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completedAt?: Date | null;

  @Column({ name: 'certificate_id', type: 'uuid', nullable: true })
  certificateId?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Issued certificate with a deterministic number and expiry timeline. */
@Entity('training_certificates')
@Index(['organizationId'])
@Index(['organizationId', 'courseId'])
@Index(['organizationId', 'holderRef'])
@Index(['organizationId', 'status'])
export class TrainingCertificate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'course_id', type: 'uuid' })
  courseId!: string;

  @Column({ name: 'assignment_id', type: 'uuid', nullable: true })
  assignmentId?: string | null;

  @Column({ name: 'holder_ref', length: 100 })
  holderRef!: string;

  @Column({ name: 'holder_name', length: 200, nullable: true })
  holderName?: string | null;

  @Column({ name: 'certificate_number', length: 60 })
  certificateNumber!: string;

  @Column({ name: 'issued_at', type: Date })
  issuedAt!: Date;

  @Column({ name: 'expires_at', type: Date, nullable: true })
  expiresAt?: Date | null;

  @Column({ type: 'varchar', length: 20, default: 'valid' })
  status!: CertificateStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  score!: number;

  @Column({ length: 120, nullable: true })
  issuer?: string | null;

  @Column({ name: 'revoked_at', type: Date, nullable: true })
  revokedAt?: Date | null;

  @Column({ name: 'revoke_reason', type: 'text', nullable: true })
  revokeReason?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** Competency matrix entry; levels are 0 (none) through 5 (expert). */
@Entity('training_skills')
@Index(['organizationId'])
@Index(['organizationId', 'holderRef'])
@Index(['organizationId', 'skillCode'])
export class TrainingSkill {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'holder_ref', length: 100 })
  holderRef!: string;

  @Column({ name: 'holder_name', length: 200, nullable: true })
  holderName?: string | null;

  @Column({ name: 'skill_code', length: 60 })
  skillCode!: string;

  @Column({ name: 'skill_name', length: 200 })
  skillName!: string;

  @Column({ name: 'required_level', default: 3 })
  requiredLevel!: number;

  @Column({ name: 'current_level', default: 0 })
  currentLevel!: number;

  @Column({ name: 'assessed_at', type: Date, nullable: true })
  assessedAt?: string | null;

  @Column({ length: 120, nullable: true })
  assessor?: string | null;

  @Column({ type: 'text', nullable: true })
  evidence?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only event timeline shared by courses, assignments and certificates. */
@Entity('training_events')
@Index(['organizationId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class TrainingEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'entity_type', length: 60 })
  entityType!: string;

  @Column({ name: 'entity_id', type: 'uuid' })
  entityId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
