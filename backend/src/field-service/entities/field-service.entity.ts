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
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

export enum WorkOrderStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  DISPATCHED = 'dispatched',
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  CLOSED = 'closed',
}

export enum WorkOrderPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
  EMERGENCY = 'emergency',
}

export enum WorkOrderType {
  INSTALLATION = 'installation',
  MAINTENANCE = 'maintenance',
  REPAIR = 'repair',
  INSPECTION = 'inspection',
  CALIBRATION = 'calibration',
  UPGRADE = 'upgrade',
  DECOMMISSION = 'decommission',
  SURVEY = 'survey',
  TRAINING = 'training',
  OTHER = 'other',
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
  CERTIFIED = 'certified',
}

export enum AppointmentStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  NO_SHOW = 'no_show',
  RESCHEDULED = 'rescheduled',
}

export enum ContractType {
  PREVENTIVE = 'preventive',
  CORRECTIVE = 'corrective',
  COMPREHENSIVE = 'comprehensive',
  TIME_MATERIAL = 'time_material',
  MANAGED_SERVICE = 'managed_service',
}

export enum SLAStatus {
  MET = 'met',
  BREACHED = 'breached',
  AT_RISK = 'at_risk',
  NOT_APPLICABLE = 'not_applicable',
}

@Entity('fs_technicians')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'employee_id'], { unique: true })
@Index(['user_id', 'organization_id'], { unique: true })
export class Technician {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  employee_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  user_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'varchar', length: 100 })
  first_name: string;

  @Column({ type: 'varchar', length: 100 })
  last_name: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  email: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phone: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  mobile: string;

  @Column({ type: 'enum', enum: TechnicianStatus, default: TechnicianStatus.AVAILABLE })
  status: TechnicianStatus;

  @Column({ type: 'jsonb', nullable: true })
  skills: {
    skill_id: string;
    skill_name: string;
    level: SkillLevel;
    certified: boolean;
    certification_expiry?: Date;
    certifications: string[];
  }[];

  @Column({ type: 'jsonb', nullable: true })
  certifications: {
    name: string;
    issuer: string;
    issued_date: Date;
    expiry_date?: Date;
    credential_id?: string;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  territories: {
    territory_id: string;
    territory_name: string;
    is_primary: boolean;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  working_hours: {
    timezone: string;
    schedule: {
      day: number; // 0-6
      start_time: string; // HH:mm
      end_time: string;
      break_start?: string;
      break_end?: string;
    }[];
    exceptions: {
      date: Date;
      start_time?: string;
      end_time?: string;
      is_off: boolean;
    }[];
  };

  @Column({ type: 'jsonb', nullable: true })
  location: {
    type: 'Point';
    coordinates: number[]; // [longitude, latitude]
    address?: string;
    last_updated: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  vehicle: {
    vehicle_id: string;
    make: string;
    model: string;
    year: number;
    license_plate: string;
    fuel_type: string;
    capacity: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  tools_equipment: {
    item_id: string;
    name: string;
    serial_number?: string;
    condition: string;
    last_calibration?: Date;
    next_calibration?: Date;
  }[];

  @Column({ type: 'int', default: 0 })
  max_concurrent_jobs: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  hourly_rate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overtime_rate: number;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  manager_id: string;

  @ManyToOne(() => Technician, { nullable: true })
  @JoinColumn({ name: 'manager_id' })
  manager: Technician;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => WorkOrder, (wo) => wo.assignedTechnician)
  assignedWorkOrders: WorkOrder[];

  @OneToMany(() => WorkOrder, (wo) => wo.createdByTechnician)
  createdWorkOrders: WorkOrder[];

  @OneToMany(() => Appointment, (a) => a.technician)
  appointments: Appointment[];

  get full_name(): string {
    return `${this.first_name} ${this.last_name}`;
  }

  get is_available(): boolean {
    return this.status === TechnicianStatus.AVAILABLE;
  }
}

@Entity('fs_work_orders')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'work_order_number'], { unique: true })
@Index(['organization_id', 'account_id'])
@Index(['organization_id', 'assigned_technician_id'])
@Index(['organization_id', 'scheduled_start'])
@Index(['organization_id', 'priority'])
export class WorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  work_order_number: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: WorkOrderType })
  work_order_type: WorkOrderType;

  @Column({ type: 'enum', enum: WorkOrderStatus, default: WorkOrderStatus.DRAFT })
  status: WorkOrderStatus;

  @Column({ type: 'enum', enum: WorkOrderPriority, default: WorkOrderPriority.MEDIUM })
  priority: WorkOrderPriority;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  account_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'account_id' })
  account: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  contact_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  site_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  asset_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  contract_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_technician_id: string;

  @ManyToOne(() => Technician, (t) => t.assignedWorkOrders, { nullable: true })
  @JoinColumn({ name: 'assigned_technician_id' })
  assignedTechnician: Technician;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  backup_technician_id: string;

  @ManyToOne(() => Technician, { nullable: true })
  @JoinColumn({ name: 'backup_technician_id' })
  backupTechnician: Technician;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_technician_id: string;

  @ManyToOne(() => Technician, (t) => t.createdWorkOrders, { nullable: true })
  @JoinColumn({ name: 'created_by_technician_id' })
  createdByTechnician: Technician;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  scheduled_start: Date;

  @Column({ type: 'timestamp', nullable: true })
  scheduled_end: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_start: Date;

  @Column({ type: 'timestamp', nullable: true })
  actual_end: Date;

  @Column({ type: 'int', nullable: true })
  estimated_duration_minutes: number;

  @Column({ type: 'int', nullable: true })
  actual_duration_minutes: number;

  @Column({ type: 'jsonb', nullable: true })
  location: {
    type: 'Point';
    coordinates: number[];
    address: string;
    contact_name: string;
    contact_phone: string;
    access_instructions?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  required_skills: string[];

  @Column({ type: 'jsonb', nullable: true })
  required_parts: {
    product_id: string;
    product_code: string;
    quantity: number;
    is_consumed: boolean;
    consumed_quantity: number;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  required_tools: string[];

  @Column({ type: 'jsonb', nullable: true })
  safety_requirements: string[];

  @Column({ type: 'jsonb', nullable: true })
  checklist: {
    item_id: string;
    description: string;
    is_required: boolean;
    is_completed: boolean;
    completed_at?: Date;
    completed_by?: string;
    notes?: string;
    photos?: string[];
  }[];

  @Column({ type: 'jsonb', nullable: true })
  work_performed: {
    description: string;
    start_time: Date;
    end_time: Date;
    duration_minutes: number;
    technician_id: string;
    parts_used: { product_id: string; quantity: number }[];
    notes?: string;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  issues_found: {
    description: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    recommended_action: string;
    status: 'open' | 'in_progress' | 'resolved' | 'deferred';
    created_at: Date;
    resolved_at?: Date;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  photos: {
    url: string;
    caption?: string;
    taken_at: Date;
    taken_by: string;
    type: 'before' | 'during' | 'after' | 'issue';
  }[];

  @Column({ type: 'jsonb', nullable: true })
  signatures: {
    customer_signature?: string;
    customer_name?: string;
    customer_signed_at?: Date;
    technician_signature?: string;
    technician_signed_at?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  sla: {
    response_time_sla_minutes?: number;
    resolution_time_sla_minutes?: number;
    response_deadline?: Date;
    resolution_deadline?: Date;
    response_met?: boolean;
    resolution_met?: boolean;
    sla_status: SLAStatus;
  };

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  labor_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  parts_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  travel_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_cost: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'text', nullable: true })
  customer_feedback: string;

  @Column({ type: 'int', nullable: true })
  customer_rating: number; // 1-5

  @Column({ type: 'text', nullable: true })
  internal_notes: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => Appointment, (a) => a.workOrder)
  appointments: Appointment[];

  @OneToMany(() => TimeEntry, (te) => te.workOrder)
  timeEntries: TimeEntry[];
}

@Entity('fs_appointments')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'technician_id', 'start_time'])
@Index(['organization_id', 'work_order_id'])
@Index(['organization_id', 'start_time'])
export class Appointment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  work_order_id: string;

  @ManyToOne(() => WorkOrder, (wo) => wo.appointments, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'work_order_id' })
  workOrder: WorkOrder;

  @Column({ type: 'uuid' })
  @Index()
  technician_id: string;

  @ManyToOne(() => Technician, (t) => t.appointments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'technician_id' })
  technician: Technician;

  @Column({ type: 'timestamp' })
  @Index()
  start_time: Date;

  @Column({ type: 'timestamp' })
  end_time: Date;

  @Column({ type: 'enum', enum: AppointmentStatus, default: AppointmentStatus.PENDING })
  status: AppointmentStatus;

  @Column({ type: 'varchar', length: 200, nullable: true })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  location: {
    type: 'Point';
    coordinates: number[];
    address: string;
  };

  @Column({ type: 'boolean', default: false })
  is_recurring: boolean;

  @Column({ type: 'jsonb', nullable: true })
  recurrence_rule: {
    frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
    interval: number;
    days_of_week?: number[];
    day_of_month?: number;
    end_date?: Date;
    occurrences?: number;
  };

  @Column({ type: 'uuid', nullable: true })
  parent_appointment_id: string;

  @ManyToOne(() => Appointment, { nullable: true })
  @JoinColumn({ name: 'parent_appointment_id' })
  parentAppointment: Appointment;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('fs_service_contracts')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'account_id'])
@Index(['organization_id', 'contract_number'], { unique: true })
@Index(['organization_id', 'start_date', 'end_date'])
export class ServiceContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  contract_number: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ContractType })
  contract_type: ContractType;

  @Column({ type: 'enum', enum: ['draft', 'active', 'expired', 'terminated', 'renewed'], default: 'draft' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  account_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'account_id' })
  account: SupplierProfile;

  @Column({ type: 'date' })
  @Index()
  start_date: Date;

  @Column({ type: 'date' })
  @Index()
  end_date: Date;

  @Column({ type: 'boolean', default: false })
  auto_renew: boolean;

  @Column({ type: 'int', nullable: true })
  renewal_notice_days: number;

  @Column({ type: 'jsonb', nullable: true })
  coverage: {
    products: string[];
    product_categories: string[];
    sites: string[];
    assets: string[];
    excluded_items: string[];
    sla_tier: 'bronze' | 'silver' | 'gold' | 'platinum';
    response_time_hours: number;
    resolution_time_hours: number;
    coverage_hours: 'business_hours' | 'extended_hours' | '24x7';
    holidays_included: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  pricing: {
    model: 'fixed' | 'tiered' | 'usage' | 'per_device';
    base_price: number;
    currency: string;
    billing_frequency: 'monthly' | 'quarterly' | 'yearly';
    included_visits: number;
    included_hours: number;
    overage_rate: number;
    parts_coverage: 'full' | 'partial' | 'none';
    travel_included: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  preventive_maintenance: {
    frequency: 'monthly' | 'quarterly' | 'semi_annually' | 'annually';
    tasks: {
      task_id: string;
      description: string;
      frequency: string;
      estimated_duration_minutes: number;
      required_skills: string[];
    }[];
  };

  @Column({ type: 'jsonb', nullable: true })
  terms_conditions: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  billed_to_date: number;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ContractEntitlement, (e) => e.contract)
  entitlements: ContractEntitlement[];
}

@Entity('fs_contract_entitlements')
@Index(['contract_id', 'asset_id'])
@Index(['contract_id', 'product_id'])
export class ContractEntitlement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  contract_id: string;

  @ManyToOne(() => ServiceContract, (c) => c.entitlements, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: ServiceContract;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  asset_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  serial_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  location: string;

  @Column({ type: 'date', nullable: true })
  warranty_expiry: Date;

  @Column({ type: 'jsonb', nullable: true })
  coverage_details: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('fs_time_entries')
@Index(['work_order_id', 'technician_id'])
@Index(['organization_id', 'date'])
export class TimeEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  work_order_id: string;

  @ManyToOne(() => WorkOrder, (wo) => wo.timeEntries, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'work_order_id' })
  workOrder: WorkOrder;

  @Column({ type: 'uuid' })
  @Index()
  technician_id: string;

  @ManyToOne(() => Technician, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'technician_id' })
  technician: Technician;

  @Column({ type: 'date' })
  @Index()
  date: Date;

  @Column({ type: 'time' })
  start_time: string;

  @Column({ type: 'time' })
  end_time: string;

  @Column({ type: 'int' })
  duration_minutes: number;

  @Column({ type: 'enum', enum: ['regular', 'overtime', 'double_time', 'travel', 'standby'], default: 'regular' })
  time_type: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'boolean', default: false })
  is_billable: boolean;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  hourly_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_cost: number;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('fs_skills')
@Index(['organization_id', 'name'], { unique: true })
export class Skill {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category: string;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('fs_territories')
@Index(['organization_id', 'name'], { unique: true })
export class Territory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  boundary: {
    type: 'Polygon';
    coordinates: number[][][];
  };

  @Column({ type: 'jsonb', nullable: true })
  center: {
    type: 'Point';
    coordinates: number[];
  };

  @Column({ type: 'jsonb', nullable: true })
  zip_codes: string[];

  @Column({ type: 'jsonb', nullable: true })
  cities: string[];

  @Column({ type: 'jsonb', nullable: true })
  states: string[];

  @Column({ type: 'jsonb', nullable: true })
  countries: string[];

  @Column({ type: 'uuid', nullable: true })
  manager_id: string;

  @ManyToOne(() => Technician, { nullable: true })
  @JoinColumn({ name: 'manager_id' })
  manager: Technician;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('fs_inventory_items')
@Index(['organization_id', 'technician_id'])
@Index(['organization_id', 'product_id'])
export class TechnicianInventory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  technician_id: string;

  @ManyToOne(() => Technician, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'technician_id' })
  technician: Technician;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'int', default: 0 })
  quantity_on_hand: number;

  @Column({ type: 'int', default: 0 })
  quantity_allocated: number;

  @Column({ type: 'int', default: 10 })
  min_stock_level: number;

  @Column({ type: 'int', default: 50 })
  max_stock_level: number;

  @Column({ type: 'jsonb', nullable: true })
  location: {
    vehicle_compartment?: string;
    warehouse_location?: string;
  };

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  get available_quantity(): number {
    return this.quantity_on_hand - this.quantity_allocated;
  }
}

@Entity('fs_work_order_analytics')
@Index(['organization_id', 'date'])
@Index(['organization_id', 'technician_id', 'date'])
export class WorkOrderAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date' })
  @Index()
  date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  technician_id: string;

  @Column({ type: 'int', default: 0 })
  work_orders_created: number;

  @Column({ type: 'int', default: 0 })
  work_orders_completed: number;

  @Column({ type: 'int', default: 0 })
  work_orders_cancelled: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_completion_time_hours: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  first_time_fix_rate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  sla_compliance_rate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  customer_satisfaction_score: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_revenue: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_labor_hours: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_travel_hours: number;

  @Column({ type: 'jsonb', nullable: true })
  by_type: Record<string, { created: number; completed: number; avg_time: number }>;

  @Column({ type: 'jsonb', nullable: true })
  by_priority: Record<string, { created: number; completed: number }>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
