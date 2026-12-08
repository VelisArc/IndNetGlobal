import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export interface TaxSlab {
  upTo: number | null;
  rate: number;
}

@Entity('payroll_tax_slabs')
@Index(['organizationId', 'financialYear'])
export class PayrollTaxSlab {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  financialYear: string;

  @Column({ type: 'jsonb', nullable: true })
  slabs: TaxSlab[];

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 50000 })
  standardDeduction: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 4 })
  cessRate: number;

  @Column({ nullable: true })
  effectiveFrom: Date;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
