import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type GoldenDomain = 'supplier' | 'customer' | 'product' | 'location' | 'employee' | 'asset';

export type GoldenStatus = 'active' | 'merged' | 'retired' | 'pending';

/**
 * A Master Data Management golden record — the single authoritative version of
 * an entity (supplier, customer, product, location, ...) across all source
 * systems and modules. Source records contribute attributes; survivorship rules
 * decide which value wins for each field.
 */
@Entity('mdm_golden_records')
@Index(['organization_id', 'domain', 'golden_key'], { unique: true })
@Index(['organization_id', 'domain'])
@Index(['organization_id', 'status'])
@Index(['source_system', 'source_id'])
@Index(['created_at'])
export class GoldenRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  domain: GoldenDomain;

  /**
   * Business key within the domain (e.g. supplier GST number, product SKU).
   */
  @Column({ length: 200 })
  golden_key: string;

  @Column({ length: 100, nullable: true })
  source_system: string;

  @Column({ length: 100, nullable: true })
  source_id: string;

  /**
   * Merged, survivorship-resolved attributes.
   */
  @Column('simple-json')
  attributes: Record<string, any>;

  @Column({ length: 20, default: 'active' })
  status: GoldenStatus;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'simple-json', nullable: true })
  contributing_sources: string[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  data_quality_score: number;

  @Column({ type: Date, nullable: true })
  merged_at: Date;

  @Column({ length: 100, nullable: true })
  merged_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
