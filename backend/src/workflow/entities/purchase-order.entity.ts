import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('purchase_orders')
export class PurchaseOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'buyer_org_id' })
  buyer_org: Organization;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'supplier_org_id' })
  supplier_org: Organization;

  @Column({ nullable: true })
  quote_id: string;

  @Column({ default: 'draft' }) // e.g., draft, pending_approval, approved, rejected, shipped
  status: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  total_amount: number;

  @CreateDateColumn()
  created_at: Date;
}
