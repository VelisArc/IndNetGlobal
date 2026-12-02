import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiAgentExecution } from './ai-agent-execution.entity';

export enum AiAgentArtifactType {
  TEXT = 'text',
  JSON = 'json',
  CSV = 'csv',
  PDF = 'pdf',
  IMAGE = 'image',
  AUDIO = 'audio',
  VIDEO = 'video',
  CODE = 'code',
  MARKDOWN = 'markdown',
  HTML = 'html',
  ARCHIVE = 'archive',
  SPREADSHEET = 'spreadsheet',
  PRESENTATION = 'presentation',
  DATABASE_DUMP = 'database_dump',
  LOG = 'log',
  METRICS = 'metrics',
  CHART = 'chart',
  REPORT = 'report',
  DOCUMENT = 'document',
  MODEL = 'model',
  DATASET = 'dataset',
  CUSTOM = 'custom',
}

@Entity('ai_agent_execution_artifacts')
@Index('IDX_ai_agent_execution_artifacts_execution_id_type', ['executionId', 'type'])
export class AiAgentExecutionArtifact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'execution_id', type: 'uuid' })
  executionId: string;

  @ManyToOne(() => AiAgentExecution, (execution) => execution.artifacts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'execution_id' })
  execution: AiAgentExecution;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({
    type: 'simple-enum',
    enum: AiAgentArtifactType,
    default: AiAgentArtifactType.TEXT,
  })
  type: AiAgentArtifactType;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'url', type: 'text' })
  url: string;

  @Column({ name: 'size_bytes', type: 'bigint', default: 0 })
  sizeBytes: number;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    mimeType: string;
    encoding: string;
    checksum: string;
    dimensions?: { width: number; height: number };
    duration?: number;
    pages?: number;
    rows?: number;
    columns?: number;
    schema?: Record<string, unknown>;
    tags: string[];
    generatedBy: string;
    generationConfig: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  access: {
    isPublic: boolean;
    expiresAt: string | null;
    downloadCount: number;
    lastAccessedAt: string | null;
    allowedRoles: string[];
    allowedUsers: string[];
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}