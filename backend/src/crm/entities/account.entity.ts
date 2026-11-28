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
import { Contact } from './contact.entity';
import { Opportunity } from './opportunity.entity';
import { Activity } from './activity.entity';

export enum AccountType {
  CUSTOMER = 'customer',
  PROSPECT = 'prospect',
  PARTNER = 'partner',
  VENDOR = 'vendor',
  COMPETITOR = 'competitor',
  INVESTOR = 'investor',
  OTHER = 'other',
}

export enum AccountStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PROSPECT = 'prospect',
  QUALIFIED = 'qualified',
  CUSTOMER = 'customer',
  FORMER_CUSTOMER = 'former_customer',
  BLACKLISTED = 'blacklisted',
}

export enum Industry {
  TECHNOLOGY = 'technology',
  HEALTHCARE = 'healthcare',
  FINANCE = 'finance',
  MANUFACTURING = 'manufacturing',
  RETAIL = 'retail',
  EDUCATION = 'education',
  GOVERNMENT = 'government',
  NON_PROFIT = 'non_profit',
  REAL_ESTATE = 'real_estate',
  CONSTRUCTION = 'construction',
  TRANSPORTATION = 'transportation',
  ENERGY = 'energy',
  TELECOMMUNICATIONS = 'telecommunications',
  MEDIA = 'media',
  HOSPITALITY = 'hospitality',
  OTHER = 'other',
}

@Entity('crm_accounts')
@Index(['organization_id', 'name'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'industry'])
@Index(['organization_id', 'owner_id'])
export class Account {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  account_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  legal_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  website: string;

  @Column({
    type: 'enum',
    enum: AccountType,
    default: AccountType.PROSPECT,
  })
  type: AccountType;

  @Column({
    type: 'enum',
    enum: AccountStatus,
    default: AccountStatus.PROSPECT,
  })
  status: AccountStatus;

  @Column({
    type: 'enum',
    enum: Industry,
    nullable: true,
  })
  industry: Industry;

  @Column({ type: 'varchar', length: 100, nullable: true })
  sub_industry: string;

  @Column({ type: 'int', nullable: true })
  employee_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  annual_revenue: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  billing_address: string;

  @Column({ type: 'text', nullable: true })
  shipping_address: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  phone: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  fax: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  email: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  tax_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  duns_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  sic_code: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  naics_code: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_account_id: string;

  @ManyToOne(() => Account, (account) => account.child_accounts, { nullable: true })
  @JoinColumn({ name: 'parent_account_id' })
  parent_account: Account;

  @OneToMany(() => Account, (account) => account.parent_account)
  child_accounts: Account[];

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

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

  @OneToMany(() => Contact, (contact) => contact.account)
  contacts: Contact[];

  @OneToMany(() => Opportunity, (opportunity) => opportunity.account)
  opportunities: Opportunity[];

  @OneToMany(() => Activity, (activity) => activity.account)
  activities: Activity[];

  // Computed properties
  get full_hierarchy_name(): string {
    return this.parent_account ? `${this.parent_account.full_hierarchy_name} > ${this.name}` : this.name;
  }

  get is_customer(): boolean {
    return this.status === AccountStatus.CUSTOMER || this.type === AccountType.CUSTOMER;
  }

  get is_prospect(): boolean {
    return this.status === AccountStatus.PROSPECT || this.type === AccountType.PROSPECT;
  }
}