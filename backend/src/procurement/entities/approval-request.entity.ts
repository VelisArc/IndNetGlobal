import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity.js';

@Entity('approval_requests')
export class ApprovalRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  org_id: string;

  @Column()
  entity_type: string; // purchase_order, rfq, bom, document

  @Column()
  entity_id: string;

  @Column()
  requested_by: string;

  @Column({ nullable: true })
  approved_by: string;

  @Column({ default: 'pending' })
  status: string; // pending, approved, rejected

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column('int', { default: 1 })
  priority: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'org_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @Column({ nullable: true })
  resolved_at: string;
}
