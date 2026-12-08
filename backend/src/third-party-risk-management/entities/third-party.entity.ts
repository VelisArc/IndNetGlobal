import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn, OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ThirdPartyAssessment } from './third-party-assessment.entity';
import { ThirdPartyMonitoringEvent } from './third-party-monitoring-event.entity';
import { ThirdPartyRemediation } from './third-party-remediation.entity';

export enum ThirdPartyCategory {
  SUPPLIER = 'supplier',
  VENDOR = 'vendor',
  PARTNER = 'partner',
  CONTRACTOR = 'contractor',
  CLOUD_PROVIDER = 'cloud_provider',
  OUTSOURCED_SERVICE = 'outsourced_service',
  DISTRIBUTOR = 'distributor',
  AGENT = 'agent',
}

export enum ThirdPartyTier {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export enum ThirdPartyStatus {
  DRAFT = 'draft',
  SCREENING = 'screening',
  DUE_DILIGENCE = 'due_diligence',
  APPROVED = 'approved',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  REJECTED = 'rejected',
}

@Entity('third_parties')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'tier'])
@Index(['organizationId', 'category'])
export class ThirdParty {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column()
  partyCode: string;

  @Column()
  legalName: string;

  @Column({ type: 'enum', enum: ThirdPartyCategory, default: ThirdPartyCategory.VENDOR })
  category: ThirdPartyCategory;

  @Column({ type: 'enum', enum: ThirdPartyTier, default: ThirdPartyTier.MEDIUM })
  tier: ThirdPartyTier;

  @Column({ type: 'enum', enum: ThirdPartyStatus, default: ThirdPartyStatus.DRAFT })
  @Index()
  status: ThirdPartyStatus;

  @Column({ nullable: true })
  country: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  annualSpend: number;

  @Column({ nullable: true })
  owner: string;

  @Column({ nullable: true })
  contactEmail: string;

  @Column({ nullable: true })
  servicesDescription: string;

  @Column({ nullable: true })
  dataAccessLevel: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  inherentRiskScore: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  residualRiskScore: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  riskScore: number;

  @Column({ type: 'jsonb', nullable: true })
  riskBreakdown: Record<string, number>;

  @Column({ nullable: true })
  lastAssessedAt: Date;

  @Column({ nullable: true })
  nextReviewDue: Date;

  @Column({ default: false })
  archived: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => ThirdPartyAssessment, (a) => a.party)
  assessments: ThirdPartyAssessment[];

  @OneToMany(() => ThirdPartyMonitoringEvent, (e) => e.party)
  monitoringEvents: ThirdPartyMonitoringEvent[];

  @OneToMany(() => ThirdPartyRemediation, (r) => r.party)
  remediations: ThirdPartyRemediation[];
}
