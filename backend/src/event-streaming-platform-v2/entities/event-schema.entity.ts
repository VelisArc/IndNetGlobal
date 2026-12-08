import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { EventStream } from './event-stream.entity';

export enum SchemaFormat {
  AVRO = 'avro',
  PROTOBUF = 'protobuf',
  JSON_SCHEMA = 'json_schema',
  FLATBUFFERS = 'flatbuffers',
}

export enum SchemaStatus {
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  DELETED = 'deleted',
}

@Entity('event_schemas')
@Index(['streamId', 'version'], { unique: true })
@Index(['streamId', 'status'])
@Index(['subject', 'version'], { unique: true })
export class EventSchema {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  streamId: string;

  @ManyToOne(() => EventStream, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stream_id' })
  stream: EventStream;

  @Column({ length: 255 })
  subject: string;

  @Column({ type: 'int' })
  version: number;

  @Column({
    type: 'enum',
    enum: SchemaFormat,
    default: SchemaFormat.AVRO,
  })
  format: SchemaFormat;

  @Column({ type: 'text' })
  schema: string;

  @Column({ type: 'jsonb', nullable: true })
  parsedSchema: any;

  @Column({
    type: 'enum',
    enum: SchemaStatus,
    default: SchemaStatus.ACTIVE,
  })
  status: SchemaStatus;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    author?: string;
    description?: string;
    tags?: string[];
    compatibility?: 'BACKWARD' | 'FORWARD' | 'FULL' | 'NONE';
    references?: Array<{ subject: string; version: number }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  validationRules: {
    requiredFields?: string[];
    forbiddenFields?: string[];
    fieldConstraints?: Record<string, any>;
    customValidators?: Array<{ name: string; code: string }>;
  };

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('schema_compatibility_checks')
@Index(['schemaId', 'againstVersion'])
@Index(['result'])
export class SchemaCompatibilityCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  schemaId: string;

  @ManyToOne(() => EventSchema, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schema_id' })
  schema: EventSchema;

  @Column({ type: 'int' })
  againstVersion: number;

  @Column({ type: 'varchar', length: 20 })
  result: 'COMPATIBLE' | 'INCOMPATIBLE' | 'UNKNOWN';

  @Column({ type: 'jsonb', nullable: true })
  issues: Array<{
    type: 'ERROR' | 'WARNING' | 'INFO';
    message: string;
    field?: string;
    suggestion?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}