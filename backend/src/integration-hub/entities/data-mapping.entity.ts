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
import { ConnectorEntity } from './connector.entity';
import { IntegrationFlowEntity } from './integration-flow.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum MappingType {
  DIRECT = 'direct',
  TRANSFORMED = 'transformed',
  COMPUTED = 'computed',
  CONDITIONAL = 'conditional',
  LOOKUP = 'lookup',
  AGGREGATE = 'aggregate',
  CUSTOM = 'custom',
}

export enum FieldType {
  STRING = 'string',
  NUMBER = 'number',
  INTEGER = 'integer',
  BOOLEAN = 'boolean',
  DATE = 'date',
  DATETIME = 'datetime',
  TIMESTAMP = 'timestamp',
  OBJECT = 'object',
  ARRAY = 'array',
  REFERENCE = 'reference',
  ENUM = 'enum',
  BINARY = 'binary',
  JSON = 'json',
}

@Entity('integration_data_mappings')
@Index(['organizationId', 'connectorId'])
@Index(['flowId', 'status'])
@Index(['sourceEntity', 'targetEntity'])
export class DataMappingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50, nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({ type: 'varchar', length: 50, nullable: true })
  connectorId: string;

  @ManyToOne(() => ConnectorEntity, connector => connector.mappings, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'connectorId' })
  connector: ConnectorEntity;

  @Column({ type: 'varchar', length: 50, nullable: true })
  flowId: string;

  @ManyToOne(() => IntegrationFlowEntity, flow => flow.mappings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'flowId' })
  flow: IntegrationFlowEntity;

  @Column({ type: 'varchar', length: 100 })
  sourceEntity: string;

  @Column({ type: 'varchar', length: 100 })
  targetEntity: string;

  @Column({ type: 'varchar', length: 100 })
  sourceField: string;

  @Column({ type: 'varchar', length: 100 })
  targetField: string;

  @Column({
    type: 'enum',
    enum: MappingType,
    default: MappingType.DIRECT,
  })
  mappingType: MappingType;

  @Column({
    type: 'enum',
    enum: FieldType,
    default: FieldType.STRING,
  })
  sourceFieldType: FieldType;

  @Column({
    type: 'enum',
    enum: FieldType,
    default: FieldType.STRING,
  })
  targetFieldType: FieldType;

  @Column({ type: 'jsonb', nullable: true })
  transformation: {
    type: 'none' | 'expression' | 'function' | 'lookup' | 'template' | 'custom';
    expression?: string;
    functionName?: string;
    functionCode?: string;
    lookupTable?: string;
    lookupKeyField?: string;
    lookupValueField?: string;
    template?: string;
    customCode?: string;
    parameters?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  condition: {
    field: string;
    operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'not_in' | 'contains' | 'starts_with' | 'ends_with' | 'matches' | 'is_null' | 'is_not_null';
    value: any;
    logic: 'and' | 'or';
    nestedConditions?: Array<any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  defaultValue: any;

  @Column({ type: 'boolean', default: false })
  required: boolean;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'int', default: 0 })
  order: number;

  @Column({ type: 'jsonb', nullable: true })
  validation: {
    required: boolean;
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    minValue?: number;
    maxValue?: number;
    enumValues?: string[];
    customValidation?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    sourceDescription: string;
    targetDescription: string;
    businessRule: string;
    dataQualityRules: Array<{
      rule: string;
      severity: 'error' | 'warning' | 'info';
    }>;
    sampleValues: Array<{
      source: any;
      target: any;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  testResults: {
    tested: boolean;
    passed: boolean;
    testCases: Array<{
      input: any;
      expectedOutput: any;
      actualOutput: any;
      passed: boolean;
    }>;
    testedAt: Date | null;
    testedById?: string | null;
  };

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}