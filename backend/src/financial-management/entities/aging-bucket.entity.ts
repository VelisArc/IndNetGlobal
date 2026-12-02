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

export enum AgingType {
  AR = 'ar',
  AP = 'ap',
}

export enum AgingFrequency {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
}

@Entity('aging_buckets')
@Index(['organization_id', 'aging_type', 'bucket_name'])
@Index(['organization_id', 'as_of_date'])
export class AgingBucket {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: AgingType })
  aging_type: AgingType;

  @Column({ type: 'varchar', length: 50 })
  bucket_name: string;

  @Column({ type: 'int' })
  days_from: number;

  @Column({ type: 'int' })
  days_to: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  total_amount: number;

  @Column({ type: 'int' })
  invoice_count: number;

  @Column({ type: Date })
  as_of_date: Date;

  @Column({ type: 'simple-enum', enum: AgingFrequency, default: AgingFrequency.MONTHLY })
  frequency: AgingFrequency;

  @Column('simple-json', { nullable: true })
  invoices: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
