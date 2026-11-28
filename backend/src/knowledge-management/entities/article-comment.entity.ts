import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Article } from './article.entity';

@Entity('article_comments')
@Index(['organization_id', 'article_id'])
@Index(['organization_id', 'author_id'])
@Index(['article_id', 'parent_comment_id'])
export class ArticleComment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_comment_id: string;

  @ManyToOne(() => ArticleComment, { nullable: true })
  @JoinColumn({ name: 'parent_comment_id' })
  parent_comment: ArticleComment;

  @Column({ type: 'uuid' })
  @Index()
  article_id: string;

  @ManyToOne(() => Article, (article) => article.comments)
  @JoinColumn({ name: 'article_id' })
  article: Article;

  @Column({ type: 'uuid' })
  @Index()
  author_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'author_id' })
  author: User;

  @Column({ type: 'boolean', default: false })
  is_internal: boolean;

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
}