import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { EventStream } from './event-stream.entity';

export enum SchemaType {
  AVRO = 'avro',
  PROTOBUF = 'protobuf',
  JSON_SCHEMA = 'json_schema',
  CLOUD_EVENTS = 'cloud_events',
  CUSTOM = 'custom',
}

export enum SchemaStatus {
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
  DRAFT = 'draft',
}

export enum CompatibilityLevel {
  BACKWARD = 'BACKWARD',
  BACKWARD_TRANSITIVE = 'BACKWARD_TRANSITIVE',
  FORWARD = 'FORWARD',
  FORWARD_TRANSITIVE = 'FORWARD_TRANSITIVE',
  FULL = 'FULL',
  FULL_TRANSITIVE = 'FULL_TRANSITIVE',
  NONE = 'NONE',
  TRANSITIVE = 'TRANSITIVE',
}

export const EventSchemaType = SchemaType;
export type EventSchemaType = SchemaType;
export const EventSchemaStatus = { ...SchemaStatus, REGISTERED: SchemaStatus.ACTIVE } as const;
export type EventSchemaStatus = SchemaStatus;
export const SchemaCompatibility = CompatibilityLevel;
export type SchemaCompatibility = CompatibilityLevel;

@Entity('event_schemas')
@Index(['topicId', 'version'], { unique: true })
@Index(['subject', 'version'], { unique: true })
@Index(['event_stream_id', 'subject', 'is_latest'])
@Index(['status'])
export class EventSchema {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid', { nullable: true })
  topicId: string;

  @Column('uuid', { nullable: true })
  event_stream_id: string;

  @ManyToOne(() => EventStream, stream => stream.schemas, { nullable: true })
  @JoinColumn({ name: 'event_stream_id' })
  event_stream: EventStream;

  @Column('varchar', { length: 255 })
  subject: string;

  @Column('int')
  version: number;

  @Column({ type: 'enum', enum: SchemaType })
  type: SchemaType;

  @Column({ type: 'enum', enum: SchemaStatus, default: SchemaStatus.DRAFT })
  status: SchemaStatus;

  @Column('text')
  schema: string;

  @Column('text', { nullable: true })
  schema_definition: string;

  @Column('varchar', { length: 40, nullable: true })
  schema_type: SchemaType;

  @Column('text', { nullable: true })
  documentation: string;

  @Column('jsonb', { nullable: true })
  validation_rules: Array<Record<string, any>>;

  @Column('boolean', { default: true })
  is_latest: boolean;

  @Column('uuid', { nullable: true })
  previous_version_id: string;

  @ManyToOne(() => EventSchema, { nullable: true })
  @JoinColumn({ name: 'previous_version_id' })
  previous_version: EventSchema;

  @Column('boolean', { default: false })
  is_deprecated: boolean;

  @Column('timestamp', { nullable: true })
  deprecated_at: Date;

  @Column('text', { nullable: true })
  deprecation_reason: string;

  @Column('jsonb', { nullable: true })
  usage_stats: Record<string, any>;

  @Column('jsonb', { nullable: true })
  parsedSchema: any;

  @Column('varchar', { length: 64 })
  hash: string;

  @Column({ type: 'enum', enum: CompatibilityLevel, default: CompatibilityLevel.BACKWARD })
  compatibility: CompatibilityLevel;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  references: SchemaReference[];

  @Column('jsonb', { nullable: true })
  migrationRules: MigrationRule[];

  @Column('uuid', { nullable: true })
  createdBy: string;

  @Column('uuid', { nullable: true })
  approvedBy: string;

  @Column('timestamp', { nullable: true })
  approvedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface SchemaReference {
  subject: string;
  version: number;
  type: 'key' | 'value';
}

export interface MigrationRule {
  fromVersion: number;
  toVersion: number;
  rule: 'transform' | 'default' | 'ignore' | 'custom';
  transformFunction?: string;
  defaultValue?: any;
  fieldMapping?: Record<string, string>;
}
