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
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ArticleVersion } from './article-version.entity';
import { ArticleComment } from './article-comment.entity';
import { ArticleAttachment } from './article-attachment.entity';

export enum ArticleType {
  ARTICLE = 'article',
  FAQ = 'faq',
  HOW_TO = 'how_to',
  TROUBLESHOOTING = 'troubleshooting',
  POLICY = 'policy',
  PROCEDURE = 'procedure',
  TEMPLATE = 'template',
  REFERENCE = 'reference',
  GLOSSARY = 'glossary',
  BEST_PRACTICE = 'best_practice',
  LESSON_LEARNED = 'lesson_learned',
  ANNOUNCEMENT = 'announcement',
  NEWS = 'news',
  OTHER = 'other',
}

export enum ArticleStatus {
  DRAFT = 'draft',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
}

export enum ArticleVisibility {
  PRIVATE = 'private',
  TEAM = 'team',
  DEPARTMENT = 'department',
  ORGANIZATION = 'organization',
  PUBLIC = 'public',
  CUSTOM = 'custom',
}

@Entity('knowledge_articles')
@Index(['organization_id', 'slug'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'author_id'])
@Index(['organization_id', 'visibility'])
@Index(['organization_id', 'published_at'])
export class Article {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  slug: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  excerpt: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({
    type: 'enum',
    enum: ArticleType,
    default: ArticleType.ARTICLE,
  })
  type: ArticleType;

  @Column({
    type: 'enum',
    enum: ArticleStatus,
    default: ArticleStatus.DRAFT,
  })
  status: ArticleStatus;

  @Column({
    type: 'enum',
    enum: ArticleVisibility,
    default: ArticleVisibility.ORGANIZATION,
  })
  visibility: ArticleVisibility;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  category_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  category_name: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  keywords: string[];

  @Column({ type: 'uuid', nullable: true })
  @Index()
  author_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'author_id' })
  author: User;

  @Column({ type: 'uuid', nullable: true })
  reviewer_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewer_id' })
  reviewer: User;

  @Column({ type: 'timestamp', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  published_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'published_by_id' })
  published_by: User;

  @Column({ type: 'timestamp', nullable: true })
  published_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  archived_at: Date;

  @Column({ type: 'int', default: 0 })
  view_count: number;

  @Column({ type: 'int', default: 0 })
  like_count: number;

  @Column({ type: 'int', default: 0 })
  comment_count: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating_average: number;

  @Column({ type: 'int', default: 0 })
  rating_count: number;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'boolean', default: false })
  is_featured: boolean;

  @Column({ type: 'boolean', default: false })
  is_pinned: boolean;

  @Column({ type: 'boolean', default: true })
  allow_comments: boolean;

  @Column({ type: 'jsonb', nullable: true })
  custom_fields: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ArticleVersion, (av) => av.article)
  versions: ArticleVersion[];

  @OneToMany(() => ArticleComment, (ac) => ac.article)
  comments: ArticleComment[];

  @OneToMany(() => ArticleAttachment, (aa) => aa.article)
  attachments: ArticleAttachment[];

  // Computed properties
  get is_published(): boolean {
    return this.status === ArticleStatus.PUBLISHED;
  }

  get reading_time_minutes(): number {
    if (!this.content) return 0;
    const wordsPerMinute = 200;
    const wordCount = this.content.split(/\s+/).length;
    return Math.ceil(wordCount / wordsPerMinute);
  }
}