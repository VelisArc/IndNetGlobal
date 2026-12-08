import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { CloudProvider } from './cloud-cost-record.entity';

export enum CommitmentType {
  RESERVED_INSTANCE = 'reserved_instance',
  SAVINGS_PLAN = 'savings_plan',
  COMMITTED_USE = 'committed_use',
}

export enum CommitmentTerm {
  ONE_YEAR = '1_year',
  THREE_YEAR = '3_year',
}

export enum CommitmentStatus {
  ACTIVE = 'active',
  EXPIRING = 'expiring',
  EXPIRED = 'expired',
}

@Entity('cloud_commitments')
@Index(['organizationId', 'status'])
export class CloudCommitment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'enum', enum: CommitmentType })
  type: CommitmentType;

  @Column({ type: 'enum', enum: CloudProvider, default: CloudProvider.AWS })
  provider: CloudProvider;

  @Column()
  service: string;

  @Column({ nullable: true })
  region: string;

  @Column({ type: 'enum', enum: CommitmentTerm, default: CommitmentTerm.ONE_YEAR })
  term: CommitmentTerm;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  upfrontCost: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  monthlyCost: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  coveragePercent: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  utilizationPercent: number;

  @Column({ type: 'enum', enum: CommitmentStatus, default: CommitmentStatus.ACTIVE })
  status: CommitmentStatus;

  @Column({ nullable: true })
  startDate: Date;

  @Column({ nullable: true })
  endDate: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
