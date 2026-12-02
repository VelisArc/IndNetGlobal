import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  Tree,
  TreeChildren,
  TreeParent,
} from 'typeorm';

export enum CategoryStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  HIDDEN = 'hidden',
}

@Entity('public_categories')
@Tree('materialized-path')
@Index(['parent_id', 'status'])
@Index(['slug'], { unique: true })
@Index(['status', 'display_order'])
export class PublicCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_id: string;

  @TreeParent()
  @ManyToOne(() => PublicCategory, (category) => category.children, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'parent_id' })
  parent: PublicCategory;

  @TreeChildren()
  @OneToMany(() => PublicCategory, (category) => category.parent)
  children: PublicCategory[];

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 120, unique: true })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  image_url: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  icon: string;

  @Column({ type: 'simple-enum', enum: CategoryStatus, default: CategoryStatus.ACTIVE })
  @Index()
  status: CategoryStatus;

  @Column({ type: 'int', default: 0 })
  display_order: number;

  @Column({ type: 'int', default: 0 })
  level: number;

  @Column({ type: 'simple-json', nullable: true })
  attributes: Array<{
    name: string;
    type: 'text' | 'number' | 'select' | 'multiselect' | 'boolean';
    required: boolean;
    options?: string[];
    filterable: boolean;
    searchable: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  seo: {
    meta_title?: string;
    meta_description?: string;
    meta_keywords?: string[];
    canonical_url?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  product_count: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}