import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum AuthorityMatrixType {
  PO_APPROVAL = 'po_approval',
  INVOICE_PAYMENT = 'invoice_payment',
  CONTRACT_SIGNING = 'contract_signing',
  BUDGET_TRANSFER = 'budget_transfer',
  EXPENSE_REIMBURSEMENT = 'expense_reimbursement',
  VENDOR_ONBOARDING = 'vendor_onboarding',
  DISCOUNT_APPROVAL = 'discount_approval',
  REFUND_APPROVAL = 'refund_approval',
}

export enum AuthorityMatrixStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
}

@Entity('authority_matrix')
@Index(['organizationId', 'matrixCode'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'matrixType'])
@Index(['organizationId', 'effectiveFrom'])
@Index(['organizationId', 'effectiveTo'])
export class AuthorityMatrix {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  matrixCode: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: AuthorityMatrixType })
  @Index()
  matrixType: AuthorityMatrixType;

  @Column({ type: 'enum', enum: AuthorityMatrixStatus, default: AuthorityMatrixStatus.DRAFT })
  @Index()
  status: AuthorityMatrixStatus;

  @Column({ type: 'uuid' })
  @Index()
  roleId: string;

  @Column({ type: 'varchar', nullable: true })
  roleName: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  minAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  maxAmount: number;

  @Column({ type: 'text', default: 'INR' })
  currency: string;

  @Column({ type: 'uuid', nullable: true })
  requiredApproverRoleId: string;

  @Column({ type: 'varchar', nullable: true })
  requiredApproverRoleName: string;

  @Column({ type: 'boolean', default: false })
  requiresSecondaryApproval: boolean;

  @Column({ type: 'int', default: 0 })
  secondaryApproverCount: number;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  @Index()
  effectiveFrom: Date;

  @Column({ type: 'timestamptz', nullable: true })
  @Index()
  effectiveTo: Date;

  @Column({ type: 'text', nullable: true })
  conditions: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
