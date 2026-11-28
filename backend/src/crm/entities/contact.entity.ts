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
import { Account as CrmAccount } from './account.entity';

export enum ContactType {
  PRIMARY = 'primary',
  SECONDARY = 'secondary',
  DECISION_MAKER = 'decision_maker',
  INFLUENCER = 'influencer',
  END_USER = 'end_user',
  TECHNICAL = 'technical',
  FINANCIAL = 'financial',
  LEGAL = 'legal',
  OTHER = 'other',
}

@Entity('contacts')
@Index(['organization_id', 'account_id'])
@Index(['organization_id', 'email'])
@Index(['organization_id', 'phone'])
@Index(['organization_id', 'type'])
export class Contact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  first_name: string;

  @Column({ type: 'varchar', length: 255 })
  last_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  middle_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  title: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  department: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  email: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  @Index()
  phone: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  mobile: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  fax: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  linkedin_url: string;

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

  @Column({ type: 'date', nullable: true })
  birth_date: Date;

  @Column({
    type: 'enum',
    enum: ContactType,
    default: ContactType.OTHER,
  })
  type: ContactType;

  @Column({ type: 'boolean', default: false })
  is_primary: boolean;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  do_not_call: boolean;

  @Column({ type: 'boolean', default: false })
  do_not_email: boolean;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  internal_notes: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  account_id: string;

  @ManyToOne(() => CrmAccount, (account) => account.contacts, { nullable: true })
  @JoinColumn({ name: 'account_id' })
  account: CrmAccount;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  reports_to_id: string;

  @ManyToOne(() => Contact, (contact) => contact.subordinates, { nullable: true })
  @JoinColumn({ name: 'reports_to_id' })
  reports_to: Contact;

  @OneToMany(() => Contact, (contact) => contact.reports_to)
  subordinates: Contact[];

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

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

  @OneToMany(() => Activity, (activity) => activity.contact)
  activities: Activity[];

  // Computed properties
  get full_name(): string {
    const parts = [this.first_name, this.middle_name, this.last_name].filter(Boolean);
    return parts.join(' ');
  }

  get display_name(): string {
    return this.account ? `${this.full_name} (${this.account.name})` : this.full_name;
  }
}