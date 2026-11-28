import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum TemplateCategory {
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  SHIPMENT = 'shipment',
  PAYMENT = 'payment',
  SUPPLIER = 'supplier',
  QUOTE = 'quote',
  ORDER = 'order',
  COMPLIANCE = 'compliance',
  REPORTING = 'reporting',
  NOTIFICATION = 'notification',
  GENERAL = 'general',
}

export enum TemplateDifficulty {
  BEGINNER = 'beginner',
  INTERMEDIATE = 'intermediate',
  ADVANCED = 'advanced',
}

@Entity('automation_templates')
@Index(['category', 'is_active'])
@Index(['difficulty', 'is_active'])
@Index(['tags'])
export class AutomationTemplateEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: TemplateCategory,
    default: TemplateCategory.GENERAL,
  })
  category: TemplateCategory;

  @Column({
    type: 'enum',
    enum: TemplateDifficulty,
    default: TemplateDifficulty.INTERMEDIATE,
  })
  difficulty: TemplateDifficulty;

  @Column({ type: 'jsonb', default: {} })
  definition: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  prerequisites: Record<string, any>;

  @Column({ type: 'text', array: true, default: [] })
  tags: string[];

  @Column({ type: 'int', default: 0 })
  use_count: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ type: 'int', default: 0 })
  review_count: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_official: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
