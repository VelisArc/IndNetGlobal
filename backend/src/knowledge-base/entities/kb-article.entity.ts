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
import { User } from '../../iam/entities/user.entity';
import { KbCategory } from './kb-category.entity';

export type KbArticleStatus = 'draft' | 'published' | 'archived';
export type KbArticleVisibility = 'public' | 'internal' | 'org_only';

@Entity('kb_articles')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category_id'])
@Index(['slug'])
@Index(['organization_id', 'visibility'])
export class KbArticle {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  category_id?: string;

  @ManyToOne(() => KbCategory)
  @JoinColumn({ name: 'category_id' })
  category?: KbCategory;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  author_id?: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'author_id' })
  author?: User;

  @Column({ type: 'varchar', length: 300 })
  title!: string;

  @Column({ type: 'varchar', length: 300, unique: true })
  slug!: string;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'text', nullable: true })
  summary?: string;

  @Column({ type: 'simple-array', nullable: true })
  tags?: string[];

  @Column({ type: 'varchar', length: 30, default: 'draft' })
  status: KbArticleStatus = 'draft';

  @Column({ type: 'varchar', length: 20, default: 'org_only' })
  visibility: KbArticleVisibility = 'org_only';

  @Column({ type: 'int', default: 0 })
  view_count!: number;

  @Column({ type: 'int', default: 0 })
  helpful_count!: number;

  @Column({ type: 'int', default: 0 })
  not_helpful_count!: number;

  @Column({ type: Date, nullable: true })
  published_at?: Date;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
