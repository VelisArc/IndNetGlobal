import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiAgent } from './ai-agent.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum AiAgentToolType {
  BUILTIN = 'builtin',
  CUSTOM = 'custom',
  MCP = 'mcp',
  API = 'api',
  DATABASE = 'database',
  FUNCTION = 'function',
  WORKFLOW = 'workflow',
  AGENT = 'agent',
}

export enum AiAgentToolStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  TESTING = 'testing',
}

@Entity('ai_agent_tools')
@Index('IDX_ai_agent_tools_agent_id_status', ['agentId', 'status'])
@Index('IDX_ai_agent_tools_organization_id_type', ['organizationId', 'type'])
export class AiAgentTool {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'agent_id', type: 'uuid' })
  agentId: string;

  @ManyToOne(() => AiAgent, (agent) => agent.agentTools, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agent_id' })
  agent: AiAgent;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: AiAgentToolType,
    default: AiAgentToolType.CUSTOM,
  })
  type: AiAgentToolType;

  @Column({
    type: 'simple-enum',
    enum: AiAgentToolStatus,
    default: AiAgentToolStatus.ACTIVE,
  })
  status: AiAgentToolStatus;

  // Flat tool columns used by the orchestration service.
  @Column({ type: 'simple-json', default: '{}', name: 'configuration' })
  configuration: Record<string, any>;

  @Column({ type: 'boolean', default: true, name: 'enabled' })
  enabled: boolean;

  @Column({ type: 'int', default: 0, name: 'usage_count' })
  usageCount: number;

  @Column({ type: Date, nullable: true, name: 'last_used_at' })
  lastUsedAt: Date;

  @Column({ type: 'simple-json' })
  schema: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, {
        type: string;
        description: string;
        enum?: string[];
        required?: boolean;
        default?: unknown;
        items?: Record<string, unknown>;
      }>;
      required: string[];
    };
    returns: {
      type: string;
      description: string;
      schema?: Record<string, unknown>;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  implementation: {
    runtime: 'node' | 'python' | 'wasm' | 'native';
    code?: string;
    entryPoint?: string;
    dependencies?: Record<string, string>;
    environmentVariables?: Record<string, string>;
    endpoint?: string;
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    headers?: Record<string, string>;
    authentication?: {
      type: 'none' | 'bearer' | 'api_key' | 'oauth' | 'basic';
      config: Record<string, unknown>;
    };
    timeoutMs: number;
    retries: number;
    cacheConfig?: { enabled: boolean; ttlSeconds: number; keyTemplate: string };
  };

  @Column({ type: 'simple-json', default: '{}' })
  permissions: {
    requiredRoles: string[];
    requiredScopes: string[];
    allowedOrganizations: string[];
    rateLimit: { requests: number; windowMs: number };
    costPerCall: number;
    currency: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  validation: {
    inputSchema: Record<string, unknown>;
    outputSchema: Record<string, unknown>;
    preHooks: Array<{ name: string; code: string }>;
    postHooks: Array<{ name: string; code: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: {
    enabled: boolean;
    logInputs: boolean;
    logOutputs: boolean;
    sampleRate: number;
    alertOnError: boolean;
    alertOnLatency: { thresholdMs: number; enabled: boolean };
    alertOnCost: { threshold: number; enabled: boolean };
  };

  @Column({ type: 'simple-json', default: '{}' })
  analytics: {
    totalCalls: number;
    successfulCalls: number;
    failedCalls: number;
    averageLatencyMs: number;
    totalCost: number;
    lastCalledAt: string | null;
    callTrend: Array<{ date: string; count: number }>;
    errorBreakdown: Record<string, number>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      createdAt: string;
      createdBy: string;
      isActive: boolean;
    }>;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}