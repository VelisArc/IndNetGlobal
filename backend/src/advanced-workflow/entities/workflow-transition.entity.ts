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
import { Organization } from '../../iam/entities/organization.entity';
import { WorkflowDefinition } from './workflow-definition.entity';
import { WorkflowNode } from './workflow-node.entity';

export enum TransitionType {
  SEQUENCE = 'sequence',
  CONDITIONAL = 'conditional',
  PARALLEL_SPLIT = 'parallel_split',
  PARALLEL_JOIN = 'parallel_join',
  EXCLUSIVE_CHOICE = 'exclusive_choice',
  INCLUSIVE_CHOICE = 'inclusive_choice',
  TIMER = 'timer',
  ERROR = 'error',
  CANCEL = 'cancel',
}

@Entity('workflow_transitions')
@Index(['workflow_definition_id', 'from_node_id', 'to_node_id'])
@Index(['workflow_definition_id', 'type'])
export class WorkflowTransition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  transition_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: TransitionType,
    default: TransitionType.SEQUENCE,
  })
  type: TransitionType;

  @Column({ type: 'uuid' })
  @Index()
  from_node_id: string;

  @ManyToOne(() => WorkflowNode)
  @JoinColumn({ name: 'from_node_id' })
  from_node: WorkflowNode;

  @Column({ type: 'uuid' })
  @Index()
  to_node_id: string;

  @ManyToOne(() => WorkflowNode)
  @JoinColumn({ name: 'to_node_id' })
  to_node: WorkflowNode;

  @Column({ type: 'text', nullable: true })
  condition: string;

  @Column({ type: 'jsonb', nullable: true })
  condition_config: {
    type: 'expression' | 'script' | 'rule';
    expression?: string;
    script?: string;
    rules?: Array<{
      field: string;
      operator: string;
      value: any;
    }>;
  };

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'jsonb', nullable: true })
  label_config: {
    text: string;
    color: string;
    font_size: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  workflow_definition_id: string;

  @ManyToOne(() => WorkflowDefinition, (wd) => wd.transitions)
  @JoinColumn({ name: 'workflow_definition_id' })
  workflow_definition: WorkflowDefinition;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}