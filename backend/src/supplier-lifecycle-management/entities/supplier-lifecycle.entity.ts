import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SupplierQualification } from './supplier-qualification.entity';
import { SupplierOnboarding } from './supplier-onboarding.entity';
import { SupplierPerformance } from './supplier-performance.entity';
import { SupplierDevelopment } from './supplier-development.entity';
import { SupplierRelationship } from './supplier-relationship.entity';
import { SupplierRisk } from './supplier-risk.entity';
import { SupplierSegmentation } from './supplier-segmentation.entity';
import { SupplierContract } from './supplier-contract.entity';
import { SupplierExit } from './supplier-exit.entity';

export enum SupplierLifecycleStage {
  IDENTIFIED = 'identified',
  QUALIFIED = 'qualified',
  ONBOARDING = 'onboarding',
  ACTIVE = 'active',
  PREFERRED = 'preferred',
  STRATEGIC = 'strategic',
  UNDER_REVIEW = 'under_review',
  PROBATION = 'probation',
  PHASING_OUT = 'phasing_out',
  EXITED = 'exited',
  BLOCKED = 'blocked',
}

export enum SupplierTier {
  TIER_1 = 'tier_1',
  TIER_2 = 'tier_2',
  TIER_3 = 'tier_3',
  STRATEGIC = 'strategic',
  CRITICAL = 'critical',
  UNCLASSIFIED = 'unclassified',
}

export enum SupplierStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PENDING_APPROVAL = 'pending_approval',
  SUSPENDED = 'suspended',
  TERMINATED = 'terminated',
}

@Entity('supplier_lifecycles')
@Index(['organizationId', 'stage'])
@Index(['organizationId', 'tier'])
@Index(['supplierId'])
@Index(['status'])
export class SupplierLifecycle {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplierId: string;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updatedById' })
  updatedBy: User;

  @Column({ length: 200 })
  supplierName: string;

  @Column({ type: 'text', nullable: true })
  supplierDescription: string;

  @Column({ type: 'varchar', length: 50, default: SupplierLifecycleStage.IDENTIFIED })
  stage: SupplierLifecycleStage;

  @Column({ type: 'varchar', length: 50, default: SupplierTier.UNCLASSIFIED })
  tier: SupplierTier;

  @Column({ type: 'varchar', length: 50, default: SupplierStatus.ACTIVE })
  status: SupplierStatus;

  @Column({ length: 100, nullable: true })
  category: string;

  @Column({ type: 'simple-json', nullable: true })
  classification: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  contactInfo: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  financialProfile: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  operationalProfile: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  relationshipManagerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'relationshipManagerId' })
  relationshipManager: User;

  @Column({ type: 'uuid', nullable: true })
  executiveSponsorId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'executiveSponsorId' })
  executiveSponsor: User;

  @Column({ type: 'simple-json', default: '{}' })
  identifiedData: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  qualifications: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  onboarding: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  activeData: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  strategicData: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  phasingOutData: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  exitData: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  kpis: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  scorecardHistory: any[];

  @Column({ type: 'simple-json', default: '{}' })
  riskProfile: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  complianceStatus: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  stakeholderMap: any[];

  @Column({ type: 'simple-json', default: '{}' })
  communicationPlan: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  developmentPlan: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  innovationProgram: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  contractSummary: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  governance: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  customFields: Record<string, any>;

  @OneToMany(() => SupplierQualification, (e) => e.lifecycle)
  qualificationRecords: SupplierQualification[];

  @OneToMany(() => SupplierOnboarding, (e) => e.lifecycle)
  onboardingRecords: SupplierOnboarding[];

  @OneToMany(() => SupplierPerformance, (e) => e.lifecycle)
  performances: SupplierPerformance[];

  @OneToMany(() => SupplierDevelopment, (e) => e.lifecycle)
  developments: SupplierDevelopment[];

  @OneToMany(() => SupplierRelationship, (e) => e.lifecycle)
  relationships: SupplierRelationship[];

  @OneToMany(() => SupplierRisk, (e) => e.lifecycle)
  risks: SupplierRisk[];

  @OneToMany(() => SupplierSegmentation, (e) => e.lifecycle)
  segmentations: SupplierSegmentation[];

  @OneToMany(() => SupplierContract, (e) => e.lifecycle)
  contracts: SupplierContract[];

  @OneToMany(() => SupplierExit, (e) => e.lifecycle)
  exits: SupplierExit[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}