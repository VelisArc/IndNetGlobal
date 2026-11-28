import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Activity } from './activity.entity';
import { Opportunity } from './opportunity.entity';

export enum LeadSource {
  WEBSITE = 'website',
  REFERRAL = 'referral',
  SOCIAL_MEDIA = 'social_media',
  EMAIL_CAMPAIGN = 'email_campaign',
  COLD_CALL = 'cold_call',
  TRADE_SHOW = 'trade_show',
  ADVERTISEMENT = 'advertisement',
  PARTNER = 'partner',
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
  OTHER = 'other',
}

export enum LeadStatus {
  NEW = 'new',
  CONTACTED = 'contacted',
  QUALIFIED = 'qualified',
  UNQUALIFIED = 'unqualified',
  CONVERTED = 'converted',
  LOST = 'lost',
  NURTURING = 'nurturing',
}

export enum LeadRating {
  HOT = 'hot',
  WARM = 'warm',
  COLD = 'cold',
}

@Entity('leads')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'assigned_to_id'])
@Index(['organization_id', 'source'])
@Index(['organization_id', 'email'])
@Index(['organization_id', 'phone'])
@Index(['organization_id', 'created_at'])
export class Lead {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  lead_number: string;

  @Column({ type: 'varchar', length: 255 })
  first_name: string;

  @Column({ type: 'varchar', length: 255 })
  last_name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  company: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  email: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  @Index()
  phone: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  mobile: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  title: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  department: string;

  @Column({ type: 'text', nullable: true })
  address: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  state: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  postal_code: string;

  @Column({ type: 'varchar', length: 2, nullable: true })
  country: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  website: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  linkedin_url: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  twitter_handle: string;

  @Column({
    type: 'enum',
    enum: LeadSource,
    default: LeadSource.OTHER,
  })
  source: LeadSource;

  @Column({ type: 'varchar', length: 255, nullable: true })
  source_details: string;

  @Column({
    type: 'enum',
    enum: LeadStatus,
    default: LeadStatus.NEW,
  })
  status: LeadStatus;

  @Column({
    type: 'enum',
    enum: LeadRating,
    nullable: true,
  })
  rating: LeadRating;

  @Column({ type: 'int', default: 0 })
  score: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_value: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  internal_notes: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'timestamp', nullable: true })
  last_contacted_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  next_follow_up_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  qualified_at: Date;

  @Column({ type: 'uuid', nullable: true })
  qualified_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'qualified_by_id' })
  qualified_by: User;

  @Column({ type: 'timestamp', nullable: true })
  converted_at: Date;

  @Column({ type: 'uuid', nullable: true })
  converted_opportunity_id: string;

  @Column({ type: 'jsonb', nullable: true })
  custom_fields: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => Activity, (activity) => activity.lead)
  activities: Activity[];

  @OneToMany(() => Opportunity, (opp) => opp.lead)
  opportunities: Opportunity[];

  // Computed properties
  get full_name(): string {
    return `${this.first_name} ${this.last_name}`.trim();
  }

  get display_name(): string {
    return this.company ? `${this.full_name} (${this.company})` : this.full_name;
  }

  get is_qualified(): boolean {
    return this.status === LeadStatus.QUALIFIED || this.status === LeadStatus.CONVERTED;
  }

  get is_converted(): boolean {
    return this.status === LeadStatus.CONVERTED;
  }

  get days_since_last_contact(): number | null {
    if (!this.last_contacted_at) return null;
    const diffTime = new Date().getTime() - new Date(this.last_contacted_at).getTime();
    return Math.floor(diffTime / (1000 * 60 * 60 * 24));
  }
}