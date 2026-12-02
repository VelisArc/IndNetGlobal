import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('regulatory_filings')
@Unique(['organization_id', 'filing_type', 'filing_period'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'due_date'])
@Index(['organization_id', 'regulatory_body'])
export class RegulatoryFiling {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50 })
  filing_type: string; // 'gst_return', 'it_return', 'tds_return', 'eway_bill', 'professional_tax', 'esi', 'pf', 'custom'

  @Column({ length: 100 })
  regulatory_body: string; // 'GST Council', 'Income Tax Department', 'EPFO', 'ESIC', etc;

  @Column({ length: 50 })
  filing_period: string; // '2026-01', 'Q1-2026', 'FY2025-26'

  @Column({ type: Date })
  due_date: Date;

  @Column({ length: 20, default: 'pending' })
  status: string; // 'pending', 'in_progress', 'submitted', 'approved', 'rejected', 'overdue'

  @Column({ type: 'simple-json', default: '{}' })
  filing_data: Record<string, any>;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  penalty_amount: number;

  @Column({ type: 'text', nullable: true })
  acknowledgment_number: string;

  @Column({ type: 'text', nullable: true })
  reference_number: string;

  @Column({ type: 'simple-json', default: '[]' })
  attachments: any[];

  @Column({ type: Date, nullable: true })
  submitted_at: Date;

  @Column({ type: 'uuid', nullable: true })
  submitted_by: string;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
