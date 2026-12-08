import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { WorkflowExecution } from '../../workflow-engine/entities/workflow-execution.entity';

export enum DebugSessionStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  TERMINATED = 'terminated',
  ERROR = 'error',
}

export enum DebugStepType {
  NODE_ENTER = 'node_enter',
  NODE_EXIT = 'node_exit',
  NODE_ERROR = 'node_error',
  EDGE_TRAVERSE = 'edge_traverse',
  CONDITION_EVALUATE = 'condition_evaluate',
  VARIABLE_CHANGE = 'variable_change',
  BREAKPOINT_HIT = 'breakpoint_hit',
  STEP_OVER = 'step_over',
  STEP_INTO = 'step_into',
  STEP_OUT = 'step_out',
}

@Entity('workflow_debug_sessions')
@Index(['workflowExecutionId', 'status'])
@Index(['userId', 'status'])
@Index(['createdAt'])
export class WorkflowDebugSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workflowExecutionId: string;

  @ManyToOne(() => WorkflowExecution, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_execution_id' })
  workflowExecution: WorkflowExecution;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({
    type: 'enum',
    enum: DebugSessionStatus,
    default: DebugSessionStatus.ACTIVE,
  })
  status: DebugSessionStatus;

  @Column({ type: 'jsonb', nullable: true })
  breakpoints: Array<{
    id: string;
    nodeId: string;
    condition?: string;
    hitCount: number;
    enabled: boolean;
    createdAt: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  watchExpressions: Array<{
    id: string;
    expression: string;
    lastValue?: any;
    lastEvaluatedAt?: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  callStack: Array<{
    nodeId: string;
    stepId: string;
    enteredAt: Date;
    variables: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  currentScope: {
    nodeId: string;
    stepId: string;
    variables: Record<string, any>;
    input: any;
    output: any;
  };

  @Column({ type: 'int', default: 0 })
  stepCount: number;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  pausedAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: {
    nodeId: string;
    stepId: string;
    errorType: string;
    stackTrace?: string;
    context: Record<string, any>;
  };

  @Column({ type: 'jsonb', default: {} })
  sessionConfig: {
    autoPauseOnError: boolean;
    autoPauseOnBreakpoint: boolean;
    maxSteps: number;
    stepTimeout: number;
    recordVariableHistory: boolean;
    variableHistoryLimit: number;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => DebugStep, (step) => step.debugSession)
  steps: DebugStep[];
}

@Entity('debug_steps')
@Index(['debugSessionId', 'sequenceNumber'])
@Index(['stepType'])
@Index(['nodeId'])
export class DebugStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  debugSessionId: string;

  @ManyToOne(() => WorkflowDebugSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'debug_session_id' })
  debugSession: WorkflowDebugSession;

  @Column({ type: 'int' })
  sequenceNumber: number;

  @Column({
    type: 'enum',
    enum: DebugStepType,
  })
  stepType: DebugStepType;

  @Column({ type: 'uuid', nullable: true })
  nodeId: string;

  @Column({ type: 'uuid', nullable: true })
  stepId: string;

  @Column({ type: 'uuid', nullable: true })
  edgeId: string;

  @Column({ type: 'jsonb', nullable: true })
  inputData: any;

  @Column({ type: 'jsonb', nullable: true })
  outputData: any;

  @Column({ type: 'jsonb', nullable: true })
  variablesBefore: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variablesAfter: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  conditionResult: {
    expression: string;
    result: boolean;
    evaluatedAt: Date;
  };

  @Column({ type: 'int', nullable: true })
  durationMs: number;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}