import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';

import { AgentLifecycleService } from '../services/agent-lifecycle.service';

export interface LifecycleStateResponse {
  status: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  pausedAt?: Date;
  resumedAt?: Date;
  cancelledAt?: Date;
  failedAt?: Date;
  lastUpdated: Date;
  checkpointAvailable: boolean;
  checkpoint?: any;
  metadata: Record<string, any>;
}

@ApiTags('AI Agent Lifecycle')
@ApiBearerAuth()
@Controller('api/v1/agent-lifecycle')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AgentLifecycleController {
  constructor(
    private readonly agentLifecycleService: AgentLifecycleService,
  ) {}

  // ============================================================================
  // PAUSE & RESUME OPERATIONS
  // ============================================================================

  @Post('executions/:id/pause')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Pause an execution (suspend, not cancel)' })
  @ApiResponse({ status: 200, description: 'Execution paused' })
  async pauseExecution(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Body() body: { reason?: string },
    @OrganizationContext() organizationId: string,
  ) {
    return this.agentLifecycleService.pauseExecution(
      executionId,
      organizationId,
      body.reason,
    );
  }

  @Post('executions/:id/resume')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Resume a paused execution' })
  @ApiResponse({ status: 200, description: 'Execution resumed' })
  async resumeExecution(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Body() body: { resumeFromCheckpoint?: boolean },
    @OrganizationContext() organizationId: string,
  ) {
    return this.agentLifecycleService.resumeExecution(
      executionId,
      organizationId,
      body.resumeFromCheckpoint || false,
    );
  }

  // ============================================================================
  // TERMINATION OPERATIONS
  // ============================================================================

  @Post('executions/:id/terminate')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Terminate execution with graceful shutdown' })
  @ApiResponse({ status: 200, description: 'Execution terminated' })
  async terminateExecution(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Body() body: {
      force?: boolean;
      reason?: string;
      drainWorkers?: boolean;
    },
    @Req() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    return this.agentLifecycleService.terminateExecution(
      executionId,
      organizationId,
      req.user.id,
      body,
    );
  }

  // ============================================================================
  // SCALING OPERATIONS
  // ============================================================================

  @Put('executions/:id/scale')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Scale execution resources' })
  @ApiResponse({ status: 200, description: 'Execution scaled' })
  async scaleExecution(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Body() body: {
      cpu?: string;
      memory?: string;
      storage?: string;
      gpu?: number;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.agentLifecycleService.scaleExecution(
      executionId,
      organizationId,
      body,
    );
  }

  @Post('executions/:id/workers/attach')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Attach workers to execution' })
  @ApiResponse({ status: 200, description: 'Workers attached' })
  async attachWorkers(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Body() body: { workerIds: string[] },
    @OrganizationContext() organizationId: string,
  ) {
    return this.agentLifecycleService.attachWorkers(
      executionId,
      organizationId,
      body.workerIds,
    );
  }

  // ============================================================================
  // LIFECYCLE STATE OPERATIONS
  // ============================================================================

  @Get('executions/:id/lifecycle')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get execution lifecycle state' })
  @ApiResponse({ status: 200, description: 'Lifecycle state retrieved' })
  async getLifecycleState(
    @Param('id', ParseUUIDPipe) executionId: string,
    @OrganizationContext() organizationId: string,
  ): Promise<LifecycleStateResponse> {
    return this.agentLifecycleService.getLifecycleState(executionId, organizationId);
  }

  // ============================================================================
  // BULK OPERATIONS
  // ============================================================================

  @Post('executions/bulk-pause')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Bulk pause executions' })
  @ApiResponse({ status: 200, description: 'Executions paused' })
  async bulkPause(
    @Body() body: {
      executionIds: string[];
      reason?: string;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.agentLifecycleService.bulkPause(
      body.executionIds,
      organizationId,
      body.reason,
    );
  }

  @Post('executions/bulk-resume')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Bulk resume executions' })
  @ApiResponse({ status: 200, description: 'Executions resumed' })
  async bulkResume(
    @Body() body: {
      executionIds: string[];
      resumeFromCheckpoint?: boolean;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.agentLifecycleService.bulkResume(
      body.executionIds,
      organizationId,
      { resumeFromCheckpoint: body.resumeFromCheckpoint || false },
    );
  }

  @Post('executions/bulk-update')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Bulk update execution statuses' })
  @ApiResponse({ status: 200, description: 'Executions updated' })
  async bulkUpdateStatus(
    @Body() body: {
      updates: Array<{
        executionId: string;
        status: 'paused' | 'resumed' | 'terminated';
        reason?: string;
        resumeFromCheckpoint?: boolean;
        resources?: { cpu?: string; memory?: string; gpu?: number };
      }>;
    },
    @Req() req: any,
    @OrganizationContext() organizationId: string,
  ) {
    const results = {
      paused: [] as string[],
      resumed: [] as string[],
      terminated: [] as string[],
      failed: [] as Array<{ id: string; error: string }>,
    };

    for (const update of body.updates) {
      try {
        switch (update.status) {
          case 'paused':
            await this.agentLifecycleService.pauseExecution(
              update.executionId,
              organizationId,
              update.reason,
            );
            results.paused.push(update.executionId);
            break;

          case 'resumed':
            await this.agentLifecycleService.resumeExecution(
              update.executionId,
              organizationId,
              update.resumeFromCheckpoint || false,
            );
            results.resumed.push(update.executionId);
            break;

          case 'terminated':
            await this.agentLifecycleService.terminateExecution(
              update.executionId,
              organizationId,
              req.user.id,
              { reason: update.reason },
            );
            results.terminated.push(update.executionId);
            break;
        }
      } catch (error) {
        results.failed.push({
          id: update.executionId,
          error: (error as Error).message,
        });
      }
    }

    return results;
  }

  // ============================================================================
  // LIFECYCLE HOOKS MANAGEMENT
  // ============================================================================

  @Post('executions/:id/hooks')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Register a lifecycle hook' })
  @ApiResponse({ status: 201, description: 'Hook registered' })
  registerLifecycleHook(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Body() body: {
      event: 'onStart' | 'onPause' | 'onResume' | 'onTerminate' | 'onComplete';
      callbackUrl: string;
      headers?: Record<string, string>;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return {
      hookId: `${executionId}:${body.event}:${Date.now()}`,
      executionId,
      event: body.event,
      callbackUrl: body.callbackUrl,
      createdAt: new Date(),
      organizationId,
    };
  }

  @Delete('executions/:id/hooks/:hookId')
  @Roles('admin', 'owner', 'developer', 'operator')
  @HttpCode(200)
  @ApiOperation({ summary: 'Unregister a lifecycle hook' })
  async unregisterLifecycleHook(
    @Param('executionId', ParseUUIDPipe) executionId: string,
    @Param('hookId') hookId: string,
    @OrganizationContext() organizationId: string,
  ) {
    const removed = this.agentLifecycleService.unregisterLifecycleHook(hookId);
    return { removed, hookId, executionId, organizationId };
  }
}