import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Message transformation (mapping) definitions.
 *
 * A transformation maps fields from a source message shape to a target shape
 * using a JSON mapping document, enabling producer/consumer schema evolution
 * without changing either side.
 */
@Entity('eib_transformations')
@Index(['organization_id', 'source_topic', 'target_topic', 'is_enabled'])
@Index(['created_at'])
export class Transformation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 200 })
  source_topic: string;

  @Column({ length: 200 })
  target_topic: string;

  /**
   * JSON mapping document. Example:
   * `{ "target.orderId": "payload.po_id", "target.supplier": "payload.supplier_id" }`
   */
  @Column('simple-json')
  mapping: Record<string, any>;

  @Column({ default: true })
  is_enabled: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
