import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { Product } from '../../catalog/entities/product.entity';
import { ConfigurationRule } from './configuration-rule.entity';

export enum ConfigurationStatus {
  ACTIVE = 'active',
  DRAFT = 'draft',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum ConfigurationType {
  SIMPLE = 'simple',
  BUNDLE = 'bundle',
  MODULAR = 'modular',
  ENGINEERED = 'engineered',
  SERVICE = 'service',
}

@Entity('cpq_product_configurations')
@Index(['organization_id', 'product_id', 'is_active'])
@Index(['organization_id', 'status'])
export class ProductConfiguration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'product_id' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ConfigurationType, default: ConfigurationType.SIMPLE })
  type: ConfigurationType;

  @Column({ type: 'enum', enum: ConfigurationStatus, default: ConfigurationStatus.DRAFT })
  status: ConfigurationStatus;

  @Column({ name: 'is_active', default: false })
  is_active: boolean;

  @Column({ name: 'base_price', type: 'decimal', precision: 15, scale: 2, default: 0 })
  base_price: number;

  @Column({ name: 'base_cost', type: 'decimal', precision: 15, scale: 2, default: 0 })
  base_cost: number;

  @Column({ name: 'configuration_schema', type: 'jsonb' })
  configuration_schema: {
    attributes: Array<{
      id: string;
      name: string;
      label: string;
      type: 'select' | 'multi_select' | 'text' | 'number' | 'boolean' | 'date' | 'color' | 'file';
      required: boolean;
      default_value?: any;
      options?: Array<{ value: string; label: string; price_adjustment?: number; cost_adjustment?: number; image_url?: string }>;
      validation?: {
        min?: number;
        max?: number;
        pattern?: string;
        depends_on?: { attribute_id: string; value: any }[];
      };
      display_order: number;
      group?: string;
      help_text?: string;
    }>;
    groups?: Array<{ id: string; name: string; label: string; display_order: number; collapsible?: boolean }>;
  };

  @Column({ name: 'pricing_model', type: 'jsonb' })
  pricing_model: {
    type: 'fixed' | 'attribute_based' | 'formula' | 'lookup_table';
    base_price_adjustment: number;
    attribute_rules?: Array<{
      attribute_id: string;
      condition: string;
      price_adjustment: number;
      price_adjustment_type: 'absolute' | 'percentage';
    }>;
    formula?: string;
    lookup_table?: Array<{
      conditions: Record<string, any>;
      price: number;
    }>;
  };

  @Column({ name: 'cost_model', type: 'jsonb', nullable: true })
  cost_model: {
    type: 'fixed' | 'attribute_based' | 'formula';
    base_cost_adjustment: number;
    attribute_rules?: Array<{
      attribute_id: string;
      condition: string;
      cost_adjustment: number;
      cost_adjustment_type: 'absolute' | 'percentage';
    }>;
    formula?: string;
  };

  @Column({ name: 'compatibility_rules', type: 'jsonb', nullable: true })
  compatibility_rules: Array<{
    type: 'require' | 'exclude' | 'limit' | 'recommend';
    source_attribute: string;
    source_values: string[];
    target_attribute: string;
    target_values: string[];
    message?: string;
    severity: 'error' | 'warning' | 'info';
  }>;

  @Column({ name: 'default_values', type: 'jsonb', nullable: true })
  default_values: Record<string, any>;

  @Column({ name: 'ui_config', type: 'jsonb', nullable: true })
  ui_config: {
    layout: 'accordion' | 'tabs' | 'wizard' | 'single_page';
    theme?: string;
    show_price_impact?: boolean;
    show_3d_viewer?: boolean;
    viewer_config?: Record<string, any>;
  };

  @Column({ name: 'version', default: 1 })
  version: number;

  @Column({ name: 'parent_configuration_id', nullable: true })
  parent_configuration_id: string;

  @Column({ name: 'effective_from', type: 'date', nullable: true })
  effective_from: Date;

  @Column({ name: 'effective_until', type: 'date', nullable: true })
  effective_until: Date;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @OneToMany(() => ConfigurationRule, (rule) => rule.configuration)
  rules: ConfigurationRule[];
}