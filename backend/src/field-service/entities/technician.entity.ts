import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { TechnicianSkill } from './technician-skill.entity';
import { Schedule } from './schedule.entity';
import { Dispatch } from './dispatch.entity';

export enum TechnicianStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ON_LEAVE = 'on_leave',
  TERMINATED = 'terminated',
  TRAINING = 'training',
}

export enum TechnicianEmploymentType {
  FULL_TIME = 'full_time',
  PART_TIME = 'part_time',
  CONTRACTOR = 'contractor',
  TEMPORARY = 'temporary',
}

@Entity('field_technicians')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'user_id'], { unique: true })
@Index(['employee_id'], { unique: true })
export class Technician {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50, unique: true })
  employee_id: string; // Employee/contractor ID

  @Column()
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({
    type: 'enum',
    enum: TechnicianStatus,
    default: TechnicianStatus.ACTIVE,
  })
  status: TechnicianStatus;

  @Column({
    type: 'enum',
    enum: TechnicianEmploymentType,
    default: TechnicianEmploymentType.FULL_TIME,
  })
  employment_type: TechnicianEmploymentType;

  @Column({ length: 100, nullable: true })
  title: string; // e.g., 'Senior Field Engineer', 'HVAC Technician'

  @Column({ length: 100, nullable: true })
  department: string;

  @Column({ length: 100, nullable: true })
  team: string;

  @Column({ nullable: true })
  manager_id: string;

  @ManyToOne(() => Technician, { nullable: true })
  @JoinColumn({ name: 'manager_id' })
  manager: Technician;

  @OneToMany(() => Technician, (t) => t.manager)
  direct_reports: Technician[];

  @Column('simple-json', { nullable: true })
  contact_info: {
    phone?: string;
    mobile?: string;
    email?: string;
    emergency_contact?: {
      name: string;
      relationship: string;
      phone: string;
    };
  };

  @Column('simple-json', { nullable: true })
  address: {
    street?: string;
    city?: string;
    state?: string;
    postal_code?: string;
    country?: string;
    latitude?: number;
    longitude?: number;
  };

  @Column('simple-json', { nullable: true })
  working_hours: {
    timezone: string;
    schedule: Array<{
      day_of_week: number; // 0-6
      start_time: string; // HH:mm
      end_time: string; // HH:mm
      break_start?: string;
      break_end?: string;
    }>;
    overtime_eligible: boolean;
    max_hours_per_day: number;
    max_hours_per_week: number;
  };

  @Column('simple-json', { nullable: true })
  service_area: {
    type: 'radius' | 'polygon' | 'zip_codes' | 'territory';
    center_latitude?: number;
    center_longitude?: number;
    radius_km?: number;
    polygon_coordinates?: Array<{ lat: number; lng: number }>;
    zip_codes?: string[];
    territory_id?: string;
  };

  @Column('simple-json', { nullable: true })
  vehicle: {
    id: string;
    make: string;
    model: string;
    year: number;
    license_plate: string;
    vin: string;
    fuel_type: 'gasoline' | 'diesel' | 'electric' | 'hybrid';
    capacity_kg: number;
    gps_enabled: boolean;
  };

  @Column('simple-json', { nullable: true })
  certifications: Array<{
    id: string;
    name: string;
    issuing_body: string;
    issued_date: Date;
    expiry_date: Date;
    certificate_number: string;
    document_url?: string;
  }>;

  @Column('simple-json', { nullable: true })
  licenses: Array<{
    id: string;
    type: string;
    number: string;
    issuing_authority: string;
    expiry_date: Date;
    document_url?: string;
  }>;

  @Column('simple-json', { nullable: true })
  insurances: Array<{
    type: 'liability' | 'workers_comp' | 'vehicle' | 'professional';
    provider: string;
    policy_number: string;
    expiry_date: Date;
    coverage_amount: number;
  }>;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  hourly_rate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  overtime_rate: number;

  @Column({ length: 10, nullable: true })
  currency: string;

  @Column('simple-json', { nullable: true })
  performance_metrics: {
    jobs_completed: number;
    avg_completion_time_minutes: number;
    first_time_fix_rate: number;
    customer_satisfaction_score: number;
    safety_incidents: number;
    on_time_arrival_rate: number;
    utilization_rate: number;
  };

  @Column('simple-json', { nullable: true })
  availability: {
    status: 'available' | 'busy' | 'offline' | 'on_break';
    last_updated: Date;
    current_location?: {
      latitude: number;
      longitude: number;
      accuracy: number;
      timestamp: Date;
    };
    next_available_at?: Date;
  };

  @Column('simple-json', { nullable: true })
  preferences: {
    max_travel_time_minutes: number;
    preferred_task_types: string[];
    avoided_task_types: string[];
    notification_channels: string[];
    language: string;
  };

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => TechnicianSkill, (s) => s.technician)
  skills: TechnicianSkill[];

  @OneToMany(() => Schedule, (s) => s.technician)
  schedules: Schedule[];

  @OneToMany(() => Dispatch, (d) => d.technician)
  dispatches: Dispatch[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}