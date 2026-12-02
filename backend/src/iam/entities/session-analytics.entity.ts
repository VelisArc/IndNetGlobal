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
import { Organization } from './organization.entity';

@Entity('session_analytics')
export class SessionAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  session_id: string;

  @Index()
  @Column()
  user_id: string;

  @Index()
  @Column()
  organization_id: string;

  @Column({ nullable: true })
  device_id: string;

  @Column({ nullable: true, length: 100 })
  ip_address: string;

  @Column({ nullable: true, length: 50 })
  country_code: string;

  @Column({ nullable: true, length: 100 })
  city: string;

  @Column({ nullable: true, length: 20 })
  latitude: string;

  @Column({ nullable: true, length: 20 })
  longitude: string;

  @Column({ nullable: true })
  user_agent: string;

  @Column({ nullable: true, length: 50 })
  browser: string;

  @Column({ nullable: true, length: 50 })
  os: string;

  @Column({ nullable: true, length: 50 })
  device_type: string;

  @Column({ default: 0 })
  login_duration_minutes: number;

  @Column({ default: 0 })
  actions_count: number;

  @Column({ default: 0 })
  data_access_count: number;

  @Column({ nullable: true })
  first_action_at: Date;

  @Column({ nullable: true })
  last_action_at: Date;

  @Column({ default: false })
  has_sensitive_access: boolean;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ default: 'active' })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  risk_score: {
    score: number;
    factors: string[];
    assessed_at: Date;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}
