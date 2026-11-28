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
import { ProductConfiguration } from './product-configuration.entity';

export enum ConfigurationRuleType {
  COMPATIBILITY = 'compatibility',
  PRICING = 'pricing',
  VALIDATION = 'validation',
  DEPENDENCY = 'dependency',
  RECOMMENDATION = 'recommendation',
  CONSTRAINT = 'constraint',
}

@Entity('cpq_configuration_rules')
@Index(['configuration_id', 'type', 'priority'])
@Index(['configuration_id', 'source_attribute'])
export class ConfigurationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'configuration_id' })
  configuration_id: string;

  @ManyToOne(() => ProductConfiguration, (config) => config.rules, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'configuration_id' })
  configuration: ProductConfiguration;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ConfigurationRuleType })
  type: ConfigurationRuleType;

  @Column({ name: 'priority', default: 100 })
  priority: number;

  @Column({ name: 'is_active', default: true })
  is_active: boolean;

  @Column({ name: 'source_attribute', length: 100 })
  source_attribute: string;

  @Column({ name: 'source_values', type: 'simple-array' })
  source_values: string[];

  @Column({ name: 'target_attribute', length: 100, nullable: true })
  target_attribute: string;

  @Column({ name: 'target_values', type: 'simple-array', nullable: true })
  target_values: string[];

  @Column({ name: 'condition_expression', type: 'text', nullable: true })
  condition_expression: string;

  @Column({ name: 'action', type: 'jsonb' })
  action: {
    type: 'set_value' | 'set_options' | 'add_price' | 'set_price' | 'show' | 'hide' | 'enable' | 'disable' | 'require' | 'message';
    parameters: Record<string, any>;
    message?: string;
    severity?: 'error' | 'warning' | 'info' | 'success';
  };

  @Column({ name: 'applies_to_all_values', default: false })
  applies_to_all_values: boolean;

  @Column({ name: 'inverse_action', type: 'jsonb', nullable: true })
  inverse_action: {
    type: string;
    parameters: Record<string, any>;
  };

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}