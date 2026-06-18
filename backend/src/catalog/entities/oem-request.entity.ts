import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('catalog_oem_requests')
export class OEMRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 300 })
  product_name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  specifications: Record<string, string>;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  target_price: number;

  @Column({ nullable: true })
  target_moq: number;

  @Column({ nullable: true })
  target_lead_time_days: number;

  @Column({ nullable: true })
  preferred_material: string;

  @Column({ nullable: true, length: 50 })
  preferred_certification: string;

  @Column({ default: 'draft', length: 50 })
  status: string;

  @Column({ nullable: true })
  supplier_response_count: number;

  @Column({ nullable: true })
  response_deadline: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
