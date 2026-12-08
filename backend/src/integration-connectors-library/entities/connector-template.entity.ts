import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Connector } from './connector.entity';

export enum TemplateSource {
  OFFICIAL = 'official',
  COMMUNITY = 'community',
  PARTNER = 'partner',
  CUSTOM = 'custom',
}

export enum TemplateStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

@Entity('connector_templates')
@Index(['name', 'version'], { unique: true })
@Index(['source', 'status'])
@Index(['category'])
@Index(['tags'])
@Index(['isFeatured', 'status'])
export class ConnectorTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: TemplateSource,
    default: TemplateSource.COMMUNITY,
  })
  source: TemplateSource;

  @Column({
    type: 'enum',
    enum: TemplateStatus,
    default: TemplateStatus.DRAFT,
  })
  status: TemplateStatus;

  @Column({ length: 100 })
  category: string;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'jsonb' })
  connectorConfig: {
    type: string;
    category: string;
    capabilities: any;
    authConfig: any;
    configSchema: any;
    defaultConfig: any;
    connectionTest: any;
    streamingConfig: any;
    errorHandling: any;
    monitoring: any;
  };

  @Column({ type: 'jsonb', nullable: true })
  uiSchema: {
    formFields: Array<{
      key: string;
      label: string;
      type: string;
      required: boolean;
      section?: string;
      helpText?: string;
      placeholder?: string;
      options?: Array<{ value: any; label: string }>;
      validation?: any;
      dependencies?: string[];
      conditional?: { field: string; value: any };
    }>;
    sections: Array<{
      key: string;
      label: string;
      description?: string;
      icon?: string;
      collapsible?: boolean;
      defaultExpanded?: boolean;
    }>;
    layout: 'vertical' | 'horizontal' | 'tabs' | 'accordion';
  };

  @Column({ type: 'jsonb', nullable: true })
  documentation: {
    readme: string;
    setupGuide: string;
    troubleshooting: string;
    faq: Array<{ question: string; answer: string }>;
    videoUrl?: string;
    screenshots?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  examples: Array<{
    name: string;
    description: string;
    config: Record<string, any>;
    useCase: string;
    expectedOutput?: any;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  requirements: {
    minimumVersion?: string;
    requiredPermissions?: string[];
    requiredScopes?: string[];
    networkAccess?: string[];
    dependencies?: string[];
    supportedRegions?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  pricing: {
    model: 'free' | 'freemium' | 'subscription' | 'usage' | 'custom';
    freeTier?: {
      limits: Record<string, number>;
      features: string[];
    };
    paidTiers?: Array<{
      name: string;
      price: number;
      currency: string;
      interval: 'monthly' | 'yearly';
      limits: Record<string, number>;
      features: string[];
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  support: {
    level: 'community' | 'standard' | 'premium' | 'enterprise';
    sla?: {
      responseTimeHours: number;
      resolutionTimeHours: number;
      availability: string;
    };
    channels: Array<'email' | 'chat' | 'phone' | 'slack' | 'forum'>;
    documentationUrl?: string;
    supportUrl?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  security: {
    certifications: string[];
    compliance: string[];
    dataEncryption: boolean;
    dataResidency: string[];
    penetrationTested: boolean;
    lastAuditDate?: Date;
  };

  @Column({ type: 'boolean', default: false })
  isFeatured: boolean;

  @Column({ type: 'boolean', default: false })
  isVerified: boolean;

  @Column({ type: 'int', default: 0 })
  downloadCount: number;

  @Column({ type: 'int', default: 0 })
  installCount: number;

  @Column({ type: 'int', default: 0 })
  ratingCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  averageRating: number;

  @Column({ type: 'jsonb', nullable: true })
  reviews: Array<{
    userId: string;
    rating: number;
    comment: string;
    version: string;
    createdAt: Date;
  }>;

  @Column({ type: 'uuid' })
  authorId: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @Column({ type: 'timestamp', nullable: true })
  publishedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  deprecatedAt: Date;

  @Column({ type: 'text', nullable: true })
  deprecationReason: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => Connector, (connector) => connector.template)
  connectors: Connector[];
}