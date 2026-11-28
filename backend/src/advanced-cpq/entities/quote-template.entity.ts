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

export enum TemplateCategory {
  STANDARD = 'standard',
  ENTERPRISE = 'enterprise',
  SMB = 'smb',
  GOVERNMENT = 'government',
  CHANNEL = 'channel',
  RENEWAL = 'renewal',
  CUSTOM = 'custom',
}

@Entity('cpq_quote_templates')
@Index(['organization_id', 'is_active'])
@Index(['organization_id', 'category'])
export class QuoteTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: TemplateCategory, default: TemplateCategory.STANDARD })
  category: TemplateCategory;

  @Column({ name: 'is_active', default: true })
  is_active: boolean;

  @Column({ name: 'is_default', default: false })
  is_default: boolean;

  @Column({ name: 'template_data', type: 'jsonb' })
  template_data: {
    header?: Record<string, any>;
    footer?: Record<string, any>;
    terms_and_conditions?: string;
    default_line_items?: Array<{
      product_id?: string;
      product_name: string;
      description?: string;
      quantity: number;
      unit_price: number;
      discount_percentage?: number;
      tax_rate?: number;
    }>;
    pricing_rules?: string[];
    approval_workflow?: string;
    branding?: {
      logo_url?: string;
      primary_color?: string;
      font_family?: string;
    };
  };

  @Column({ name: 'valid_from', type: 'date', nullable: true })
  valid_from: Date;

  @Column({ name: 'valid_until', type: 'date', nullable: true })
  valid_until: Date;

  @Column({ name: 'applicable_regions', type: 'simple-array', nullable: true })
  applicable_regions: string[];

  @Column({ name: 'applicable_customer_segments', type: 'simple-array', nullable: true })
  applicable_customer_segments: string[];

  @Column({ name: 'applicable_product_categories', type: 'simple-array', nullable: true })
  applicable_product_categories: string[];

  @Column({ name: 'usage_count', default: 0 })
  usage_count: number;

  @Column({ name: 'created_by_id' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ name: 'approved_by_id', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ name: 'approved_at', nullable: true })
  approved_at: Date;

  @Column({ name: 'version', default: 1 })
  version: number;

  @Column({ name: 'parent_template_id', nullable: true })
  parent_template_id: string;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}