import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { WorkflowDefinition } from '../../workflow-engine/entities/workflow-definition.entity';

export enum WorkflowVersionChangeType {
  CREATED = 'created',
  UPDATED = 'updated',
  NODE_ADDED = 'node_added',
  NODE_REMOVED = 'node_removed',
  NODE_UPDATED = 'node_updated',
  EDGE_ADDED = 'edge_added',
  EDGE_REMOVED = 'edge_removed',
  EDGE_UPDATED = 'edge_updated',
  CONFIG_CHANGED = 'config_changed',
  ROLLBACK = 'rollback',
  MERGED = 'merged',
}

@Entity('workflow_versions')
@Index(['workflowDefinitionId', 'version'])
@Index(['createdBy', 'createdAt'])
@Index(['changeType'])
export class WorkflowVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workflowDefinitionId: string;

  @ManyToOne(() => WorkflowDefinition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_definition_id' })
  workflowDefinition: WorkflowDefinition;

  @Column({ type: 'int' })
  version: number;

  @Column({
    type: 'enum',
    enum: WorkflowVersionChangeType,
    default: WorkflowVersionChangeType.UPDATED,
  })
  changeType: WorkflowVersionChangeType;

  @Column({ type: 'text', nullable: true })
  changeDescription: string;

  @Column({ type: 'jsonb', nullable: true })
  diff: {
    addedNodes?: string[];
    removedNodes?: string[];
    modifiedNodes?: string[];
    addedEdges?: string[];
    removedEdges?: string[];
    modifiedEdges?: string[];
    configChanges?: Record<string, { old: any; new: any }>;
  };

  @Column({ type: 'jsonb' })
  snapshot: {
    nodes: Array<{
      id: string;
      type: string;
      position: { x: number; y: number };
      data: Record<string, any>;
      config: Record<string, any>;
    }>;
    edges: Array<{
      id: string;
      source: string;
      target: string;
      sourceHandle?: string;
      targetHandle?: string;
      data?: Record<string, any>;
    }>;
    viewport?: { x: number; y: number; zoom: number };
    config: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    nodeCount: number;
    edgeCount: number;
    estimatedComplexity: 'low' | 'medium' | 'high';
    breakingChanges: boolean;
    migrationRequired: boolean;
    affectedExecutions?: number;
  };

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  reviewedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @Column({ type: 'boolean', default: false })
  isRollbackPoint: boolean;

  @Column({ type: 'boolean', default: false })
  isReleaseVersion: boolean;

  @Column({ type: 'varchar', length: 50, nullable: true })
  releaseTag: string;

  @CreateDateColumn()
  createdAt: Date;
}