import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Exclude } from 'class-transformer';
import { Organization } from '../../iam/entities/organization.entity';
import { Team } from './team.entity';

@Entity('iam_users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255, unique: true })
  email: string;

  @Exclude()
  @Column({ select: false })
  password_hash: string;

  @Column({ length: 100 })
  first_name: string;

  @Column({ length: 100 })
  last_name: string;

  @Column({ nullable: true, length: 30 })
  phone: string;

  @Column({ nullable: true, length: 10 })
  country_code: string;

  @Column({ length: 50, default: 'procurement_manager' })
  role: string;

  @Index()
  @Column()
  organization_id: string;

  @Index()
  @Column({ nullable: true })
  team_id: string;

  @Column({ nullable: true, type: 'text' })
  avatar_url: string;

  @Column({ default: false })
  email_verified: boolean;

  @Column({ default: false })
  phone_verified: boolean;

  @Column({ default: 'active', length: 20 })
  status: string;

  @Column({ default: 0 })
  failed_login_attempts: number;

  @Column({ nullable: true })
  locked_until: Date;

  @Column({ nullable: true })
  last_login_at: Date;

  @Column({ nullable: true, length: 100 })
  last_login_ip: string;

  @Column({ nullable: true, length: 100 })
  department: string;

  @Column({ nullable: true, length: 255 })
  address_line: string;

  @Column({ nullable: true, length: 100 })
  city: string;

  @Column({ nullable: true, length: 100 })
  country: string;

  @Column({ nullable: true, length: 50 })
  language: string;

  @Column({ nullable: true, length: 50 })
  timezone: string;

  @Exclude()
  @Column({ nullable: true, select: false })
  totp_secret: string;

  @Column({ nullable: true })
  totp_enabled_at: Date;

  @Exclude()
  @Column({ nullable: true, type: 'text', select: false })
  recovery_codes: string;

  @Column({ type: 'simple-json', nullable: true })
  preferences: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  device_history: any[];

  @Column({ type: 'simple-json', nullable: true })
  locations: any[];

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => Team, { nullable: true })
  @JoinColumn({ name: 'team_id' })
  team: Team;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
