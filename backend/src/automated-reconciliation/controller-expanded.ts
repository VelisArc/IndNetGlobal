import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  UseGuards,
  Req,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AutomatedReconciliationService } from './automated-reconciliation.service';
import { ReconciliationEngineService } from './services/reconciliation-engine.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const adminRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.APPROVER,
];

@Controller('api/v1/private/reconciliation')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AutomatedReconciliationExpandedController {
  constructor(
    private readonly reconciliation: AutomatedReconciliationService,
    private readonly engine: ReconciliationEngineService,
  ) {}

  // ============================================================
  // JOB MANAGEMENT
  // ============================================================

  @Post('jobs')
  @Roles(...adminRoles)
  async createJob(
    @Req() req: any,
    @Body() body: {
      name: string;
      description?: string;
      source_system: string;
      target_system: string;
      schedule?: string;
    },
  ) {
    return this.engine.createReconciliationJob({
      ...body,
      created_by: req.user.id,
    });
  }

  @Get('jobs')
  @Roles(...adminRoles)
  async listJobs(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.engine.listJobs(req.user.organization_id, {
      status,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Get('jobs/:id')
  @Roles(...adminRoles)
  async getJob(@Param('id', ParseUUIDPipe) id: string) {
    return this.engine.getJob(id);
  }

  @Delete('jobs/:id')
  @Roles(...adminRoles)
  async deleteJob(@Param('id', ParseUUIDPipe) id: string) {
    await this.engine.deleteJob(id);
    return { deleted: true };
  }

  // ============================================================
  // RULE MANAGEMENT
  // ============================================================

  @Post('jobs/:jobId/rules')
  @Roles(...adminRoles)
  async createRule(
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Body() body: {
      name: string;
      source_field: string;
      target_field: string;
      match_condition: string;
      action: 'match' | 'create' | 'update' | 'skip';
      confidence_threshold?: number;
    },
  ) {
    return this.engine.createReconciliationRule({
      job_id: jobId,
      ...body,
    });
  }

  @Get('jobs/:jobId/rules')
  @Roles(...adminRoles)
  async listRules(@Param('jobId', ParseUUIDPipe) jobId: string) {
    return this.engine.listRulesForJob(jobId);
  }

  @Patch('rules/:id')
  @Roles(...adminRoles)
  async updateRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<any>,
  ) {
    return this.engine.updateRule(id, body);
  }

  @Delete('rules/:id')
  @Roles(...adminRoles)
  async deleteRule(@Param('id', ParseUUIDPipe) id: string) {
    await this.engine.deleteRule(id);
    return { deleted: true };
  }

  // ============================================================
  // RECONCILIATION EXECUTION
  // ============================================================

  @Post('jobs/:id/execute')
  @Roles(...adminRoles)
  async executeReconciliation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { dryRun?: boolean; batchSize?: number; parallel?: number } = {},
  ) {
    return this.engine.executeReconciliation(id, body);
  }

  // ============================================================
  // RESULTS & REPORTING
  // ============================================================

  @Get('jobs/:id/results')
  @Roles(...adminRoles)
  async listResults(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.engine.listResults(id, {
      status,
      limit: limit ? parseInt(limit, 10) : 100,
    });
  }

  @Get('jobs/:id/results/:resultId')
  @Roles(...adminRoles)
  async getResult(@Param('resultId', ParseUUIDPipe) resultId: string) {
    return this.engine.getResult(resultId);
  }

  @Get('jobs/:id/validate')
  @Roles(...adminRoles)
  async validateJob(@Param('id', ParseUUIDPipe) id: string) {
    return this.engine.validateJobConfiguration(id);
  }

  @Get('jobs/:id/report')
  @Roles(...adminRoles)
  async generateReport(@Param('id', ParseUUIDPipe) id: string) {
    return this.engine.generateReconciliationReport(id);
  }
}