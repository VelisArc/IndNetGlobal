import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export const BC_CRITICALITIES = ['critical', 'high', 'medium', 'low'] as const;
export type BcCriticality = (typeof BC_CRITICALITIES)[number];

export const BC_PROCESS_STATUSES = ['active', 'under_review', 'retired'] as const;
export type BcProcessStatus = (typeof BC_PROCESS_STATUSES)[number];

export const BC_RISK_CATEGORIES = [
  'supplier', 'cyber', 'natural', 'operational', 'financial',
  'regulatory', 'technology', 'geopolitical',
] as const;
export type BcRiskCategory = (typeof BC_RISK_CATEGORIES)[number];

export const BC_RISK_STATUSES = ['identified', 'assessed', 'mitigating', 'monitored', 'closed'] as const;
export type BcRiskStatus = (typeof BC_RISK_STATUSES)[number];

export const BC_PLAN_STRATEGIES = [
  'backup_restore', 'alternate_site', 'manual_workaround',
  'dual_sourcing', 'cloud_failover', 'insurance',
] as const;
export type BcPlanStrategy = (typeof BC_PLAN_STRATEGIES)[number];

export const BC_PLAN_STATUSES = ['draft', 'approved', 'active', 'archived'] as const;
export type BcPlanStatus = (typeof BC_PLAN_STATUSES)[number];

export const BC_DRILL_STATUSES = ['scheduled', 'in_progress', 'completed', 'failed'] as const;
export type BcDrillStatus = (typeof BC_DRILL_STATUSES)[number];

export const BC_INCIDENT_STATUSES = ['open', 'contained', 'recovered', 'postmortem', 'closed'] as const;
export type BcIncidentStatus = (typeof BC_INCIDENT_STATUSES)[number];

export const BC_INCIDENT_SEVERITIES = ['sev1', 'sev2', 'sev3', 'sev4'] as const;
export type BcIncidentSeverity = (typeof BC_INCIDENT_SEVERITIES)[number];

/** A business process with quantified recovery objectives. */
@Entity('bc_processes')
@Check('CHK_bc_process_criticality', `criticality IN (${BC_CRITICALITIES.map((v) => `'${v}'`).join(',')})`)
@Check('CHK_bc_process_status', `status IN (${BC_PROCESS_STATUSES.map((v) => `'${v}'`).join(',')})`)
@Index('IDX_bc_process_org_status', ['organization_id', 'status'])
@Unique('UQ_bc_process_code', ['organization_id', 'code'])
export class BcProcess {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 100 }) organization_id: string;
  @Column({ type: 'varchar', length: 60 }) code: string;
  @Column({ type: 'varchar', length: 200 }) name: string;
  @Column({ type: 'varchar', length: 100, default: '' }) department: string;
  @Column({ type: 'varchar', length: 20, default: 'medium' }) criticality: BcCriticality;
  @Column({ type: 'numeric', precision: 10, scale: 2, default: 24 }) rto_hours: number;
  @Column({ type: 'numeric', precision: 10, scale: 2, default: 24 }) rpo_hours: number;
  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 }) impact_per_hour: number;
  @Column({ type: 'varchar', length: 200, default: '' }) owner_name: string;
  @Column({ type: 'simple-json', nullable: true }) dependencies: string[] | null;
  @Column({ type: 'varchar', length: 20, default: 'active' }) status: BcProcessStatus;
  @Column({ type: 'uuid', nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

/** A scored continuity risk with a mitigation owner. */
@Entity('bc_risks')
@Check('CHK_bc_risk_category', `category IN (${BC_RISK_CATEGORIES.map((v) => `'${v}'`).join(',')})`)
@Check('CHK_bc_risk_status', `status IN (${BC_RISK_STATUSES.map((v) => `'${v}'`).join(',')})`)
@Index('IDX_bc_risk_org_status', ['organization_id', 'status'])
@Index('IDX_bc_risk_org_category', ['organization_id', 'category'])
export class BcRisk {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 100 }) organization_id: string;
  @Column({ type: 'varchar', length: 200 }) title: string;
  @Column({ type: 'text', default: '' }) description: string;
  @Column({ type: 'varchar', length: 30, default: 'operational' }) category: BcRiskCategory;
  @Column({ type: 'int', default: 3 }) likelihood: number;
  @Column({ type: 'int', default: 3 }) impact: number;
  @Column({ type: 'int', default: 50 }) control_effectiveness: number;
  @Column({ type: 'numeric', precision: 8, scale: 2, default: 0 }) inherent_score: number;
  @Column({ type: 'numeric', precision: 8, scale: 2, default: 0 }) residual_score: number;
  @Column({ type: 'varchar', length: 20, default: 'low' }) band: string;
  @Column({ type: 'varchar', length: 200, default: '' }) owner_name: string;
  @Column({ type: 'text', default: '' }) mitigation_plan: string;
  @Column({ type: 'varchar', length: 20, default: 'identified' }) status: BcRiskStatus;
  @Column({ type: 'uuid', nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

/** A recovery strategy attached to one or more critical processes. */
@Entity('bc_plans')
@Check('CHK_bc_plan_strategy', `strategy IN (${BC_PLAN_STRATEGIES.map((v) => `'${v}'`).join(',')})`)
@Check('CHK_bc_plan_status', `status IN (${BC_PLAN_STATUSES.map((v) => `'${v}'`).join(',')})`)
@Index('IDX_bc_plan_org_status', ['organization_id', 'status'])
@Index('IDX_bc_plan_process', ['organization_id', 'process_id'])
export class BcPlan {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 100 }) organization_id: string;
  @Column({ type: 'uuid' }) process_id: string;
  @Column({ type: 'varchar', length: 200 }) name: string;
  @Column({ type: 'varchar', length: 30, default: 'backup_restore' }) strategy: BcPlanStrategy;
  @Column({ type: 'text', default: '' }) summary: string;
  @Column({ type: 'simple-json', nullable: true }) steps: Array<{ order: number; instruction: string; owner: string }> | null;
  @Column({ type: 'numeric', precision: 10, scale: 2, default: 24 }) target_rto_hours: number;
  @Column({ type: 'numeric', precision: 10, scale: 2, default: 24 }) target_rpo_hours: number;
  @Column({ type: 'varchar', length: 200, default: '' }) owner_name: string;
  @Column({ type: 'varchar', length: 20, default: 'draft' }) status: BcPlanStatus;
  @Column({ type: Date, nullable: true }) next_review_at: Date | null;
  @Column({ type: 'uuid', nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

/** A rehearsal of a plan, with measured recovery objectives. */
@Entity('bc_drills')
@Check('CHK_bc_drill_status', `status IN (${BC_DRILL_STATUSES.map((v) => `'${v}'`).join(',')})`)
@Index('IDX_bc_drill_org_status', ['organization_id', 'status'])
@Index('IDX_bc_drill_plan', ['organization_id', 'plan_id'])
export class BcDrill {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 100 }) organization_id: string;
  @Column({ type: 'uuid' }) plan_id: string;
  @Column({ type: 'varchar', length: 200 }) name: string;
  @Column({ type: Date, nullable: true }) scheduled_at: Date | null;
  @Column({ type: Date, nullable: true }) completed_at: Date | null;
  @Column({ type: 'varchar', length: 20, default: 'scheduled' }) status: BcDrillStatus;
  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true }) actual_rto_hours: number | null;
  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true }) actual_rpo_hours: number | null;
  @Column({ type: 'numeric', precision: 6, scale: 2, default: 0 }) conformance_score: number;
  @Column({ type: 'simple-json', nullable: true }) findings: string[] | null;
  @Column({ type: 'uuid', nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

/** A real disruption handled through a continuity plan. */
@Entity('bc_incidents')
@Check('CHK_bc_incident_status', `status IN (${BC_INCIDENT_STATUSES.map((v) => `'${v}'`).join(',')})`)
@Check('CHK_bc_incident_severity', `severity IN (${BC_INCIDENT_SEVERITIES.map((v) => `'${v}'`).join(',')})`)
@Index('IDX_bc_incident_org_status', ['organization_id', 'status'])
export class BcIncident {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 100 }) organization_id: string;
  @Column({ type: 'varchar', length: 200 }) title: string;
  @Column({ type: 'text', default: '' }) description: string;
  @Column({ type: 'varchar', length: 10, default: 'sev3' }) severity: BcIncidentSeverity;
  @Column({ type: 'uuid', nullable: true }) process_id: string | null;
  @Column({ type: 'uuid', nullable: true }) plan_id: string | null;
  @Column({ type: 'varchar', length: 20, default: 'open' }) status: BcIncidentStatus;
  @Column({ type: Date }) started_at: Date;
  @Column({ type: Date, nullable: true }) resolved_at: Date | null;
  @Column({ type: 'text', default: '' }) impact_summary: string;
  @Column({ type: 'text', default: '' }) root_cause: string;
  @Column({ type: 'simple-json', nullable: true }) timeline: Array<{ at: string; note: string; actor: string }> | null;
  @Column({ type: 'uuid', nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
