import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
  OneToOne,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { Warehouse } from '../../inventory/entities';
import { ProductionWorkOrder } from '../../production/entities/production-work-order.entity';

export enum ServiceRequestStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  TRIAGED = 'triaged',
  SCHEDULED = 'scheduled',
  DISPATCHED = 'dispatched',
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  CLOSED = 'closed',
}

export enum ServiceRequestPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
  EMERGENCY = 'emergency',
}

export enum ServiceRequestType {
  INSTALLATION = 'installation',
  MAINTENANCE = 'maintenance',
  REPAIR = 'repair',
  INSPECTION = 'inspection',
  CALIBRATION = 'calibration',
  UPGRADE = 'upgrade',
  DECOMMISSION = 'decommission',
  WARRANTY = 'warranty',
  RECALL = 'recall',
  CONSULTATION = 'consultation',
}

export enum AppointmentStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  EN_ROUTE = 'en_route',
  ON_SITE = 'on_site',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  NO_SHOW = 'no_show',
  RESCHEDULED = 'rescheduled',
}

export enum TechnicianStatus {
  AVAILABLE = 'available',
  BUSY = 'busy',
  ON_BREAK = 'on_break',
  OFFLINE = 'offline',
  ON_LEAVE = 'on_leave',
}

export enum SkillLevel {
  BEGINNER = 'beginner',
  INTERMEDIATE = 'intermediate',
  ADVANCED = 'advanced',
  EXPERT = 'expert',
  MASTER = 'master',
}

export enum ContractType {
  WARRANTY = 'warranty',
  AMC = 'amc',
  EXTENDED_WARRANTY = 'extended_warranty',
  SERVICE_LEVEL = 'service_level',
  PREVENTIVE_MAINTENANCE = 'preventive_maintenance',
  ON_DEMAND = 'on_demand',
}

export enum SlaStatus {
  MET = 'met',
  BREACHED = 'breached',
  AT_RISK = 'at_risk',
  PENDING = 'pending',
}

@Entity('fsm_service_requests')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'priority'])
@Index(['organization_id', 'requested_date'])
@Index(['service_request_number'], { unique: true })
export class ServiceRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50, unique: true })
  service_request_number: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ServiceRequestType,
    default: ServiceRequestType.REPAIR,
  })
  type: ServiceRequestType;

  @Column({
    type: 'simple-enum',
    enum: ServiceRequestStatus,
    default: ServiceRequestStatus.DRAFT,
  })
  status: ServiceRequestStatus;

  @Column({
    type: 'simple-enum',
    enum: ServiceRequestPriority,
    default: ServiceRequestPriority.NORMAL,
  })
  priority: ServiceRequestPriority;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'customer_id' })
  customer: Organization;

  @Column({ type: 'uuid' })
  customer_id: string;

  @Column({ length: 255, nullable: true })
  customer_contact_name: string;

  @Column({ length: 100, nullable: true })
  customer_contact_phone: string;

  @Column({ length: 255, nullable: true })
  customer_contact_email: string;

  @Column({ type: 'simple-json', nullable: true })
  service_address: Record<string, any>;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  product_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_serial_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_model: string;

  @Column({ type: 'text', nullable: true })
  problem_description: string;

  @Column({ type: 'simple-json', nullable: true })
  symptoms: Record<string, any>;

  @Column({ type: Date, nullable: true })
  requested_date: Date;

  @Column({ type: Date, nullable: true })
  preferred_date: Date;

  @Column({ type: Date, nullable: true })
  sla_deadline: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: User;

  @Column({ type: 'uuid', nullable: true })
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'triaged_by_id' })
  triagedBy: User;

  @Column({ type: 'uuid', nullable: true })
  triaged_by_id: string;

  @Column({ type: Date, nullable: true })
  triaged_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  custom_fields: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => ServiceAppointment, (a) => a.serviceRequest)
  appointments: ServiceAppointment[];

  @OneToMany(() => ServiceTask, (t) => t.serviceRequest)
  tasks: ServiceTask[];

  @OneToMany(() => ServicePart, (p) => p.serviceRequest)
  parts: ServicePart[];

  @OneToMany(() => ServiceTimeEntry, (e) => e.serviceRequest)
  timeEntries: ServiceTimeEntry[];

  @OneToMany(() => ServiceNote, (n) => n.serviceRequest)
  notes: ServiceNote[];

  @OneToMany(() => ServiceSla, (s) => s.serviceRequest)
  slas: ServiceSla[];
}

@Entity('fsm_service_appointments')
@Index(['organization_id', 'technician_id', 'scheduled_start'])
@Index(['organization_id', 'status', 'scheduled_start'])
@Index(['service_request_id', 'status'])
export class ServiceAppointment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ServiceRequest)
  @JoinColumn({ name: 'service_request_id' })
  serviceRequest: ServiceRequest;

  @Column({ type: 'uuid' })
  service_request_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'technician_id' })
  technician: User;

  @Column({ type: 'uuid' })
  technician_id: string;

  @Column({
    type: 'simple-enum',
    enum: AppointmentStatus,
    default: AppointmentStatus.PENDING,
  })
  status: AppointmentStatus;

  @Column({ type: Date })
  scheduled_start: Date;

  @Column({ type: Date })
  scheduled_end: Date;

  @Column({ type: Date, nullable: true })
  actual_start: Date;

  @Column({ type: Date, nullable: true })
  actual_end: Date;

  @Column({ type: 'int', nullable: true })
  duration_minutes: number;

  @Column({ type: 'simple-json', nullable: true })
  location: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'simple-json', nullable: true })
  check_in_data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  check_out_data: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  parent_appointment_id: string;

  @ManyToOne(() => ServiceAppointment, { nullable: true })
  @JoinColumn({ name: 'parent_appointment_id' })
  parentAppointment: ServiceAppointment;

  @OneToMany(() => ServiceAppointment, (a) => a.parentAppointment)
  childAppointments: ServiceAppointment[];

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => ServiceTask, (t) => t.appointment)
  tasks: ServiceTask[];
}

@Entity('fsm_service_tasks')
@Index(['service_request_id', 'status'])
@Index(['appointment_id', 'sequence'])
export class ServiceTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ServiceRequest)
  @JoinColumn({ name: 'service_request_id' })
  serviceRequest: ServiceRequest;

  @Column({ type: 'uuid' })
  service_request_id: string;

  @ManyToOne(() => ServiceAppointment, { nullable: true })
  @JoinColumn({ name: 'appointment_id' })
  appointment: ServiceAppointment;

  @Column({ type: 'uuid', nullable: true })
  appointment_id: string;

  @Column({ type: 'int' })
  sequence: number;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  instructions: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  expected_outcome: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  actual_outcome: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  checklist: Record<string, any>;

  @Column({ type: 'simple-enum', enum: ['pending', 'in_progress', 'completed', 'skipped', 'failed'], default: 'pending' })
  status: string;

  @Column({ type: Date, nullable: true })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: User;

  @Column({ type: 'uuid', nullable: true })
  assigned_to_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('fsm_service_parts')
@Index(['service_request_id', 'status'])
@Index(['appointment_id', 'part_id'])
export class ServicePart {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ServiceRequest)
  @JoinColumn({ name: 'service_request_id' })
  serviceRequest: ServiceRequest;

  @Column({ type: 'uuid' })
  service_request_id: string;

  @ManyToOne(() => ServiceAppointment, { nullable: true })
  @JoinColumn({ name: 'appointment_id' })
  appointment: ServiceAppointment;

  @Column({ type: 'uuid', nullable: true })
  appointment_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'part_id' })
  part: Product;

  @Column({ type: 'uuid' })
  part_id: string;

  @Column({ type: 'decimal', precision: 15, scale: 4 })
  quantity_requested: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  quantity_used: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  quantity_returned: number;

  @Column({ type: 'simple-enum', enum: ['requested', 'allocated', 'picked', 'delivered', 'used', 'returned'], default: 'requested' })
  status: string;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  unit_price: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  total_price: number;

  @Column({ type: 'boolean', default: false })
  is_warranty: boolean;

  @Column({ type: 'boolean', default: false })
  is_billable: boolean;

  @ManyToOne(() => Warehouse, { nullable: true })
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @Column({ type: 'uuid', nullable: true })
  warehouse_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('fsm_service_time_entries')
@Index(['service_request_id', 'technician_id', 'date'])
@Index(['appointment_id', 'technician_id'])
export class ServiceTimeEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ServiceRequest)
  @JoinColumn({ name: 'service_request_id' })
  serviceRequest: ServiceRequest;

  @Column({ type: 'uuid' })
  service_request_id: string;

  @ManyToOne(() => ServiceAppointment, { nullable: true })
  @JoinColumn({ name: 'appointment_id' })
  appointment: ServiceAppointment;

  @Column({ type: 'uuid', nullable: true })
  appointment_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'technician_id' })
  technician: User;

  @Column({ type: 'uuid' })
  technician_id: string;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  hours_worked: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  travel_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  overtime_hours: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  hourly_rate: number;

  @Column({ type: 'simple-enum', enum: ['regular', 'overtime', 'travel', 'standby', 'emergency'], default: 'regular' })
  entry_type: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'boolean', default: true })
  is_billable: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('fsm_service_notes')
@Index(['service_request_id', 'created_at'])
export class ServiceNote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ServiceRequest)
  @JoinColumn({ name: 'service_request_id' })
  serviceRequest: ServiceRequest;

  @Column({ type: 'uuid' })
  service_request_id: string;

  @ManyToOne(() => ServiceAppointment, { nullable: true })
  @JoinColumn({ name: 'appointment_id' })
  appointment: ServiceAppointment;

  @Column({ type: 'uuid', nullable: true })
  appointment_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'author_id' })
  author: User;

  @Column({ type: 'uuid' })
  author_id: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'simple-enum', enum: ['internal', 'customer', 'technician', 'system'], default: 'internal' })
  note_type: string;

  @Column({ type: 'boolean', default: false })
  is_pinned: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('fsm_technicians')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'employee_id'])
export class Technician {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ length: 50 })
  employee_id: string;

  @Column({ length: 100, nullable: true })
  employee_number: string;

  @Column({
    type: 'simple-enum',
    enum: TechnicianStatus,
    default: TechnicianStatus.AVAILABLE,
  })
  status: TechnicianStatus;

  @Column({ type: 'simple-json', nullable: true })
  skills: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  certifications: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  specializations: string[];

  @Column({ type: 'simple-json', nullable: true })
  territories: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  working_hours: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  availability: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  location: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  max_daily_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  max_weekly_hours: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  hourly_cost: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  hourly_rate: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => TechnicianSkill, (s) => s.technician)
  technicianSkills: TechnicianSkill[];

  @OneToMany(() => TechnicianSchedule, (s) => s.technician)
  schedules: TechnicianSchedule[];
}

@Entity('fsm_technician_skills')
@Index(['technician_id', 'skill_category'])
@Index(['technician_id', 'skill_name'])
export class TechnicianSkill {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Technician)
  @JoinColumn({ name: 'technician_id' })
  technician: Technician;

  @Column({ type: 'uuid' })
  technician_id: string;

  @Column({ length: 100 })
  skill_category: string;

  @Column({ length: 100 })
  skill_name: string;

  @Column({
    type: 'simple-enum',
    enum: SkillLevel,
    default: SkillLevel.BEGINNER,
  })
  level: SkillLevel;

  @Column({ type: 'boolean', default: true })
  is_certified: boolean;

  @Column({ type: Date, nullable: true })
  certified_at: Date;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('fsm_technician_schedules')
@Index(['technician_id', 'date'])
@Index(['technician_id', 'status'])
export class TechnicianSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Technician)
  @JoinColumn({ name: 'technician_id' })
  technician: Technician;

  @Column({ type: 'uuid' })
  technician_id: string;

  @Column({ type: Date })
  date: Date;

  @Column({ type: Date, nullable: true })
  shift_start: Date;

  @Column({ type: Date, nullable: true })
  shift_end: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  scheduled_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  actual_hours: number;

  @Column({ type: 'simple-enum', enum: ['scheduled', 'confirmed', 'completed', 'cancelled', 'absent'], default: 'scheduled' })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  appointments: string[];

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('fsm_service_contracts')
@Index(['organization_id', 'customer_id', 'status'])
@Index(['organization_id', 'contract_number'], { unique: true })
@Index(['organization_id', 'start_date', 'end_date'])
export class ServiceContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50, unique: true })
  contract_number: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ContractType,
  })
  type: ContractType;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'customer_id' })
  customer: Organization;

  @Column({ type: 'uuid' })
  customer_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: Date })
  start_date: Date;

  @Column({ type: Date })
  end_date: Date;

  @Column({ type: 'boolean', default: false })
  auto_renew: boolean;

  @Column({ type: 'int', nullable: true })
  renewal_notice_days: number;

  @Column({ type: 'simple-json', nullable: true })
  coverage: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  exclusions: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  terms: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  pricing: Record<string, any>;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  annual_value: number;

  @Column({ type: 'simple-enum', enum: ['draft', 'active', 'expired', 'cancelled', 'renewed'], default: 'draft' })
  status: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy: User;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => ServiceContractSla, (s) => s.contract)
  slas: ServiceContractSla[];

  @OneToMany(() => ServiceContractAsset, (a) => a.contract)
  assets: ServiceContractAsset[];
}

@Entity('fsm_service_contract_slas')
@Index(['contract_id', 'priority'])
export class ServiceContractSla {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ServiceContract)
  @JoinColumn({ name: 'contract_id' })
  contract: ServiceContract;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50 })
  priority: string;

  @Column({ type: 'int' })
  response_time_hours: number;

  @Column({ type: 'int' })
  resolution_time_hours: number;

  @Column({ type: 'simple-json', nullable: true })
  business_hours: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  exclusions: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  escalation_rules: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('fsm_service_contract_assets')
@Index(['contract_id', 'asset_id'])
export class ServiceContractAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ServiceContract)
  @JoinColumn({ name: 'contract_id' })
  contract: ServiceContract;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ type: 'uuid' })
  asset_id: string;

  @Column({ length: 100, nullable: true })
  asset_type: string;

  @Column({ length: 255, nullable: true })
  asset_name: string;

  @Column({ length: 100, nullable: true })
  serial_number: string;

  @Column({ length: 100, nullable: true })
  model: string;

  @Column({ type: 'simple-json', nullable: true })
  location: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('fsm_service_slas')
@Index(['service_request_id', 'status'])
@Index(['status', 'resolution_deadline'])
export class ServiceSla {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ServiceRequest)
  @JoinColumn({ name: 'service_request_id' })
  serviceRequest: ServiceRequest;

  @Column({ type: 'uuid' })
  service_request_id: string;

  @ManyToOne(() => ServiceContractSla, { nullable: true })
  @JoinColumn({ name: 'contract_sla_id' })
  contractSla: ServiceContractSla;

  @Column({ type: 'uuid', nullable: true })
  contract_sla_id: string;

  @Column({ length: 100 })
  sla_name: string;

  @Column({ type: 'int' })
  response_time_hours: number;

  @Column({ type: 'int' })
  resolution_time_hours: number;

  @Column({
    type: 'simple-enum',
    enum: SlaStatus,
    default: SlaStatus.PENDING,
  })
  status: SlaStatus;

  @Column({ type: Date, nullable: true })
  response_deadline: Date;

  @Column({ type: Date, nullable: true })
  resolution_deadline: Date;

  @Column({ type: Date, nullable: true })
  responded_at: Date;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  response_time_actual_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  resolution_time_actual_hours: number;

  @Column({ type: 'simple-json', nullable: true })
  breaches: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('fsm_dispatch_board')
@Index(['organization_id', 'date'])
@Index(['organization_id', 'technician_id', 'date'])
export class DispatchBoard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: Date })
  date: Date;

  @ManyToOne(() => Technician)
  @JoinColumn({ name: 'technician_id' })
  technician: Technician;

  @Column({ type: 'uuid' })
  technician_id: string;

  @Column({ type: 'simple-json', nullable: true })
  appointments: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_scheduled_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  utilization_percentage: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

