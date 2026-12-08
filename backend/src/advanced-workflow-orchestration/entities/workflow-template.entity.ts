import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { WorkflowDefinition } from '../../workflow-engine/entities/workflow-definition.entity';

export enum WorkflowTemplateCategory {
  PROCUREMENT = 'procurement',
  FINANCE = 'finance',
  HR = 'hr',
  SUPPLY_CHAIN = 'supply_chain',
  CUSTOMER_SERVICE = 'customer_service',
  IT_OPERATIONS = 'it_operations',
  COMPLIANCE = 'compliance',
  MARKETING = 'marketing',
  SALES = 'sales',
  GENERAL = 'general',
}

export enum WorkflowTemplateStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum WorkflowTemplateVisibility {
  PRIVATE = 'private',
  ORGANIZATION = 'organization',
  PUBLIC = 'public',
  MARKETPLACE = 'marketplace',
}

@Entity('workflow_templates')
@Index(['category', 'status'])
@Index(['visibility', 'status'])
@Index(['authorId', 'status'])
@Index(['tags'])
export class WorkflowTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: WorkflowTemplateCategory,
    default: WorkflowTemplateCategory.GENERAL,
  })
  category: WorkflowTemplateCategory;

  @Column({
    type: 'enum',
    enum: WorkflowTemplateStatus,
    default: WorkflowTemplateStatus.DRAFT,
  })
  status: WorkflowTemplateStatus;

  @Column({
    type: 'enum',
    enum: WorkflowTemplateVisibility,
    default: WorkflowTemplateVisibility.PRIVATE,
  })
  visibility: WorkflowTemplateVisibility;

  @Column({ type: 'jsonb', nullable: true })
  definition: {
    nodes: Array<{
      id: string;
      type: string;
      position: { x: number; y: number };
      data: Record<string, any>;
      config: Record<string, any>;
    }>;
    edges: Array<{
      id: string;
      source: string;
      target: string;
      sourceHandle?: string;
      targetHandle?: string;
      data?: Record<string, any>;
    }>;
    viewport?: { x: number; y: number; zoom: number };
  };

  @Column({ type: 'jsonb', nullable: true })
  uiSchema: {
    formFields: Array<{
      key: string;
      label: string;
      type: string;
      required: boolean;
      defaultValue?: any;
      validation?: Record<string, any>;
      options?: Array<{ value: any; label: string }>;
      dependencies?: string[];
    }>;
    layout: 'vertical' | 'horizontal' | 'grid';
    sections?: Array<{ key: string; label: string; fields: string[] }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  parameterSchema: {
    required: string[];
    properties: Record<string, { type: string; description?: string; default?: any }>;
    examples?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  outputSchema: {
    properties: Record<string, { type: string; description?: string }>;
    examples?: Record<string, any>;
  };

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    estimatedDuration?: number;
    complexity?: 'low' | 'medium' | 'high';
    requiredIntegrations?: string[];
    requiredPermissions?: string[];
    costEstimate?: { currency: string; amount: number };
    complianceTags?: string[];
  };

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  authorId: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  parentTemplateId: string;

  @ManyToOne(() => WorkflowTemplate, { nullable: true })
  @JoinColumn({ name: 'parent_template_id' })
  parentTemplate: WorkflowTemplate;

  @OneToMany(() => WorkflowTemplate, (t) => t.parentTemplate)
  childTemplates: WorkflowTemplate[];

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'int', default: 0 })
  ratingCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  averageRating: number;

  @Column({ type: 'jsonb', nullable: true })
  reviews: Array<{
    userId: string;
    rating: number;
    comment: string;
    createdAt: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  changelog: Array<{
    version: number;
    changes: string;
    authorId: string;
    createdAt: Date;
  }>;

  @Column({ type: 'boolean', default: false })
  isFeatured: boolean;

  @Column({ type: 'boolean', default: false })
  isVerified: boolean;

  @Column({ type: 'timestamp', nullable: true })
  publishedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  deprecatedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;
}