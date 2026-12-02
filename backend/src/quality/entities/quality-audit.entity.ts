import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const AUDIT_ACTIONS = [
  'inspection_created',
  'inspection_updated',
  'inspection_closed',
  'ncr_created',
  'ncr_updated',
  'ncr_closed',
  'ncr_escalated',
  'root_cause_identified',
  'capa_implemented',
  'supply_chain_disruption',
  'quality_alert_raised',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

@Index('IDX_quality_audit_org_action', ['organization_id', 'action', 'created_at'])
@Index('IDX_quality_audit_resource', ['organization_id', 'resource_type', 'resource_id'])
@Entity('quality_audit_trail')
export class QualityAuditTrail {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 50 })
  action: AuditAction;

  @Column({ length: 50 })
  resource_type: string;

  @Column()
  resource_id: string;

  @Column('uuid', { nullable: true })
  actor_user_id: string | null;

  @Column({ length: 200, nullable: true })
  actor_name: string | null;

  @Column({ type: 'text', nullable: true })
  details: string | null;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any> | null;

  @Column({ nullable: true })
  related_inspection_id: string | null;

  @Column({ nullable: true })
  related_ncr_id: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}