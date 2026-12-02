import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';

// Enhanced Security Event with threat intelligence
export type EventCorrelationId = string;

@Entity('security_events_enhanced')
@Index('IDX_security_event_org_type_severity', ['organization_id', 'event_type', 'severity'])
@Index('IDX_security_event_org_created', ['organization_id', 'created_at'])
@Index('IDX_security_event_user_created', ['user_id', 'created_at'])
@Index('IDX_security_event_ip', ['ip_address'])
@Index('IDX_security_event_correlation', ['correlation_id'])
export class SecurityEventEnhanced {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 36, nullable: true })
  user_id: string | null;

  @Column({ length: 80 })
  event_type: string;

  @Column({ type: 'varchar', length: 40 })
  severity: 'low' | 'medium' | 'high' | 'critical';

  @Column('text')
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ length: 100, nullable: true })
  ip_address: string | null;

  @Column({ nullable: true })
  user_agent: string | null;

  @Column({ default: false })
  is_resolved: boolean;

  @Column({ length: 36, nullable: true })
  resolved_by: string | null;

  @Column({ nullable: true })
  resolved_at: Date | null;

  @Column({ length: 200, nullable: true })
  resolution_notes: string | null;

  @Column({ default: false })
  requires_attention: boolean;

  @Column({ default: false })
  is_escalated: boolean;

  @Column({ length: 36, nullable: true })
  escalated_by: string | null;

  @Column({ nullable: true })
  escalated_at: Date | null;

  @Column({ length: 255, nullable: true })
  correlation_id: string | null;

  @Column({ type: 'simple-array', default: '' })
  related_event_ids: string[];

  @Column({ type: 'simple-json', default: '{}' })
  threat_intel: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  alert_rule_hit: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('security_alert_rules')
@Index('IDX_alert_rule_org_active', ['organization_id', 'is_active'])
@Index('UQ_alert_rule_org_name', ['organization_id', 'name'], { unique: true })
export class SecurityAlertRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column('text')
  description: string;

  @Column({ length: 80 })
  event_type: string;

  @Column({ type: 'varchar', length: 40 })
  severity_threshold: 'low' | 'medium' | 'high' | 'critical';

  @Column({ type: 'text', nullable: true })
  condition: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  notification_config: Record<string, any>;

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: 0 })
  trigger_count: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('security_threat_indicators')
@Index('IDX_threat_org_type', ['organization_id', 'type'])
@Index('IDX_threat_value', ['value'], { unique: true })
@Index('IDX_threat_expires', ['expires_at'])
export class ThreatIndicator {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 50 })
  type: string;

  @Column({ length: 500 })
  value: string;

  @Column({ length: 500, nullable: true })
  description: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  expires_at: Date | null;

  @Column({ default: false })
  is_active: boolean;

  @Column({ length: 36, nullable: true })
  added_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('security_incidents')
@Index('IDX_incident_org_status', ['organization_id', 'status'])
@Index('IDX_incident_org_created', ['organization_id', 'created_at'])
@Index('IDX_incident_owner', ['assigned_to'])
export class SecurityIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 200 })
  title: string;

  @Column('text')
  description: string;

  @Column({ type: 'varchar', length: 20 })
  status: 'open' | 'in_progress' | 'resolved' | 'closed' | 'escalated';

  @Column({ type: 'varchar', length: 40 })
  priority: 'low' | 'medium' | 'high' | 'critical';

  @Column({ length: 36, nullable: true })
  assigned_to: string | null;

  @Column({ length: 36, nullable: true })
  reported_by: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  related_events: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  impact_assessment: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  remediation_steps: Record<string, any>;

  @Column({ nullable: true })
  started_at: Date | null;

  @Column({ nullable: true })
  resolved_at: Date | null;

  @Column({ nullable: true })
  closed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('compliance_audit_trail')
@Index('IDX_compliance_org_type', ['organization_id', 'audit_type'])
@Index('IDX_compliance_org_created', ['organization_id', 'created_at'])
export class ComplianceAuditTrail {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 100 })
  audit_type: string;

  @Column({ length: 36 })
  related_entity_id: string;

  @Column({ length: 50 })
  action_performed: string;

  @Column({ length: 36, nullable: true })
  performed_by: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  audit_details: Record<string, any>;

  @Column({ type: 'varchar', length: 20 })
  compliance_standard: string;

  @Column({ default: true })
  is_compliant: boolean;

  @Column({ nullable: true })
  compliance_verified_at: Date | null;

  @Column({ length: 36, nullable: true })
  verified_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}