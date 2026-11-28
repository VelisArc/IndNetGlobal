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
import { ApiProduct } from './api-product.entity';

export enum ApiDocumentationType {
  OPENAPI = 'openapi',
  ASYNCAPI = 'asyncapi',
  GRAPHQL = 'graphql',
  GRPC = 'grpc',
  MARKDOWN = 'markdown',
  HTML = 'html',
  CUSTOM = 'custom',
}

export enum ApiDocumentationStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

@Entity('api_documentation')
@Index(['organization_id', 'api_product_id'])
@Index(['organization_id', 'status'])
@Index(['api_product_id', 'version'])
export class ApiDocumentation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  api_product_id: string;

  @ManyToOne(() => ApiProduct)
  @JoinColumn({ name: 'api_product_id' })
  api_product: ApiProduct;

  @Column({ length: 20 })
  version: string;

  @Column({
    type: 'enum',
    enum: ApiDocumentationType,
    default: ApiDocumentationType.OPENAPI,
  })
  type: ApiDocumentationType;

  @Column({
    type: 'enum',
    enum: ApiDocumentationStatus,
    default: ApiDocumentationStatus.DRAFT,
  })
  status: ApiDocumentationStatus;

  @Column('longtext')
  content: string; // Raw specification (OpenAPI JSON/YAML, AsyncAPI, etc.)

  @Column('simple-json', { nullable: true })
  parsed_content: Record<string, any>; // Parsed and validated specification

  @Column('simple-json', { nullable: true })
  validation_errors: Array<{
    path: string;
    message: string;
    severity: 'error' | 'warning' | 'info';
  }>;

  @Column({ nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ nullable: true })
  published_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'published_by' })
  publisher: User;

  @Column({ nullable: true })
  published_at: Date;

  @Column('simple-json', { nullable: true })
  changelog: Array<{
    version: string;
    date: Date;
    author: string;
    changes: string[];
  }>;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}