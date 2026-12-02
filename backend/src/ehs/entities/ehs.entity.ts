import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Environment, Health & Safety (EHS) and Permit-to-Work.
 *
 * The register supports the full industrial safety loop:
 *   hazard identification -> risk assessment -> controls -> review,
 *   incident reporting -> investigation -> corrective action -> verification,
 *   inspection -> scored checklist -> findings -> corrective actions,
 *   permit request -> approval -> gas test -> activation -> closure.
 *
 * All entities are tenant scoped and use only portable TypeORM column types so
 * they work under PostgreSQL (production) and SQLite (local development).
 */

export const HAZARD_CATEGORIES = [
  'physical',
  'chemical',
  'biological',
  'ergonomic',
  'psychosocial',
  'electrical',
  'fire',
  'mechanical',
  'environmental',
  'other',
] as const;
export type HazardCategory = (typeof HAZARD_CATEGORIES)[number];

export const HAZARD_STATUSES = [
  'identified',
  'assessed',
  'mitigating',
  'controlled',
  'monitored',
  'closed',
] as const;
export type HazardStatus = (typeof HAZARD_STATUSES)[number];

export const RISK_LEVELS = ['low', 'medium', 'high', 'critical'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const INCIDENT_TYPES = [
  'injury',
  'near_miss',
  'property_damage',
  'environmental',
  'fire',
  'chemical_spill',
  'vehicle',
  'security',
  'other',
] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const INCIDENT_SEVERITIES = ['minor', 'moderate', 'major', 'critical', 'fatality'] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];

export const INCIDENT_STATUSES = ['open', 'investigating', 'action_pending', 'closed'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const INVESTIGATION_STATUSES = ['pending', 'in_progress', 'completed'] as const;
export type InvestigationStatus = (typeof INVESTIGATION_STATUSES)[number];

export const ACTION_SOURCES = [
  'incident',
  'hazard',
  'inspection',
  'permit',
  'audit',
  'manual',
] as const;
export type ActionSource = (typeof ACTION_SOURCES)[number];

export const ACTION_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
export type ActionPriority = (typeof ACTION_PRIORITIES)[number];

export const ACTION_STATUSES = ['open', 'in_progress', 'completed', 'verified', 'cancelled'] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];

export const INSPECTION_TYPES = [
  'routine',
  'safety_walk',
  'equipment',
  'fire',
  'environmental',
  'permit_audit',
  'regulatory',
] as const;
export type InspectionType = (typeof INSPECTION_TYPES)[number];

export const INSPECTION_STATUSES = [
  'scheduled',
  'in_progress',
  'completed',
  'closed',
  'cancelled',
] as const;
export type InspectionStatus = (typeof INSPECTION_STATUSES)[number];

export const PERMIT_TYPES = [
  'hot_work',
  'confined_space',
  'work_at_height',
  'electrical',
  'excavation',
  'chemical_handling',
  'lockout_tagout',
  'general',
] as const;
export type PermitType = (typeof PERMIT_TYPES)[number];

export const PERMIT_STATUSES = [
  'draft',
  'requested',
  'approved',
  'active',
  'suspended',
  'closed',
  'rejected',
  'expired',
] as const;
export type PermitStatus = (typeof PERMIT_STATUSES)[number];

export interface InspectionChecklistItem {
  label: string;
  weight: number;
  compliant: boolean;
  critical?: boolean;
  notes?: string;
}

export interface GasTestReading {
  oxygen_percent: number;
  lel_percent: number;
  h2s_ppm: number;
  co_ppm: number;
  tested_at: string;
  tested_by?: string;
  passed?: boolean;
  notes?: string;
}

@Entity('ehs_hazards')
@Check(
  'CHK_ehs_hazard_category',
  "category IN ('physical','chemical','biological','ergonomic','psychosocial','electrical','fire','mechanical','environmental','other')",
)
@Check(
  'CHK_ehs_hazard_status',
  "status IN ('identified','assessed','mitigating','controlled','monitored','closed')",
)
@Check('CHK_ehs_hazard_likelihood', 'likelihood >= 1 AND likelihood <= 5')
@Check('CHK_ehs_hazard_severity', 'severity >= 1 AND severity <= 5')
@Check(
  'CHK_ehs_hazard_level',
  "risk_level IN ('low','medium','high','critical')",
)
@Check(
  'CHK_ehs_hazard_residual_level',
  "residual_level IS NULL OR residual_level IN ('low','medium','high','critical')",
)
@Index('UQ_ehs_hazard_code', ['organization_id', 'hazard_code'], { unique: true })
@Index('IDX_ehs_hazard_org_level', ['organization_id', 'risk_level', 'status'])
@Index('IDX_ehs_hazard_org_review', ['organization_id', 'next_review_date'])
@Index('IDX_ehs_hazard_org_location', ['organization_id', 'location'])
export class EhsHazard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  hazard_code: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 30, default: 'physical' })
  category: HazardCategory;

  @Column({ length: 200, default: '' })
  location: string;

  @Column({ length: 200, default: '' })
  process_area: string;

  @Column({ type: 'int', default: 3 })
  likelihood: number;

  @Column({ type: 'int', default: 3 })
  severity: number;

  @Column({ type: 'int', default: 9 })
  risk_score: number;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  risk_level: RiskLevel;

  @Column({ type: 'text', default: '' })
  controls: string;

  @Column({ type: 'simple-json', default: '[]' })
  ppe_required: string[];

  @Column({ type: 'int', nullable: true })
  residual_likelihood: number | null;

  @Column({ type: 'int', nullable: true })
  residual_severity: number | null;

  @Column({ type: 'int', nullable: true })
  residual_score: number | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  residual_level: RiskLevel | null;

  @Column({ type: 'varchar', length: 20, default: 'identified' })
  status: HazardStatus;

  @Column({ type: 'uuid', nullable: true })
  owner_id: string | null;

  @Column({ type: Date })
  identified_on: string;

  @Column({ type: Date, nullable: true })
  review_date: string | null;

  @Column({ type: Date, nullable: true })
  next_review_date: string | null;

  @Column({ type: Date, nullable: true })
  closed_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ type: Date, nullable: true })
  last_reviewed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ehs_incidents')
@Check(
  'CHK_ehs_incident_type',
  "incident_type IN ('injury','near_miss','property_damage','environmental','fire','chemical_spill','vehicle','security','other')",
)
@Check(
  'CHK_ehs_incident_severity',
  "severity IN ('minor','moderate','major','critical','fatality')",
)
@Check(
  'CHK_ehs_incident_status',
  "status IN ('open','investigating','action_pending','closed')",
)
@Check(
  'CHK_ehs_incident_investigation',
  "investigation_status IN ('pending','in_progress','completed')",
)
@Check('CHK_ehs_incident_people', 'persons_affected >= 0 AND injuries >= 0')
@Check('CHK_ehs_incident_days', 'lost_time_days >= 0 AND restricted_days >= 0')
@Index('UQ_ehs_incident_number', ['organization_id', 'incident_number'], { unique: true })
@Index('IDX_ehs_incident_org_occurred', ['organization_id', 'occurred_at'])
@Index('IDX_ehs_incident_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_ehs_incident_org_type', ['organization_id', 'incident_type', 'severity'])
export class EhsIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  incident_number: string;

  @Column({ type: 'varchar', length: 30, default: 'injury' })
  incident_type: IncidentType;

  @Column({ type: 'varchar', length: 20, default: 'minor' })
  severity: IncidentSeverity;

  @Column({ type: Date })
  occurred_at: Date;

  @Column({ type: Date, default: () => 'CURRENT_TIMESTAMP' })
  reported_at: Date;

  @Column({ length: 200, default: '' })
  location: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'int', default: 0 })
  persons_affected: number;

  @Column({ type: 'int', default: 0 })
  injuries: number;

  @Column({ type: 'int', default: 0 })
  lost_time_days: number;

  @Column({ type: 'int', default: 0 })
  restricted_days: number;

  @Column({ default: false })
  medical_treatment: boolean;

  @Column({ default: false })
  recordable: boolean;

  @Column({ default: false })
  reportable: boolean;

  @Column({ length: 160, default: '' })
  regulatory_body: string;

  @Column({ length: 120, default: '' })
  regulatory_reference: string;

  @Column({ type: Date, nullable: true })
  regulatory_reported_at: Date | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  investigation_status: InvestigationStatus;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: IncidentStatus;

  @Column({ type: 'text', default: '' })
  immediate_actions: string;

  @Column({ type: 'text', default: '' })
  root_cause: string;

  @Column({ type: 'text', default: '' })
  investigation_notes: string;

  @Column({ type: 'simple-json', default: '[]' })
  witnesses: string[];

  @Column({ type: 'uuid', nullable: true })
  hazard_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  permit_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  reported_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  closed_by: string | null;

  @Column({ type: Date, nullable: true })
  closed_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ehs_corrective_actions')
@Check(
  'CHK_ehs_action_source',
  "source_type IN ('incident','hazard','inspection','permit','audit','manual')",
)
@Check(
  'CHK_ehs_action_priority',
  "priority IN ('low','medium','high','critical')",
)
@Check(
  'CHK_ehs_action_status',
  "status IN ('open','in_progress','completed','verified','cancelled')",
)
@Index('UQ_ehs_action_number', ['organization_id', 'action_number'], { unique: true })
@Index('IDX_ehs_action_org_status_due', ['organization_id', 'status', 'due_date'])
@Index('IDX_ehs_action_org_source', ['organization_id', 'source_type', 'source_id'])
@Index('IDX_ehs_action_org_assignee', ['organization_id', 'assigned_to'])
export class EhsCorrectiveAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  action_number: string;

  @Column({ type: 'varchar', length: 20, default: 'manual' })
  source_type: ActionSource;

  @Column({ type: 'uuid', nullable: true })
  source_id: string | null;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  priority: ActionPriority;

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string | null;

  @Column({ type: Date })
  due_date: string;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: ActionStatus;

  @Column({ type: Date, nullable: true })
  completed_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  completed_by: string | null;

  @Column({ type: 'text', default: '' })
  completion_notes: string;

  @Column({ type: 'uuid', nullable: true })
  verified_by: string | null;

  @Column({ type: Date, nullable: true })
  verified_at: Date | null;

  @Column({ type: 'text', default: '' })
  effectiveness_notes: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ehs_inspections')
@Check(
  'CHK_ehs_inspection_type',
  "inspection_type IN ('routine','safety_walk','equipment','fire','environmental','permit_audit','regulatory')",
)
@Check(
  'CHK_ehs_inspection_status',
  "status IN ('scheduled','in_progress','completed','closed','cancelled')",
)
@Check('CHK_ehs_inspection_score', 'score IS NULL OR (score >= 0 AND score <= 100)')
@Check('CHK_ehs_inspection_findings', 'findings_count >= 0 AND critical_findings >= 0')
@Index('UQ_ehs_inspection_number', ['organization_id', 'inspection_number'], {
  unique: true,
})
@Index('IDX_ehs_inspection_org_scheduled', ['organization_id', 'scheduled_date'])
@Index('IDX_ehs_inspection_org_status', ['organization_id', 'status'])
@Index('IDX_ehs_inspection_org_area', ['organization_id', 'area'])
export class EhsInspection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  inspection_number: string;

  @Column({ type: 'varchar', length: 30, default: 'routine' })
  inspection_type: InspectionType;

  @Column({ length: 200, default: '' })
  area: string;

  @Column({ type: 'uuid', nullable: true })
  inspector_id: string | null;

  @Column({ type: Date })
  scheduled_date: string;

  @Column({ type: Date, nullable: true })
  completed_date: string | null;

  @Column({ type: 'varchar', length: 20, default: 'scheduled' })
  status: InspectionStatus;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  score: number | null;

  @Column({ type: 'int', default: 0 })
  findings_count: number;

  @Column({ type: 'int', default: 0 })
  critical_findings: number;

  @Column({ type: 'simple-json', default: '[]' })
  checklist: InspectionChecklistItem[];

  @Column({ type: 'text', default: '' })
  summary: string;

  @Column({ type: Date, nullable: true })
  next_inspection_date: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ehs_permits')
@Check(
  'CHK_ehs_permit_type',
  "permit_type IN ('hot_work','confined_space','work_at_height','electrical','excavation','chemical_handling','lockout_tagout','general')",
)
@Check(
  'CHK_ehs_permit_status',
  "status IN ('draft','requested','approved','active','suspended','closed','rejected','expired')",
)
@Check('CHK_ehs_permit_window', 'valid_to > valid_from')
@Index('UQ_ehs_permit_number', ['organization_id', 'permit_number'], { unique: true })
@Index('IDX_ehs_permit_org_status', ['organization_id', 'status', 'valid_to'])
@Index('IDX_ehs_permit_org_location', ['organization_id', 'location'])
@Index('IDX_ehs_permit_org_window', ['organization_id', 'valid_from', 'valid_to'])
export class EhsPermit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  permit_number: string;

  @Column({ type: 'varchar', length: 30, default: 'general' })
  permit_type: PermitType;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ length: 200, default: '' })
  location: string;

  @Column({ type: 'uuid', nullable: true })
  requested_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string | null;

  @Column({ type: Date, nullable: true })
  approved_at: Date | null;

  @Column({ type: Date })
  valid_from: Date;

  @Column({ type: Date })
  valid_to: Date;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: PermitStatus;

  @Column({ type: 'simple-json', default: '[]' })
  hazards: string[];

  @Column({ type: 'simple-json', default: '[]' })
  precautions: string[];

  @Column({ type: 'simple-json', default: '[]' })
  ppe_required: string[];

  @Column({ type: 'simple-json', default: '[]' })
  workers: string[];

  @Column({ length: 200, default: '' })
  contractor_name: string;

  @Column({ default: false })
  isolation_required: boolean;

  @Column({ default: false })
  gas_test_required: boolean;

  @Column({ type: 'simple-json', nullable: true })
  gas_test_result: GasTestReading | null;

  @Column({ type: 'text', default: '' })
  rejection_reason: string;

  @Column({ type: 'text', default: '' })
  suspension_reason: string;

  @Column({ type: 'text', default: '' })
  closure_notes: string;

  @Column({ type: 'uuid', nullable: true })
  closed_by: string | null;

  @Column({ type: Date, nullable: true })
  closed_at: Date | null;

  @Column({ type: Date, nullable: true })
  activated_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
