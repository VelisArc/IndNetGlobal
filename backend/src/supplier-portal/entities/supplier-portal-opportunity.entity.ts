import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { Supplier } from '../../srm/entities/supplier.entity';
import { SupplierPortalUser } from './supplier-portal-user.entity';

export enum OpportunityStatus {
  OPEN = 'open',
  INTERESTED = 'interested',
  PROPOSAL_SUBMITTED = 'proposal_submitted',
  UNDER_REVIEW = 'under_review',
  NEGOTIATION = 'negotiation',
  AWARDED = 'awarded',
  LOST = 'lost',
  WITHDRAWN = 'withdrawn',
  CLOSED = 'closed',
}

export enum OpportunityType {
  RFQ = 'rfq',
  RFP = 'rfp',
  RFI = 'rfi',
  TENDER = 'tender',
  SPOT_BUY = 'spot_buy',
  FRAMEWORK = 'framework',
  CATALOG = 'catalog',
}

export enum OpportunityPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

@Entity('supplier_portal_opportunities')
@Index(['organizationId', 'status'])
@Index(['supplierId', 'status'])
@Index(['opportunityNumber'], { unique: true })
@Index(['responseDeadline'])
@Index(['type', 'status'])
export class SupplierPortalOpportunity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  opportunityNumber: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: OpportunityType })
  type: OpportunityType;

  @Column({ type: 'enum', enum: OpportunityStatus, default: OpportunityStatus.OPEN })
  status: OpportunityStatus;

  @Column({ type: 'enum', enum: OpportunityPriority, default: OpportunityPriority.NORMAL })
  priority: OpportunityPriority;

  @Column({ type: 'jsonb', nullable: true })
  requirements: {
    categories?: string[];
    specifications?: Record<string, any>;
    certifications?: string[];
    qualifications?: string[];
    volume?: {
      min: number;
      max: number;
      unit: string;
    };
    deliveryLocations?: Array<{
      country: string;
      region?: string;
      city?: string;
    }>;
    incoterms?: string;
    paymentTerms?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  commercialTerms: {
    estimatedValue?: number;
    currency?: string;
    contractDurationMonths?: number;
    renewalOptions?: number;
    pricingModel?: 'fixed' | 'cost_plus' | 'market_indexed' | 'volume_discount';
  };

  @Column({ type: 'date', nullable: true })
  publishedAt: Date;

  @Column({ type: 'date', nullable: true })
  responseDeadline: Date;

  @Column({ type: 'date', nullable: true })
  evaluationStartDate: Date;

  @Column({ type: 'date', nullable: true })
  expectedAwardDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  evaluationCriteria: Array<{
    name: string;
    weight: number;
    description: string;
    type: 'price' | 'technical' | 'quality' | 'delivery' | 'sustainability' | 'innovation' | 'custom';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  response: {
    submittedAt?: Date;
    submittedById?: string;
    documents?: string[];
    pricing?: Record<string, any>;
    technicalProposal?: string;
    clarifications?: Array<{
      question: string;
      answer: string;
      askedAt: Date;
      answeredAt?: Date;
    }>;
    score?: number;
    rank?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  award: {
    awardedAt?: Date;
    awardedValue?: number;
    currency?: string;
    contractId?: string;
    terms?: Record<string, any>;
  };

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    source?: string;
    externalReference?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Supplier, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => SupplierPortalUser, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: SupplierPortalUser;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}