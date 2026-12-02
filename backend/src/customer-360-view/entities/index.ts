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

export enum CustomerStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PROSPECT = 'prospect',
  CHURNED = 'churned',
  BLOCKED = 'blocked',
}

export enum CustomerTier {
  PLATINUM = 'platinum',
  GOLD = 'gold',
  SILVER = 'silver',
  BRONZE = 'bronze',
}

export enum InteractionType {
  CALL = 'call',
  EMAIL = 'email',
  MEETING = 'meeting',
  SUPPORT_TICKET = 'support_ticket',
  ORDER = 'order',
  INQUIRY = 'inquiry',
  COMPLAINT = 'complaint',
  FEEDBACK = 'feedback',
}

export enum InteractionDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
}

export enum HealthStatus {
  HEALTHY = 'healthy',
  AT_RISK = 'at_risk',
  CRITICAL = 'critical',
  UNKNOWN = 'unknown',
}

@Entity('customer_360_profiles')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'tier'])
@Index(['organizationId', 'customerId'])
@Index(['customerId'])
@Index(['email'])
export class Customer360Profile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  createdById: string;

  @Column()
  @Index()
  customerId: string;

  @Column()
  firstName: string;

  @Column()
  lastName: string;

  @Column()
  email: string;

  @Column({ type: 'text', nullable: true })
  phone: string;

  @Column({ type: 'text', nullable: true })
  company: string;

  @Column({ type: 'text', nullable: true })
  jobTitle: string;

  @Column({ type: 'enum', enum: CustomerStatus, default: CustomerStatus.ACTIVE })
  @Index()
  status: CustomerStatus;

  @Column({ type: 'enum', enum: CustomerTier, default: CustomerTier.BRONZE })
  @Index()
  tier: CustomerTier;

  @Column({ type: 'jsonb', nullable: true })
  address: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  demographics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  preferences: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  socialProfiles: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  lifetimeValue: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  totalOrders: number;

  @Column({ type: 'int', default: 0 })
  totalInteractions: number;

  @Column({ type: 'int', default: 0 })
  openSupportTickets: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  healthScore: number;

  @Column({ type: 'enum', enum: HealthStatus, default: HealthStatus.UNKNOWN })
  @Index()
  healthStatus: HealthStatus;

  @Column({ type: 'text', nullable: true })
  acquiredChannel: string;

  @Column({ nullable: true })
  firstOrderDate: Date;

  @Column({ nullable: true })
  lastOrderDate: Date;

  @Column({ nullable: true })
  lastInteractionDate: Date;

  @Column({ nullable: true })
  churnRiskDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  customAttributes: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  updatedById: string;

  @OneToMany(() => CustomerInteraction, (i) => i.customer)
  interactions: CustomerInteraction[];

  @OneToMany(() => CustomerHealthScore, (s) => s.customer)
  healthScores: CustomerHealthScore[];
}

@Entity('customer_interactions')
@Index(['organizationId', 'interactionType'])
@Index(['organizationId', 'direction'])
@Index(['customerId'])
@Index(['interactionId'])
@Index(['createdAt'])
export class CustomerInteraction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  customerId: string;

  @ManyToOne(() => Customer360Profile)
  @JoinColumn({ name: 'customerId' })
  customer: Customer360Profile;

  @Column()
  @Index()
  interactionId: string;

  @Column({ type: 'enum', enum: InteractionType })
  @Index()
  interactionType: InteractionType;

  @Column({ type: 'enum', enum: InteractionDirection })
  @Index()
  direction: InteractionDirection;

  @Column()
  subject: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text', nullable: true })
  outcome: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  attachments: Record<string, any>[];

  @Column({ nullable: true })
  interactionDate: Date;

  @Column({ type: 'text', nullable: true })
  handledBy: string;

  @Column({ type: 'text', nullable: true })
  followUpRequired: string;

  @Column({ nullable: true })
  followUpDate: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('customer_health_scores')
@Index(['organizationId', 'healthStatus'])
@Index(['customerId'])
@Index(['scoreId'])
@Index(['calculatedAt'])
export class CustomerHealthScore {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  customerId: string;

  @ManyToOne(() => Customer360Profile)
  @JoinColumn({ name: 'customerId' })
  customer: Customer360Profile;

  @Column()
  @Index()
  scoreId: string;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  score: number;

  @Column({ type: 'enum', enum: HealthStatus })
  @Index()
  healthStatus: HealthStatus;

  @Column({ type: 'jsonb', nullable: true })
  factors: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  trend: string;

  @Column({ type: 'text', nullable: true })
  recommendations: string;

  @CreateDateColumn()
  calculatedAt: Date;
}

@Entity('customer_segments')
@Index(['organizationId', 'segmentId'])
@Index(['segmentId'])
export class CustomerSegment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column()
  @Index()
  segmentId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb' })
  criteria: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  customerCount: number;

  @Column({ type: 'boolean', default: true })
  isDynamic: boolean;

  @Column({ nullable: true })
  lastCalculatedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
