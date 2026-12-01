import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Scope 3 Category 1 (Purchased Goods & Services) emissions estimated from
 * procurement spend, linked to a specific supplier so buyers can see their
 * supply-chain carbon footprint per supplier.
 */
@Entity('carbon_scope3_supplier_emissions')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'period_start', 'period_end'])
@Index(['created_at'])
export class Scope3SupplierEmission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  supplier_id: string;

  @Column({ length: 100, nullable: true })
  supplier_name: string;

  @Column({ length: 60 })
  category: string;

  @Column('decimal', { precision: 15, scale: 2 })
  spend_amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ length: 60, nullable: true })
  emission_factor_id: string;

  @Column('decimal', { precision: 15, scale: 4 })
  emission_value_tco2e: number;

  @Column({ type: Date })
  period_start: Date;

  @Column({ type: Date })
  period_end: Date;

  @Column({ type: 'text', nullable: true })
  estimation_method: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
