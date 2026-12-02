import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const WARRANTY_STATUSES = ['active', 'expired', 'void'] as const;
export type WarrantyStatus = (typeof WARRANTY_STATUSES)[number];

export const SERVICE_TYPES = ['warranty_claim', 'amc_visit', 'paid_repair', 'installation'] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export const SERVICE_PRIORITIES = ['low', 'normal', 'high', 'critical'] as const;
export type ServicePriority = (typeof SERVICE_PRIORITIES)[number];

export const TICKET_STATUSES = [
  'open',
  'assigned',
  'in_progress',
  'resolved',
  'closed',
  'cancelled',
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  open: ['assigned', 'in_progress', 'cancelled'],
  assigned: ['in_progress', 'open', 'cancelled'],
  in_progress: ['resolved', 'assigned', 'cancelled'],
  resolved: ['closed', 'in_progress'],
  closed: [],
  cancelled: [],
};

@Entity('warranty_plans')
@Check('CHK_warranty_plan_coverage', 'coverage_months >= 1 AND coverage_months <= 120')
@Check('CHK_warranty_plan_response', 'response_hours > 0')
@Index('UQ_warranty_plan_name', ['organization_id', 'name'], { unique: true })
export class WarrantyPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 160 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  /** Contract coverage length in months. */
  @Column({ type: 'int', default: 12 })
  coverage_months: number;

  /** SLA for first response, in hours. */
  @Column({ type: 'int', default: 24 })
  response_hours: number;

  /** SLA for full resolution, in hours. */
  @Column({ type: 'int', default: 120 })
  resolution_hours: number;

  @Column({ type: 'int', default: 0 })
  visits_per_year: number;

  @Column({ default: true })
  parts_covered: boolean;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('warranty_registrations')
@Check('CHK_warranty_reg_status', "status IN ('active','expired','void')")
@Index('UQ_warranty_registration_number', ['organization_id', 'registration_number'], {
  unique: true,
})
@Index('IDX_warranty_reg_org_end', ['organization_id', 'warranty_end_date'])
export class WarrantyRegistration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  registration_number: string;

  @Column({ length: 300 })
  product_name: string;

  @Column({ length: 120, default: '' })
  serial_number: string;

  @Column({ length: 200, default: '' })
  supplier_name: string;

  @Column('uuid', { nullable: true })
  supplier_id: string | null;

  @Column('uuid', { nullable: true })
  purchase_order_id: string | null;

  @Column({ length: 100, default: '' })
  po_number: string;

  @Column({ length: 200, default: '' })
  invoice_reference: string;

  @Column({ length: 200 })
  customer_name: string;

  @Column({ length: 180, default: '' })
  customer_contact: string;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column('uuid', { nullable: true })
  warranty_plan_id: string | null;

  /** Coverage snapshot captured from the plan at registration time. */
  @Column({ type: 'int', default: 12 })
  coverage_months: number;

  @Column({ type: 'int', default: 24 })
  response_hours: number;

  @Column({ type: 'int', default: 120 })
  resolution_hours: number;

  @Column({ type: Date })
  sold_date: Date;

  @Column({ type: Date })
  warranty_end_date: Date;

  @Column('uuid', { nullable: true })
  amc_plan_id: string | null;

  @Column({ type: 'varchar', length: 16, default: 'active' })
  status: WarrantyStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  created_by_name: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('warranty_service_tickets')
@Check('CHK_warranty_ticket_status', "status IN ('open','assigned','in_progress','resolved','closed','cancelled')")
@Check('CHK_warranty_ticket_cost', 'resolution_cost >= 0')
@Index('UQ_warranty_ticket_number', ['organization_id', 'ticket_number'], { unique: true })
@Index('IDX_warranty_tickets_org_status', ['organization_id', 'status', 'created_at'])
export class WarrantyServiceTicket {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  ticket_number: string;

  @Column('uuid', { nullable: true })
  registration_id: string | null;

  @Column({ length: 200, default: '' })
  customer_name: string;

  @Column({ length: 180, default: '' })
  customer_contact: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 24, default: 'warranty_claim' })
  service_type: ServiceType;

  @Column({ type: 'varchar', length: 16, default: 'normal' })
  priority: ServicePriority;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: TicketStatus;

  /** Computed SLA deadlines stored for breach reporting. */
  @Column({ type: Date, nullable: true })
  response_due_at: Date | null;

  @Column({ type: Date, nullable: true })
  resolution_due_at: Date | null;

  @Column('uuid', { nullable: true })
  assigned_to: string | null;

  @Column({ length: 200, default: '' })
  assigned_to_name: string;

  @Column({ type: Date, nullable: true })
  first_response_at: Date | null;

  @Column({ type: Date, nullable: true })
  scheduled_at: Date | null;

  @Column({ type: Date, nullable: true })
  resolved_at: Date | null;

  @Column({ type: Date, nullable: true })
  closed_at: Date | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  resolution_cost: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'text', default: '' })
  resolution_notes: string;

  @Column('uuid', { nullable: true })
  operations_task_id: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  created_by_name: string;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
