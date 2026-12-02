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
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export enum SchemaEntityType {
  NODE = 'node',
  EDGE = 'edge',
}

export enum PropertyType {
  STRING = 'string',
  NUMBER = 'number',
  BOOLEAN = 'boolean',
  DATE = 'date',
  DATETIME = 'datetime',
  JSON = 'json',
  ARRAY = 'array',
  ENUM = 'enum',
  GEOPOINT = 'geopoint',
  UUID = 'uuid',
  EMAIL = 'email',
  URL = 'url',
  REFERENCE = 'reference',
}

@Entity('graph_schemas')
@Index(['organizationId', 'entityType', 'name'], { unique: true })
@Index(['organizationId', 'schemaEntityType'])
export class GraphSchema {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'varchar', length: 20 })
  schemaEntityType: SchemaEntityType;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  entityType: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  properties: Record<string, SchemaProperty>;

  @Column({ type: 'simple-json', nullable: true })
  requiredProperties: string[];

  @Column({ type: 'simple-json', nullable: true })
  indexes: SchemaIndex[];

  @Column({ type: 'simple-json', nullable: true })
  constraints: SchemaConstraint[];

  @Column({ type: 'simple-json', nullable: true })
  validationRules: ValidationRule[];

  @Column({ type: 'simple-json', nullable: true })
  uiConfig: UIConfig;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'uuid', nullable: true })
  parentSchemaId: string;

  @Column({ type: 'simple-json', nullable: true })
  inheritance: InheritanceConfig;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;
}

export interface SchemaProperty {
  name: string;
  type: PropertyType;
  description?: string;
  required?: boolean;
  default?: any;
  enumValues?: string[];
  minLength?: number;
  maxLength?: number;
  minValue?: number;
  maxValue?: number;
  pattern?: string;
  format?: string;
  referenceEntityType?: string;
  referenceProperty?: string;
  arrayItemType?: PropertyType;
  nestedProperties?: Record<string, SchemaProperty>;
  uiHint?: string;
  searchable?: boolean;
  sortable?: boolean;
  filterable?: boolean;
  facetable?: boolean;
  sensitive?: boolean;
  pii?: boolean;
}

export interface SchemaIndex {
  name: string;
  properties: string[];
  type: 'btree' | 'hash' | 'gin' | 'gist' | 'spgist' | 'brin';
  unique?: boolean;
  partialFilter?: Record<string, any>;
}

export interface SchemaConstraint {
  name: string;
  type: 'unique' | 'check' | 'foreign_key' | 'not_null' | 'primary_key';
  properties: string[];
  expression?: string;
  referencedSchema?: string;
  referencedProperties?: string[];
}

export interface ValidationRule {
  name: string;
  type: 'regex' | 'range' | 'enum' | 'custom' | 'cross_field' | 'async';
  properties: string[];
  rule: Record<string, any>;
  errorMessage: string;
  severity: 'error' | 'warning' | 'info';
}

export interface UIConfig {
  label?: string;
  icon?: string;
  color?: string;
  displayProperties?: string[];
  searchProperties?: string[];
  sortProperty?: string;
  sortOrder?: 'asc' | 'desc';
  pageSize?: number;
  tabs?: UITab[];
  actions?: UIAction[];
  layout?: 'table' | 'card' | 'graph' | 'tree' | 'kanban';
}

export interface UITab {
  name: string;
  label: string;
  properties: string[];
  condition?: Record<string, any>;
}

export interface UIAction {
  name: string;
  label: string;
  type: 'create' | 'update' | 'delete' | 'bulk' | 'export' | 'import' | 'custom';
  endpoint?: string;
  method?: string;
  confirmation?: boolean;
  icon?: string;
}

export interface InheritanceConfig {
  strategy: 'single_table' | 'joined' | 'table_per_class';
  parentProperty?: string;
  discriminatorColumn?: string;
  discriminatorValue?: string;
}