import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity.js';

@Entity('bom_items')
export class BomItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  org_id: string;

  @Column()
  project_name: string;

  @Column()
  component_name: string;

  @Column({ nullable: true })
  component_category: string;

  @Column({ nullable: true })
  part_number: string;

  @Column('int', { default: 1 })
  quantity: number;

  @Column({ nullable: true })
  unit: string;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  estimated_cost: number;

  @Column({ nullable: true })
  primary_supplier: string;

  @Column({ nullable: true })
  backup_supplier: string;

  @Column({ nullable: true })
  supplier_region: string;

  @Column('int', { nullable: true })
  lead_time_days: number;

  @Column('int', { nullable: true })
  moq: number;

  @Column({ default: 'draft' })
  status: string; // draft, sourcing, ordered, received

  @Column({ type: 'simple-json', nullable: true })
  specifications: any;

  @Column({ type: 'simple-json', nullable: true })
  compliance_docs: any;

  @Column('decimal', { precision: 3, scale: 2, nullable: true })
  reliability_score: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'org_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;
}
