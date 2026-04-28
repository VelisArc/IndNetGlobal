import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity.js';

@Entity('rfq_requests')
export class RfqRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  buyer_org_id: string;

  @Column({ nullable: true })
  supplier_org_id: string;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ nullable: true })
  product_name: string;

  @Column({ nullable: true })
  category: string;

  @Column('int', { default: 1 })
  quantity: number;

  @Column({ nullable: true })
  unit: string;

  @Column({ default: 'open' })
  status: string; // open, responded, closed, awarded

  @Column({ nullable: true })
  deadline: string;

  @Column({ type: 'simple-json', nullable: true })
  specifications: any;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'buyer_org_id' })
  buyer_organization: Organization;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'supplier_org_id' })
  supplier_organization: Organization;

  @CreateDateColumn()
  created_at: Date;
}
