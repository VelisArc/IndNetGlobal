import { Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../../audit/audit.service';

export interface WorkflowNode {
  id: string;
  type:
    | 'trigger'
    | 'action'
    | 'condition'
    | 'delay'
    | 'approval'
    | 'webhook'
    | 'script'
    | 'notification';
  name: string;
  description?: string;
  config: Record<string, unknown>;
  position: { x: number; y: number };
  inputs: Array<{ name: string; type: string; required?: boolean }>;
  outputs: Array<{ name: string; type: string }>;
}

export interface WorkflowEdge {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  sourceOutput?: string;
  targetInput?: string;
  condition?: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  orgId: string;
  description?: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  isActive: boolean;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface WorkflowExecution {
  id: string;
  workflowId: string;
  orgId: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  triggerData: Record<string, unknown>;
  nodeResults: Record<string, unknown>;
  currentNodeId?: string;
  startedAt: Date;
  completedAt?: Date;
  errorMessage?: string;
}

@Injectable()
export class WorkflowBuilderService {
  private readonly logger = new Logger(WorkflowBuilderService.name);

  constructor(private readonly auditService: AuditService) {}

  async createWorkflow(orgId: string, definition: Partial<WorkflowDefinition>): Promise<WorkflowDefinition> {
    this.logger.log(`Creating workflow for org ${orgId}`);

    return {
      id: crypto.randomUUID(),
      name: definition.name || 'Untitled Workflow',
      orgId,
      description: definition.description,
      nodes: definition.nodes || [],
      edges: definition.edges || [],
      isActive: definition.isActive ?? false,
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: definition.createdBy || 'system',
    };
  }

  async getWorkflow(workflowId: string, orgId: string): Promise<WorkflowDefinition | null> {
    this.logger.log(`Getting workflow ${workflowId}`);
    return null;
  }

  async listWorkflows(orgId: string): Promise<WorkflowDefinition[]> {
    this.logger.log(`Listing workflows for org ${orgId}`);
    return [];
  }

  async updateWorkflow(
    workflowId: string,
    orgId: string,
    updates: Partial<WorkflowDefinition>,
  ): Promise<WorkflowDefinition> {
    this.logger.log(`Updating workflow ${workflowId}`);
    return {
      id: workflowId,
      name: updates.name || 'Untitled Workflow',
      orgId,
      nodes: updates.nodes || [],
      edges: updates.edges || [],
      isActive: updates.isActive ?? false,
      version: (updates.version ?? 0) + 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: updates.createdBy || 'system',
    };
  }

  async deleteWorkflow(workflowId: string, orgId: string): Promise<void> {
    this.logger.log(`Deleting workflow ${workflowId}`);
  }

  async executeWorkflow(
    workflowId: string,
    orgId: string,
    triggerData: Record<string, unknown>,
  ): Promise<WorkflowExecution> {
    this.logger.log(`Executing workflow ${workflowId}`);

    return {
      id: crypto.randomUUID(),
      workflowId,
      orgId,
      status: 'completed',
      triggerData,
      nodeResults: {},
      startedAt: new Date(),
      completedAt: new Date(),
    };
  }

  async getExecution(executionId: string): Promise<WorkflowExecution | null> {
    return null;
  }

  async listExecutions(orgId: string, workflowId?: string): Promise<WorkflowExecution[]> {
    return [];
  }

  async cancelExecution(executionId: string): Promise<void> {
    this.logger.log(`Cancelling execution ${executionId}`);
  }

  async validateWorkflow(definition: Partial<WorkflowDefinition>): Promise<{
    valid: boolean;
    errors: string[];
  }> {
    const errors: string[] = [];

    if (!definition.name) {
      errors.push('Workflow name is required');
    }

    if (!definition.nodes || definition.nodes.length === 0) {
      errors.push('Workflow must have at least one node');
    }

    const triggerNodes = definition.nodes?.filter((n) => n.type === 'trigger') ?? [];
    if (triggerNodes.length === 0) {
      errors.push('Workflow must have at least one trigger node');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  async getAvailableNodeTypes(): Promise<Array<{
    type: string;
    name: string;
    category: string;
    description: string;
    configSchema: Record<string, unknown>;
  }>> {
    return [
      {
        type: 'trigger',
        name: 'Schedule Trigger',
        category: 'trigger',
        description: 'Trigger workflow on a schedule',
        configSchema: {
          type: 'object',
          properties: {
            cron: { type: 'string', description: 'Cron expression' },
            timezone: { type: 'string', description: 'Timezone' },
          },
        },
      },
      {
        type: 'trigger',
        name: 'Webhook Trigger',
        category: 'trigger',
        description: 'Trigger workflow via webhook',
        configSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Webhook path' },
            secret: { type: 'string', description: 'Webhook secret' },
          },
        },
      },
      {
        type: 'action',
        name: 'Send Notification',
        category: 'action',
        description: 'Send a notification to users',
        configSchema: {
          type: 'object',
          properties: {
            recipients: { type: 'array', description: 'Notification recipients' },
            message: { type: 'string', description: 'Notification message' },
            channel: { type: 'string', description: 'Delivery channel' },
          },
        },
      },
      {
        type: 'action',
        name: 'Create Record',
        category: 'action',
        description: 'Create a database record',
        configSchema: {
          type: 'object',
          properties: {
            entity: { type: 'string', description: 'Entity type' },
            data: { type: 'object', description: 'Record data' },
          },
        },
      },
      {
        type: 'condition',
        name: 'If Condition',
        category: 'condition',
        description: 'Conditional branching',
        configSchema: {
          type: 'object',
          properties: {
            condition: { type: 'string', description: 'Condition expression' },
          },
        },
      },
      {
        type: 'approval',
        name: 'Approval Step',
        category: 'approval',
        description: 'Wait for user approval',
        configSchema: {
          type: 'object',
          properties: {
            approvers: { type: 'array', description: 'Approver user IDs' },
            timeoutHours: { type: 'number', description: 'Timeout in hours' },
          },
        },
      },
      {
        type: 'webhook',
        name: 'Outbound Webhook',
        category: 'action',
        description: 'Send data to external webhook',
        configSchema: {
          type: 'object',
          properties: {
            url: { type: 'string', description: 'Webhook URL' },
            method: { type: 'string', description: 'HTTP method' },
            headers: { type: 'object', description: 'Request headers' },
            payload: { type: 'object', description: 'Payload template' },
          },
        },
      },
    ];
  }
}