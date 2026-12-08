import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { PriceWaterfallStep } from './price-waterfall-step.entity';
import { MarginLeakageFinding } from './margin-leakage-finding.entity';

export enum WaterfallAnalysisStatus {
  DRAFT = 'draft',
  IN_PROGRESS = 'in_progress',
  COMPLETE = 'complete',
  ACTIONED = 'actioned',
}

@Entity('price_waterfall_analyses')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'periodStart', 'periodEnd'])
@Index(['organizationId', 'customerId'])
@Index(['analysisNumber'], { unique: true })
export class PriceWaterfallAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  analysisNumber: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', nullable: true })
  @Index()
  customerId: string;

  @Column({ type: 'varchar', nullable: true })
  customerName: string;

  @Column({ type: 'varchar', nullable: true })
  @Index()
  productId: string;

  @Column({ type: 'varchar', nullable: true })
  productName: string;

  @Column({ type: 'varchar', nullable: true })
  productCategory: string;

  @Column({ type: 'date' })
  periodStart: Date;

  @Column({ type: 'date' })
  periodEnd: Date;

  @Column({ type: 'text', default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  listPrice: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalDeductions: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  pocketPrice: number;

  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0 })
  pocketMarginPct: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  targetMarginPct: number;

  @Column({ type: 'enum', enum: WaterfallAnalysisStatus, default: WaterfallAnalysisStatus.DRAFT })
  @Index()
  status: WaterfallAnalysisStatus;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalLeakageAmount: number;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'ownerId' })
  owner: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => PriceWaterfallStep, (step) => step.analysis, { cascade: true })
  steps: PriceWaterfallStep[];

  @OneToMany(() => MarginLeakageFinding, (finding) => finding.analysis, { cascade: true })
  findings: MarginLeakageFinding[];
}
