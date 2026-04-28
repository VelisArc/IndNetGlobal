import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity.js';

@Entity('purchase_orders')
export class PurchaseOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  buyer_org_id: string;

  @Column()
  supplier_org_id: string;

  @Column()
  po_number: string;

  @Column({ default: 'draft' })
  status: string; // draft, pending_approval, approved, sent, acknowledged, fulfilled, cancelled

  @Column('decimal', { precision: 12, scale: 2 })
  total_amount: number;

  @Column({ nullable: true })
  currency: string;

  @Column({ type: 'simple-json', nullable: true })
  items: any;

  @Column({ type: 'text', nullable: true })
  terms: string;

  @Column({ nullable: true })
  expected_delivery: string;

  @Column({ nullable: true })
  shipping_address: string;

  @Column({ nullable: true })
  approved_by: string;

  @Column({ nullable: true })
  approved_at: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'buyer_org_id' })
  buyer_organization: Organization;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'supplier_org_id' })
  supplier_organization: Organization;

  @CreateDateColumn()
  created_at: Date;
}
