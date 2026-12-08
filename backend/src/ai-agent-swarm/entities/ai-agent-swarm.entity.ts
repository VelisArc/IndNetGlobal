import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum SwarmTopology {
  STAR = 'star',
  MESH = 'mesh',
  HIERARCHICAL = 'hierarchical',
  RING = 'ring',
  TREE = 'tree',
  CUSTOM = 'custom',
}

export enum SwarmStatus {
  INITIALIZING = 'initializing',
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  TERMINATED = 'terminated',
}

export enum AgentRole {
  COORDINATOR = 'coordinator',
  WORKER = 'worker',
  SPECIALIST = 'specialist',
  VALIDATOR = 'validator',
  AGGREGATOR = 'aggregator',
  MONITOR = 'monitor',
}

export enum ConsensusAlgorithm {
  MAJORITY_VOTE = 'majority_vote',
  WEIGHTED_VOTE = 'weighted_vote',
  RAFT = 'raft',
  PAXOS = 'paxos',
  BYZANTINE_FAULT_TOLERANT = 'bft',
  CUSTOM = 'custom',
}

export enum TaskStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum MessageType {
  TASK_REQUEST = 'task_request',
  TASK_RESPONSE = 'task_response',
  STATUS_UPDATE = 'status_update',
  CONSENSUS_PROPOSAL = 'consensus_proposal',
  CONSENSUS_VOTE = 'consensus_vote',
  CONSENSUS_RESULT = 'consensus_result',
  HEARTBEAT = 'heartbeat',
  SYNC = 'sync',
  ERROR = 'error',
  CUSTOM = 'custom',
}

@Entity('ai_agent_swarms')
@Index(['organizationId', 'status'])
@Index(['topology', 'status'])
@Index(['createdById'])
export class AgentSwarm {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: SwarmTopology,
    default: SwarmTopology.MESH,
  })
  topology: SwarmTopology;

  @Column({
    type: 'enum',
    enum: SwarmStatus,
    default: SwarmStatus.INITIALIZING,
  })
  status: SwarmStatus;

  @Column({ type: 'jsonb', nullable: true })
  topologyConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  coordinationConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  consensusConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  resourceLimits: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  maxAgents: number;

  @Column({ type: 'int', default: 0 })
  currentAgentCount: number;

  @Column({ type: 'int', default: 0 })
  completedTaskCount: number;

  @Column({ type: 'int', default: 0 })
  failedTaskCount: number;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => SwarmAgent, (agent) => agent.swarm)
  agents: SwarmAgent[];

  @OneToMany(() => SwarmTask, (task) => task.swarm)
  tasks: SwarmTask[];

  @OneToMany(() => SwarmMessage, (message) => message.swarm)
  messages: SwarmMessage[];

  @OneToMany(() => SwarmConsensus, (consensus) => consensus.swarm)
  consensusRounds: SwarmConsensus[];

  @OneToMany(() => SwarmExecution, (execution) => execution.swarm)
  executions: SwarmExecution[];
}

@Entity('ai_swarm_agents')
@Index(['swarmId', 'status'])
@Index(['swarmId', 'role'])
@Index(['agentId'])
export class SwarmAgent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  swarmId: string;

  @ManyToOne(() => AgentSwarm, (swarm) => swarm.agents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'swarm_id' })
  swarm: AgentSwarm;

  @Column({ type: 'uuid' })
  agentId: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({
    type: 'enum',
    enum: AgentRole,
    default: AgentRole.WORKER,
  })
  role: AgentRole;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  resources: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  state: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['idle', 'busy', 'offline', 'error'],
    default: 'idle',
  })
  status: string;

  @Column({ type: 'int', default: 0 })
  taskCount: number;

  @Column({ type: 'int', default: 0 })
  completedTaskCount: number;

  @Column({ type: 'int', default: 0 })
  failedTaskCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  totalCost: number;

  @Column({ type: 'timestamp', nullable: true })
  lastHeartbeat: Date;

  @Column({ type: 'timestamp', nullable: true })
  joinedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  leftAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => SwarmTask, (task) => task.assignedAgent)
  assignedTasks: SwarmTask[];

  @OneToMany(() => SwarmMessage, (message) => message.sender)
  sentMessages: SwarmMessage[];

  @OneToMany(() => SwarmMessage, (message) => message.recipient)
  receivedMessages: SwarmMessage[];
}

@Entity('ai_swarm_tasks')
@Index(['swarmId', 'status'])
@Index(['swarmId', 'assignedAgentId'])
@Index(['parentTaskId'])
export class SwarmTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  swarmId: string;

  @ManyToOne(() => AgentSwarm, (swarm) => swarm.tasks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'swarm_id' })
  swarm: AgentSwarm;

  @Column({ type: 'uuid', nullable: true })
  parentTaskId: string;

  @ManyToOne(() => SwarmTask, (task) => task.subTasks, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parent_task_id' })
  parentTask: SwarmTask;

  @OneToMany(() => SwarmTask, (task) => task.parentTask)
  subTasks: SwarmTask[];

  @Column({ type: 'uuid', nullable: true })
  assignedAgentId: string;

  @ManyToOne(() => SwarmAgent, (agent) => agent.assignedTasks, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_agent_id' })
  assignedAgent: SwarmAgent;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  input: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  output: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  requirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: string[];

  @Column({
    type: 'enum',
    enum: TaskStatus,
    default: TaskStatus.PENDING,
  })
  status: TaskStatus;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'int', default: 0 })
  retryCount: number;

  @Column({ type: 'int', default: 3 })
  maxRetries: number;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  error: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => SwarmMessage, (message) => message.task)
  messages: SwarmMessage[];
}

@Entity('ai_swarm_messages')
@Index(['swarmId', 'messageType'])
@Index(['senderId', 'createdAt'])
@Index(['recipientId', 'createdAt'])
@Index(['taskId'])
@Index(['conversationId'])
export class SwarmMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  swarmId: string;

  @ManyToOne(() => AgentSwarm, (swarm) => swarm.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'swarm_id' })
  swarm: AgentSwarm;

  @Column({ type: 'uuid' })
  senderId: string;

  @ManyToOne(() => SwarmAgent, (agent) => agent.sentMessages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sender_id' })
  sender: SwarmAgent;

  @Column({ type: 'uuid', nullable: true })
  recipientId: string;

  @ManyToOne(() => SwarmAgent, (agent) => agent.receivedMessages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipient_id' })
  recipient: SwarmAgent;

  @Column({ type: 'uuid', nullable: true })
  taskId: string;

  @ManyToOne(() => SwarmTask, (task) => task.messages, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'task_id' })
  task: SwarmTask;

  @Column({ type: 'uuid', nullable: true })
  conversationId: string;

  @Column({
    type: 'enum',
    enum: MessageType,
  })
  messageType: MessageType;

  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isBroadcast: boolean;

  @Column({ type: 'boolean', default: false })
  requiresAck: boolean;

  @Column({ type: 'boolean', default: false })
  acknowledged: boolean;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('ai_swarm_consensus')
@Index(['swarmId', 'status'])
@Index(['proposalId'])
export class SwarmConsensus {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  swarmId: string;

  @ManyToOne(() => AgentSwarm, (swarm) => swarm.consensusRounds, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'swarm_id' })
  swarm: AgentSwarm;

  @Column({ type: 'varchar', length: 255 })
  proposalId: string;

  @Column({ type: 'text', nullable: true })
  proposal: string;

  @Column({ type: 'jsonb', nullable: true })
  proposalData: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ConsensusAlgorithm,
    default: ConsensusAlgorithm.MAJORITY_VOTE,
  })
  algorithm: ConsensusAlgorithm;

  @Column({ type: 'jsonb', nullable: true })
  algorithmConfig: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['pending', 'voting', 'decided', 'failed', 'timeout'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  votes: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  result: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  requiredVotes: number;

  @Column({ type: 'int', default: 0 })
  receivedVotes: number;

  @Column({ type: 'timestamp', nullable: true })
  votingStartedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  votingEndedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  decidedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_swarm_executions')
@Index(['swarmId', 'status'])
@Index(['triggeredBy'])
export class SwarmExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  swarmId: string;

  @ManyToOne(() => AgentSwarm, (swarm) => swarm.executions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'swarm_id' })
  swarm: AgentSwarm;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'jsonb', nullable: true })
  input: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  output: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['pending', 'running', 'completed', 'failed', 'cancelled'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'uuid' })
  triggeredBy: string;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', default: 0 })
  totalTasks: number;

  @Column({ type: 'int', default: 0 })
  completedTasks: number;

  @Column({ type: 'int', default: 0 })
  failedTasks: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  totalCost: number;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  error: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_swarm_templates')
@Index(['organizationId'])
@Index(['isPublic'])
export class SwarmTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  topologyConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  agentRoles: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  coordinationConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  consensusConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  taskTemplates: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  resourceLimits: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}