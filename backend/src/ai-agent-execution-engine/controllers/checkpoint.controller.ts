import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';

import { CheckpointService } from '../services/checkpoint.service';

@ApiTags('AI Execution Checkpoints')
@ApiBearerAuth()
@Controller('api/v1/execution-checkpoints')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CheckpointController {
  constructor(
    private readonly checkpointService: CheckpointService,
  ) {}

  // ============================================================================
  // CHECKPOINT CRUD ENDPOINTS
  // ============================================================================

  @Post('executions/:id/checkpoints')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Create a checkpoint for an execution' })
  @ApiResponse({ status: 201, description: 'Checkpoint created' })
  async createCheckpoint(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Body() body: {
      state: Record<string, any>;
      description?: string;
      tags?: Record<string, string>;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.checkpointService.createCheckpoint(
      executionId,
      organizationId,
      body.state,
      body.description,
      body.tags,
    );
  }

  @Get('executions/:id/checkpoints')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'List all checkpoints for an execution' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listCheckpoints(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @OrganizationContext() organizationId: string,
  ) {
    return this.checkpointService.listCheckpoints(executionId, organizationId, limit);
  }

  @Get('checkpoints/:id')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get a specific checkpoint by ID' })
  @ApiResponse({ status: 200, description: 'Checkpoint found' })
  @ApiResponse({ status: 404, description: 'Checkpoint not found' })
  async getCheckpoint(
    @Param('id', ParseUUIDPipe) checkpointId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.checkpointService.getCheckpoint(checkpointId, organizationId);
  }

  @Put('checkpoints/:id')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Update checkpoint metadata' })
  @ApiResponse({ status: 200, description: 'Checkpoint updated' })
  async updateCheckpoint(
    @Param('id', ParseUUIDPipe) checkpointId: string,
    @Body() body: {
      description?: string;
      tags?: Record<string, string>;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.checkpointService.updateCheckpoint(checkpointId, organizationId, body);
  }

  @Delete('checkpoints/:id')
  @Roles('admin', 'owner', 'developer', 'operator')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a checkpoint' })
  async deleteCheckpoint(
    @Param('id', ParseUUIDPipe) checkpointId: string,
    @OrganizationContext() organizationId: string,
  ) {
    await this.checkpointService.deleteCheckpoint(checkpointId, organizationId);
  }

  // ============================================================================
  // CHECKPOINT RESTORE ENDPOINTS
  // ============================================================================

  @Post('executions/:id/resume-with-checkpoint')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Resume execution from a checkpoint' })
  @ApiResponse({ status: 200, description: 'Execution resumed' })
  async resumeFromCheckpoint(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Body() body: { checkpointId: string },
    @OrganizationContext() organizationId: string,
  ) {
    return this.checkpointService.restoreFromCheckpoint(
      executionId,
      organizationId,
      body.checkpointId,
    );
  }

  // ============================================================================
  // CHECKPOINT VALIDATION ENDPOINTS
  // ============================================================================

  @Get('checkpoints/:id/validate')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Validate checkpoint integrity' })
  @ApiResponse({ status: 200, description: 'Validation result' })
  async validateCheckpoint(
    @Param('id', ParseUUIDPipe) checkpointId: string,
    @OrganizationContext() organizationId: string,
  ) {
    return this.checkpointService.validateCheckpoint(checkpointId, organizationId);
  }

  // ============================================================================
  // CHECKPOINT MIGRATION ENDPOINTS
  // ============================================================================

  @Post('executions/:id/migrate-checkpoint')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Migrate checkpoint to new version' })
  @ApiResponse({ status: 200, description: 'Checkpoint migrated' })
  async migrateCheckpoint(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Body() body: {
      fromVersion: string;
      toVersion: string;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.checkpointService.migrateCheckpoint(
      executionId,
      organizationId,
      body.fromVersion,
      body.toVersion,
    );
  }

  // ============================================================================
  // CHECKPOINT CLEANUP ENDPOINTS
  // ============================================================================

  @Delete('executions/:id/checkpoints/cleanup')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Clean up old checkpoints' })
  @ApiQuery({ name: 'keepCount', required: false, type: Number })
  @ApiQuery({ name: 'olderThanDays', required: false, type: Number })
  async cleanupCheckpoints(
    @Param('id', ParseUUIDPipe) executionId: string,
    @Query('keepCount', new DefaultValuePipe(5), ParseIntPipe) keepCount: number,
    @Query('olderThanDays', new DefaultValuePipe(30), ParseIntPipe) olderThanDays: number,
    @OrganizationContext() organizationId: string,
  ) {
    return this.checkpointService.cleanupCheckpoints(
      executionId,
      organizationId,
      keepCount,
      olderThanDays,
    );
  }

  // ============================================================================
  // CHECKPOINT COPY ENDPOINTS
  // ============================================================================

  @Post('checkpoints/:id/copy')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Copy checkpoint to new execution' })
  @ApiResponse({ status: 201, description: 'Checkpoint copied' })
  async copyCheckpoint(
    @Param('id', ParseUUIDPipe) checkpointId: string,
    @Body() body: { targetExecutionId: string },
    @OrganizationContext() organizationId: string,
  ) {
    return this.checkpointService.copyCheckpoint(
      checkpointId,
      organizationId,
      body.targetExecutionId,
    );
  }

  // ============================================================================
  // CHECKPOINT EXPORT ENDPOINTS
  // ============================================================================

  @Get('checkpoints/:id/export')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Export checkpoint state' })
  @ApiQuery({ name: 'format', required: false, enum: ['json', 'encrypted', 'compressed'] })
  async exportCheckpoint(
    @Param('id', ParseUUIDPipe) checkpointId: string,
    @Query('format', new DefaultValuePipe('json')) format: 'json' | 'encrypted' | 'compressed',
    @OrganizationContext() organizationId: string,
  ) {
    return this.checkpointService.exportCheckpoint(checkpointId, organizationId, format);
  }

  @Post('checkpoints/import')
  @Roles('admin', 'owner', 'developer', 'operator')
  @ApiOperation({ summary: 'Import checkpoint state' })
  @ApiResponse({ status: 201, description: 'Checkpoint imported' })
  async importCheckpoint(
    @Body() body: {
      executionId: string;
      state: Record<string, any>;
      format?: 'json' | 'encrypted';
      encryptionKey?: string;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.checkpointService.importCheckpoint(
      body.executionId,
      organizationId,
      body.state,
      body.format,
      body.encryptionKey,
    );
  }
}