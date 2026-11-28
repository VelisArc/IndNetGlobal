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
import { Account } from './account.entity';
import { Lead } from './lead.entity';
import { Activity } from './activity.entity';
import { Quote } from './quote.entity';

export enum OpportunityStage {
  PROSPECTING = 'prospecting',
  QUALIFICATION = 'qualification',
  NEEDS_ANALYSIS = 'needs_analysis',
  PROPOSAL = 'proposal',
  NEGOTIATION = 'negotiation',
  CLOSED_WON = 'closed_won',
  CLOSED_LOST = 'closed_lost',
}

export enum OpportunityType {
  NEW_BUSINESS = 'new_business',
  EXISTING_BUSINESS = 'existing_business',
  RENEWAL = 'renewal',
  UPSELL = 'upsell',
  CROSS_SELL = 'cross_sell',
}

@Entity('opportunities')
@Index(['organization_id', 'stage'])
@Index(['organization_id', 'assigned_to_id'])
@Index(['organization_id', 'close_date'])
@Index(['organization_id', 'type'])
export class Opportunity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  opportunity_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: OpportunityType,
    default: OpportunityType.NEW_BUSINESS,
  })
  type: OpportunityType;

  @Column({
    type: 'enum',
    enum: OpportunityStage,
    default: OpportunityStage.PROSPECTING,
  })
  stage: OpportunityStage;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  probability: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  weighted_amount: number;

  @Column({ type: 'date', nullable: true })
  @Index()
  close_date: Date;

  @Column({ type: 'date', nullable: true })
  actual_close_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  lead_id: string;

  @ManyToOne(() => Lead, (lead) => lead.opportunities, { nullable: true })
  @JoinColumn({ name: 'lead_id' })
  lead: Lead;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  account_id: string;

  @ManyToOne(() => Account, (account) => account.opportunities, { nullable: true })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ type: 'varchar', length: 255, nullable: true })
  account_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  contact_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  contact_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'text', nullable: true })
  loss_reason: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  internal_notes: string;

  @Column({ type: 'jsonb', nullable: true })
  competitors: Array<{
    name: string;
    strengths: string;
    weaknesses: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  products: Array<{
    product_id: string;
    product_name: string;
    quantity: number;
    unit_price: number;
    total_price: number;
  }>;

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

  @OneToMany(() => Activity, (activity) => activity.opportunity)
  activities: Activity[];

  @OneToMany(() => Quote, (quote) => quote.opportunity)
  quotes: Quote[];

  // Computed properties
  get is_closed(): boolean {
    return this.stage === OpportunityStage.CLOSED_WON || this.stage === OpportunityStage.CLOSED_LOST;
  }

  get is_won(): boolean {
    return this.stage === OpportunityStage.CLOSED_WON;
  }

  get is_lost(): boolean {
    return this.stage === OpportunityStage.CLOSED_LOST;
  }

  get days_in_stage(): number {
    // This would need to be calculated from stage history
    return 0;
  }

  get expected_revenue(): number {
    return this.amount * (this.probability / 100);
  }
}
