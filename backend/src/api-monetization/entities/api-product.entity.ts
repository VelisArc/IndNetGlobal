import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ApiProductStatus } from '../api-monetization-enums';

/**
 * An API product groups related endpoints into a consumable offering that
 * developers can subscribe to. Products are versioned and can be published,
 * deprecated, or archived.
 */
@Entity('api_products')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'base_path'])
@Index(['is_public'])
export class ApiProduct {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ApiProductStatus,
    default: ApiProductStatus.DRAFT,
  })
  status: ApiProductStatus;

  @Column({ length: 50 })
  version: string;

  @Column({ name: 'base_path', length: 200 })
  base_path: string;

  @Column({ type: 'jsonb', nullable: true })
  specs: Record<string, unknown>;

  @Column({ name: 'tags', type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ name: 'is_public', type: 'boolean', default: false })
  is_public: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
