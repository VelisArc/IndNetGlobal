import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * JSON Schema registry for the Enterprise Integration Bus.
 *
 * Schemas govern the shape of message payloads per topic so producers and
 * consumers evolve contracts explicitly instead of silently drifting.
 */
@Entity('eib_message_schemas')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'is_active'])
@Index(['created_at'])
export class MessageSchema {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 20 })
  version: string;

  @Column({ length: 100, nullable: true })
  topic: string;

  @Column('simple-json')
  schema: Record<string, any>;

  @Column({ default: true })
  is_active: boolean;

  @Column({ length: 200, nullable: true })
  description: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
