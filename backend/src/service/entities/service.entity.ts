import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const WARRANTY_TYPES = [
  'standard',
  'extended',
  'amc',
  'amc_premium',
] as const;
export type WarrantyType = (typeof WARRANTY_TYPES)[number];

export const WARRANTY_STATUSES = ['active', 'expired', 'void'] as const;
export type WarrantyStatus = (typeof WARRANTY_STATUSES)[number];

export const SERVICE_ISSUE_TYPES = [
  'warranty_claim',
  'amc_service',
  'repair',
  'installation',
  'preventive',
] as const;
export type ServiceIssueType = (typeof SERVICE_ISSUE_TYPES)[number];

export const SERVICE_TICKET_STATUSES = [
  'open',
  'assigned',
  'in_progress',
  'on_hold',
  'resolved',
  'closed',
  'cancelled',
] as const;
export type ServiceTicketStatus = (typeof SERVICE_TICKET_STATUSES)[number];

export const SERVICE_TICKET_TRANSITIONS: Record<
  ServiceTicketStatus,
  ServiceTicketStatus[]
> = {
  open: ['assigned', 'in_progress', 'on_hold', 'cancelled'],
  assigned: ['in_progress', 'on_hold', 'cancelled'],
  in_progress: ['on_hold', 'resolved', 'cancelled'],
  on_hold: ['in_progress', 'resolved', 'cancelled'],
  resolved: ['closed', 'in_progress'],
  closed: [],
  cancelled: [],
};

export const SERVICE_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type ServicePriority = (typeof SERVICE_PRIORITIES)[number];

/**
 * Warranty / AMC contract for one serialised unit or product sale. The
 * registration is the authority for whether a service ticket is a covered
 * claim; without an active registration a ticket is a paid repair;
 */
@Entity('service_warranty_registrations')
@Check(
  'CHK_warranty_type',
  "warranty_type IN ('standard','extended','amc','amc_premium')",
)
@Check(
  'CHK_warranty_status',
  "status IN ('active','expired','void')",
)
@Check('CHK_warranty_window', "end_date >= start_date")
@Index('UQ_warranty_number', ['organization_id', 'registration_number'], {
  unique: true,
})
@Index('IDX_warranty_org_status', [
  'organization_id',
  'status',
  'end_date',
])
export class WarrantyRegistration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  registration_number: string;

  @Column({ type: 'varchar', length: 20, default: 'standard' })
  warranty_type: WarrantyType;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: WarrantyStatus;

  @Column({ nullable: true })
  serial_id: string | null;

  @Column({ length: 120, default: '' })
  serial_number: string;

  @Column({ length: 120, default: '' })
  sku: string;

  @Column({ length: 300 })
  item_name: string;

  @Column({ nullable: true })
  product_id: string | null;

  @Column({ nullable: true })
  marketplace_order_id: string | null;

  @Column({ length: 80, default: '' })
  order_reference: string;

  @Column({ length: 300 })
  customer_name: string;

  @Column({ length: 255, default: '' })
  customer_email: string;

  @Column({ length: 40, default: '' })
  customer_phone: string;

  @Column({ type: Date })
  start_date: string;

  @Column({ type: Date })
  end_date: string;

  /** Response SLA in hours committed by this contract. */
  @Column({ default: 48 })
  sla_hours: number;

  @Column({ default: 0 })
  visits_included: number;

  @Column({ default: 0 })
  visits_used: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  contract_value: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'simple-json', nullable: true })
  coverage: {
    parts?: boolean;
    labour?: boolean;
    onsite?: boolean;
    preventive_visits?: number;
  } | null;

  @Column({ type: 'text', default: '' })
  coverage_notes: string;

  @Column({ type: 'text', default: '' })
  terms: string;

  @Column({ nullable: true })
  voided_at: Date | null;

  @Column({ length: 300, default: '' })
  void_reason: string;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  created_by_name: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * A field-service or warranty request. Covered claims are limited by the
 * linked registration's validity and included visits; repairs outside cover
 * are billed with a resolution cost;
 */
@Entity('service_tickets')
@Check(
  'CHK_service_ticket_issue',
  "issue_type IN ('warranty_claim','amc_service','repair','installation','preventive')",
)
@Check(
  'CHK_service_ticket_status',
  "status IN ('open','assigned','in_progress','on_hold','resolved','closed','cancelled')",
)
@Check(
  'CHK_service_ticket_priority',
  "priority IN ('low','normal','high','urgent')",
)
@Check('CHK_service_ticket_cost', 'resolution_cost >= 0')
@Index('UQ_service_ticket_number', ['organization_id', 'ticket_number'], {
  unique: true,
})
@Index('IDX_service_ticket_org_status', [
  'organization_id',
  'status',
  'sla_due_at',
])
export class ServiceTicket {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  ticket_number: string;

  @Column({ nullable: true })
  warranty_id: string | null;

  @Column({ nullable: true })
  serial_id: string | null;

  @Column({ length: 120, default: '' })
  serial_number: string;

  @Column({ length: 120, default: '' })
  sku: string;

  @Column({ length: 300, default: '' })
  item_name: string;

  @Column({ type: 'varchar', length: 20, default: 'repair' })
  issue_type: ServiceIssueType;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: ServiceTicketStatus;

  @Column({ type: 'varchar', length: 20, default: 'normal' })
  priority: ServicePriority;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ length: 300, default: '' })
  customer_name: string;

  @Column({ length: 255, default: '' })
  customer_contact: string;

  @Column({ length: 500, default: '' })
  service_location: string;

  @Column({ nullable: true })
  assignee_id: string | null;

  @Column({ length: 200, default: '' })
  assignee_name: string;

  @Column({ nullable: true })
  sla_due_at: Date | null;

  @Column({ type: 'text', default: '' })
  resolution: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  resolution_cost: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  /** Populated when a ticket is raised under a covered warranty claim. */
  @Column({ default: false })
  covered_by_warranty: boolean;

  @Column({ nullable: true })
  resolved_at: Date | null;

  @Column({ nullable: true })
  closed_at: Date | null;

  @Column({ nullable: true })
  resolved_by: string | null;

  @Column({ length: 200, default: '' })
  resolved_by_name: string;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  created_by_name: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Ticket timeline: assignment, site visits, parts, hold reasons and the
 * closing resolution — the evidence trail a customer escalation is settled
 * against;
 */
@Entity('service_ticket_events')
@Index('IDX_service_ticket_events', ['ticket_id', 'created_at'])
export class ServiceTicketEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  ticket_id: string;

  @Column({ length: 40 })
  kind: string;

  @Column({ length: 500 })
  message: string;

  @Column({ length: 40, default: '' })
  from_status: string;

  @Column({ length: 40, default: '' })
  to_status: string;

  @Column({ nullable: true })
  actor_id: string | null;

  @Column({ length: 200, default: '' })
  actor_name: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn()
  created_at: Date;
}
