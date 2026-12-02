import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { RecordSourceType } from '../golden-record-enums';

/**
 * A raw source record from one system of record. Multiple source records for
 * the same real-world entity are matched and consolidated into a golden record.
 */
@Entity('source_records')
@Index(['organization_id', 'domain'])
@Index(['organization_id', 'source_system', 'source_id'], { unique: true })
@Index(['domain', 'source_type'])
export class SourceRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'domain', length: 100 })
  domain: string;

  @Column({
    type: 'enum',
    enum: RecordSourceType,
  })
  source_type: RecordSourceType;

  @Column({ name: 'source_system', length: 100 })
  source_system: string;

  @Column({ name: 'source_id', length: 200 })
  source_id: string;

  @Column({ type: 'jsonb', nullable: true })
  attributes: Record<string, unknown>;

  @Column({ name: 'quality_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  quality_score: number;

  @Column({ name: 'is_trusted', type: 'boolean', default: false })
  is_trusted: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
