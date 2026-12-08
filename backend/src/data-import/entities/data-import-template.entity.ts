import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export const IMPORT_ENTITY_TYPES = [
  'product',
  'supplier',
  'cost_center',
  'budget',
] as const;

export type ImportEntityType = (typeof IMPORT_ENTITY_TYPES)[number];

@Entity('data_import_templates')
@Index(['organization_id'])
@Index(['entity_type'])
@Index(['is_active'])
export class DataImportTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  entity_type: ImportEntityType;

  @Column({ type: 'simple-json' })
  field_mappings: Array<{
    source_field: string;
    target_field: string;
    transform?: 'trim' | 'uppercase' | 'lowercase' | 'number' | 'date' | 'boolean' | 'none';
    required?: boolean;
    default_value?: any;
    is_key?: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  validation_rules: Array<{
    field: string;
    type: 'required' | 'email' | 'number' | 'date' | 'uuid' | 'min' | 'max' | 'minLength' | 'maxLength' | 'pattern' | 'enum';
    params?: Record<string, any>;
    message?: string;
  }>;

  @Column({ default: true })
  is_system: boolean;

  @Column({ default: true })
  is_active: boolean;

  @Column()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ name: 'mappings', type: 'jsonb', nullable: true })
  mappings: any;
}
