import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ControlType = 'preventive' | 'detective' | 'corrective';
export type ControlCategory = 'itgc' | 'financial' | 'operational';
export type ControlFrequency =
  | 'continuous'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'annual';
export type RiskRating = 'high' | 'medium' | 'low';
export type ControlStatus = 'draft' | 'active' | 'retired';
export type TestConclusion =
  | 'effective'
  | 'partially_effective'
  | 'ineffective'
  | 'not_tested';
export type DeficiencySeverity =
  | 'deficiency'
  | 'significant_deficiency'
  | 'material_weakness';
export type DeficiencyStatus =
  | 'open'
  | 'in_remediation'
  | 'remediated'
  | 'accepted';
export type ConflictStatus = 'open' | 'mitigated' | 'accepted';

/** A key internal control under management assertion (ICFR / operational). */
@Entity('sox_controls')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'category'])
export class SoxControl {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 240 })
  name!: string;

  @Column({ type: 'varchar', length: 20, default: 'preventive' })
  controlType!: ControlType;

  @Column({ type: 'varchar', length: 20, default: 'financial' })
  category!: ControlCategory;

  @Column({ type: 'varchar', length: 20, default: 'monthly' })
  frequency!: ControlFrequency;

  @Column({ name: 'owner_id', length: 100, nullable: true })
  ownerId?: string | null;

  @Column({ type: 'varchar', length: 10, default: 'medium' })
  risk_rating!: RiskRating;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: ControlStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A test of design and operating effectiveness for a control in a period. */
@Entity('sox_control_tests')
@Index(['organizationId'])
@Index(['organizationId', 'controlId'])
@Index(['organizationId', 'period'])
@Index(['organizationId', 'conclusion'])
export class SoxControlTest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'control_id', type: 'uuid' })
  controlId!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ name: 'sample_size', default: 0 })
  sampleSize!: number;

  @Column({ name: 'sample_passed', default: 0 })
  samplePassed!: number;

  @Column({ name: 'deviation_count', default: 0 })
  deviationCount!: number;

  @Column({ type: 'decimal', name: 'deviation_rate', precision: 7, scale: 4, default: 0 })
  deviationRate!: number;

  @Column({ type: 'varchar', length: 24, default: 'not_tested' })
  conclusion!: TestConclusion;

  @Column({ name: 'tested_by', length: 100, nullable: true })
  testedBy?: string | null;

  @Column({ name: 'tested_at', type: Date, nullable: true })
  testedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A control deficiency, significant deficiency or material weakness. */
@Entity('sox_deficiencies')
@Index(['organizationId'])
@Index(['organizationId', 'controlId'])
@Index(['organizationId', 'severity'])
@Index(['organizationId', 'status'])
export class SoxDeficiency {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'control_id', type: 'uuid' })
  controlId!: string;

  @Column({ name: 'test_id', type: 'uuid', nullable: true })
  testId?: string | null;

  @Column({ type: 'varchar', length: 28 })
  severity!: DeficiencySeverity;

  @Column({ type: 'text' })
  description!: string;

  @Column({ name: 'remediation_plan', type: 'text', nullable: true })
  remediationPlan?: string | null;

  @Column({ name: 'owner_id', length: 100, nullable: true })
  ownerId?: string | null;

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: DeficiencyStatus;

  @Column({ name: 'remediated_at', type: Date, nullable: true })
  remediatedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A segregation-of-duties conflict rule between two mutually exclusive actions. */
@Entity('sox_sod_rules')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
export class SoxSodRule {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 240 })
  description!: string;

  @Column({ name: 'activity_a', length: 120 })
  activityA!: string;

  @Column({ name: 'activity_b', length: 120 })
  activityB!: string;

  @Column({ type: 'varchar', length: 10, default: 'high' })
  risk_level!: RiskRating;

  @Column({ default: true })
  active!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A detected segregation-of-duties conflict for a user holding both activities. */
@Entity('sox_sod_conflicts')
@Index(['organizationId'])
@Index(['organizationId', 'ruleId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'userId'])
export class SoxSodConflict {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'rule_id', type: 'uuid' })
  ruleId!: string;

  @Column({ name: 'user_id', length: 100 })
  userId!: string;

  @Column({ length: 160, nullable: true })
  role?: string | null;

  @Column({ type: 'varchar', length: 10, default: 'high' })
  risk_level!: RiskRating;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: ConflictStatus;

  @Column({ name: 'mitigation', type: 'text', nullable: true })
  mitigation?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only timeline shared by controls, tests, deficiencies and conflicts. */
@Entity('sox_events')
@Index(['organizationId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class SoxEvent {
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
