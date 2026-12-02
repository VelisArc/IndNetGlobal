import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  Tree,
  TreeChildren,
  TreeParent,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('ai_category_taxonomy')
@Index(['organization_id', 'level'])
@Index(['organization_id', 'code'])
@Index(['organization_id', 'is_active'])
@Tree('closure-table')
export class AiCategoryTaxonomy {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ type: 'varchar', length: 200 })
  @Index()
  name!: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code!: string;

  @Column({ type: 'int' })
  level!: number;

  @TreeChildren()
  children?: AiCategoryTaxonomy[];

  @TreeParent()
  parent?: AiCategoryTaxonomy;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_id?: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'simple-json', nullable: true })
  attributes?: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 4, nullable: true })
  classification_confidence?: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  avg_price?: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  total_spend_usd?: number;

  @Column({ type: 'int', nullable: true })
  item_count?: number;

  @Column({ type: 'varchar', length: 30, default: 'active' })
  @Index()
  status!: string;

  @Column({ type: 'boolean', default: true })
  @Index()
  is_active!: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}