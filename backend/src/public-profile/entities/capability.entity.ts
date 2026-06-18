import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('company_capabilities')
@Index(['organization_id'])
export class Capability {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  category: string;

  @Column({ type: 'simple-json', nullable: true })
  certifications: string[];

  @Column({ nullable: true })
  capacity_value: number;

  @Column({ nullable: true, length: 50 })
  capacity_unit: string;

  @Column({ type: 'simple-json', nullable: true })
  machines: string[];

  @Column({ type: 'simple-json', nullable: true })
  materials: string[];

  @Column({ type: 'simple-json', nullable: true })
  processes: string[];

  @Column({ type: 'simple-json', nullable: true })
  industries_served: string[];

  @Column({ type: 'simple-json', nullable: true })
  quality_standards: string[];

  @Column({ nullable: true })
  min_order_quantity: number;

  @Column({ nullable: true, length: 50 })
  lead_time_standard: string;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
