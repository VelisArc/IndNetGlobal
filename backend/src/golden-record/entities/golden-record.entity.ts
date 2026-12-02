import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { GoldenRecordStatus, SurvivorshipStrategy } from '../golden-record-enums';

/**
 * The golden record is the single authoritative, master view of a business
 * entity (supplier, customer, product, location) consolidated from many
 * source systems. Survivorship rules determine which source values win for
 * each attribute.
 */
@Entity('golden_records')
@Index(['organization_id', 'domain'])
@Index(['organization_id', 'record_key'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['domain', 'record_key'])
export class GoldenRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'domain', length: 100 })
  domain: string;

  @Column({ name: 'record_key', length: 200 })
  record_key: string;

  @Column({
    type: 'enum',
    enum: GoldenRecordStatus,
    default: GoldenRecordStatus.ACTIVE,
  })
  status: GoldenRecordStatus;

  @Column({ type: 'jsonb', nullable: true })
  golden_attributes: Record<string, unknown>;

  @Column({ name: 'source_records', type: 'jsonb', nullable: true })
  source_records: string[];

  @Column({ name: 'winning_source', length: 200, nullable: true })
  winning_source: string;

  @Column({
    type: 'enum',
    enum: SurvivorshipStrategy,
    default: SurvivorshipStrategy.HIGHEST_QUALITY,
  })
  survivorship_strategy: SurvivorshipStrategy;

  @Column({ name: 'confidence_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ name: 'version', type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
