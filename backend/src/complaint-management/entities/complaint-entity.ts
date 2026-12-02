import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COMPLAINT_STATUS = [
  'open',
  'acknowledged',
  'investigating',
  'escalated',
  'resolved',
  'closed',
  'reopened',
  'rejected',
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUS)[number];

export const COMPLAINT_PRIORITY = ['low', 'medium', 'high', 'critical'] as const;
export type ComplaintPriority = (typeof COMPLAINT_PRIORITY)[number];

export const COMPLAINT_CHANNEL = [
  'email',
  'phone',
  'web',
  'chat',
  'portal',
  'social',
  'in_person',
] as const;
export type ComplaintChannel = (typeof COMPLAINT_CHANNEL)[number];

export const COMPLAINT_CATEGORY = [
  'product_quality',
  'delivery_delay',
  'billing_error',
  'service_issue',
  'product_defect',
  'wrong_item',
  'return_issue',
  'pricing_dispute',
  'technical_support',
  'other',
] as const;
export type ComplaintCategory = (typeof COMPLAINT_CATEGORY)[number];

export interface ComplaintInteraction {
  id: string;
  channel: ComplaintChannel;
  direction: 'inbound' | 'outbound';
  subject: string;
  message: string;
  created_at: string;
  created_by: string;
  attachments?: string[];
}

export interface ComplaintSLA {
  first_response_due: string;
  resolution_due: string;
  first_response_at: string | null;
  resolved_at: string | null;
  breached: boolean;
}

@Entity('complaints')
@Check(
  'CHK_complaint_status',
  "status IN ('open','acknowledged','investigating','escalated','resolved','closed','reopened','rejected')",
)
@Check(
  'CHK_complaint_priority',
  "priority IN ('low','medium','high','critical')",
)
@Check(
  'CHK_complaint_channel',
  "channel IN ('email','phone','web','chat','portal','social','in_person')",
)
@Check(
  'CHK_complaint_category',
  "category IN ('product_quality','delivery_delay','billing_error','service_issue','product_defect','wrong_item','return_issue','pricing_dispute','technical_support','other')",
)
@Index('UQ_complaint_number', ['organization_id', 'complaint_number'], { unique: true })
@Index('IDX_complaint_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_complaint_org_customer', ['organization_id', 'customer_id'])
@Index('IDX_complaint_org_priority', ['organization_id', 'priority'])
export class Complaint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  complaint_number: string;

  @Column({ type: 'uuid', nullable: true })
  customer_id: string | null;

  @Column({ length: 160, default: '' })
  customer_name: string;

  @Column({ length: 240, default: '' })
  customer_email: string;

  @Column({ length: 60, default: '' })
  customer_phone: string;

  @Column({ type: 'varchar', length: 40, default: '' })
  category: ComplaintCategory;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  priority: ComplaintPriority;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: ComplaintStatus;

  @Column({ type: 'varchar', length: 30, default: '' })
  channel: ComplaintChannel;

  @Column({ type: 'text', default: '' })
  subject: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'simple-json', default: '[]' })
  interactions: ComplaintInteraction[];

  @Column({ type: 'text', default: '' })
  root_cause: string;

  @Column({ type: 'text', default: '' })
  resolution: string;

  @Column({ type: 'simple-json', default: '{}' })
  sla: ComplaintSLA;

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string | null;

  @Column({ type: 'uuid', nullable: true })
  assigned_to_team: string | null;

  @Column({ type: 'uuid', nullable: true })
  escalated_to: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  customer_satisfaction_score: number;

  @Column({ type: 'text', default: '' })
  satisfaction_feedback: string;

  @Column({ type: 'boolean', default: false })
  is_escalated: boolean;

  @Column({ type: 'boolean', default: false })
  is_sla_breached: boolean;

  @Column({ nullable: true })
  acknowledged_at: Date | null;

  @Column({ nullable: true })
  resolved_at: Date | null;

  @Column({ nullable: true })
  closed_at: Date | null;

  @Column({ nullable: true })
  reopened_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  resolved_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  closed_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('complaint_escalations')
@Index('IDX_complaint_escalation_org_complaint', ['organization_id', 'complaint_id'])
export class ComplaintEscalation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  complaint_id: string;

  @Column({ length: 40, default: '' })
  reason: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  escalated_from: string | null;

  @Column({ type: 'uuid', nullable: true })
  escalated_to: string | null;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  priority: ComplaintPriority;

  @Column({ nullable: true })
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('complaint_sla_policies')
@Index('UQ_complaint_sla_policy_org_category', ['organization_id', 'category', 'priority'], { unique: true })
export class ComplaintSLAPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'varchar', length: 40, default: '' })
  category: ComplaintCategory;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  priority: ComplaintPriority;

  @Column({ type: 'int', default: 4 })
  first_response_hours: number;

  @Column({ type: 'int', default: 24 })
  resolution_hours: number;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('complaint_feedback')
@Index('IDX_complaint_feedback_org_complaint', ['organization_id', 'complaint_id'])
export class ComplaintFeedback {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  complaint_id: string;

  @Column({ type: 'int', default: 0 })
  rating: number;

  @Column({ type: 'text', default: '' })
  comment: string;

  @Column({ type: 'uuid', nullable: true })
  submitted_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
