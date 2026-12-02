import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export type EntityType = 'product' | 'supplier' | 'contract' | 'po' | 'invoice' | 'shipment' | 'purchase_order';

@Entity('ai_entities')
@Index(['organization_id', 'entity_type'])
@Index(['organization_id', 'external_id'])
@Index(['entity_type', 'embedding_vector'], { unique: true })
export class AiEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  entity_type!: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  external_id?: string;

  @Column({ type: 'varchar', length: 500 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'simple-json', nullable: true })
  attributes?: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  valid_from?: Date;

  @Column({ type: 'timestamp', nullable: true })
  valid_to?: Date;

  @Column({ type: 'boolean', default: true })
  is_active!: boolean;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  value_usd?: number;

  @Column({ type: 'int', nullable: true })
  quantity?: number;

  @Column({ type: 'varchar', length: 10, nullable: true })
  currency?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  status?: string;

  @Column({ type: 'int', nullable: true })
  embedding_vector?: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}