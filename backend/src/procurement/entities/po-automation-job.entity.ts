import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type PoAutomationStatus = 'pending' | 'running' | 'completed' | 'failed';

@Entity('procurement_po_automation_jobs')
@Index('UQ_po_automation_quote', ['organization_id', 'quote_id'], { unique: true })
@Index('IDX_po_automation_due', ['status', 'retry_at', 'lease_until'])
export class PoAutomationJob {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column() quote_id: string;
  @Column() actor_id: string;
  @Column('varchar', { length: 20, default: 'pending' }) status: PoAutomationStatus;
  @Column({ default: 0 }) attempts: number;
  @Column({ type: Date, nullable: true }) retry_at: Date | null;
  @Column({ type: Date, nullable: true }) lease_until: Date | null;
  @Column('varchar', { length: 36, nullable: true, select: false }) lease_token: string | null;
  @Column({ nullable: true }) purchase_order_id: string | null;
  @Column('varchar', { length: 80, nullable: true }) error_code: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
