import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';

import { AutonomousProcurementService } from '../services/autonomous-procurement.service';
import { AutonomousProcurementPolicy, ProcurementPolicyStatus, ProcurementAutomationLevel } from '../entities/autonomous-procurement-policy.entity';
import { AutonomousProcurementExecution, AutonomousExecutionStatus, ExecutionTriggerType } from '../entities/autonomous-procurement-execution.entity';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Autonomous Procurement')
@ApiBearerAuth()
@Controller(['api/v1/private/autonomous-procurement', 'autonomous-procurement'])
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AutonomousProcurementController {
  constructor(private readonly service: AutonomousProcurementService) {}

  // Policy Management
  @Post('policies')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_admin')
  @ApiOperation({ summary: 'Create a new autonomous procurement policy' })
  @ApiResponse({ status: 201, type: AutonomousProcurementPolicy })
  async createPolicy(
    @Body() policyData: Partial<AutonomousProcurementPolicy>,
    @CurrentUser() user: User,
  ): Promise<AutonomousProcurementPolicy> {
    return this.service.createPolicy({
      ...policyData,
      createdById: user.id,
    });
  }

  @Get('policies')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_admin', 'procurement_analyst')
  @ApiOperation({ summary: 'List autonomous procurement policies' })
  @ApiResponse({ status: 200, type: [AutonomousProcurementPolicy] })
  async listPolicies(
    @CurrentUser() user: User,
    @Query('status') status?: ProcurementPolicyStatus,
    @Query('automationLevel') automationLevel?: ProcurementAutomationLevel,
  ): Promise<AutonomousProcurementPolicy[]> {
    return this.service.listPolicies(user.organizationId, { status, automationLevel });
  }

  @Get('policies/:id')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_admin', 'procurement_analyst')
  @ApiOperation({ summary: 'Get autonomous procurement policy by ID' })
  @ApiResponse({ status: 200, type: AutonomousProcurementPolicy })
  async getPolicy(@Param('id') id: string): Promise<AutonomousProcurementPolicy> {
    return this.service.getPolicy(id);
  }

  @Put('policies/:id')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_admin')
  @ApiOperation({ summary: 'Update autonomous procurement policy' })
  @ApiResponse({ status: 200, type: AutonomousProcurementPolicy })
  async updatePolicy(
    @Param('id') id: string,
    @Body() policyData: Partial<AutonomousProcurementPolicy>,
  ): Promise<AutonomousProcurementPolicy> {
    return this.service.updatePolicy(id, policyData);
  }

  @Delete('policies/:id')
  @Roles('admin', 'autonomous_procurement_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete autonomous procurement policy' })
  async deletePolicy(@Param('id') id: string): Promise<void> {
    await this.service.updatePolicy(id, { status: ProcurementPolicyStatus.ARCHIVED });
  }

  @Post('policies/:id/activate')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_admin')
  @ApiOperation({ summary: 'Activate autonomous procurement policy' })
  async activatePolicy(@Param('id') id: string, @CurrentUser() user: User): Promise<AutonomousProcurementPolicy> {
    const policy = await this.service.updatePolicy(id, { 
      status: ProcurementPolicyStatus.ACTIVE,
      approvedById: user.id,
      approvedAt: new Date(),
    });
    return policy;
  }

  @Post('policies/:id/pause')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_admin')
  @ApiOperation({ summary: 'Pause autonomous procurement policy' })
  async pausePolicy(@Param('id') id: string): Promise<AutonomousProcurementPolicy> {
    return this.service.updatePolicy(id, { status: ProcurementPolicyStatus.PAUSED });
  }

  // Execution Management
  @Post('executions')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_admin', 'procurement_operator')
  @ApiOperation({ summary: 'Manually trigger autonomous procurement execution' })
  @ApiResponse({ status: 201, type: AutonomousProcurementExecution })
  async triggerExecution(
    @Body() body: { policyId: string; triggerType?: ExecutionTriggerType },
    @CurrentUser() user: User,
  ): Promise<AutonomousProcurementExecution> {
    return this.service.executePolicy(body.policyId, body.triggerType || ExecutionTriggerType.USER_INITIATED);
  }

  @Get('executions')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_admin', 'procurement_analyst', 'procurement_operator')
  @ApiOperation({ summary: 'List autonomous procurement executions' })
  @ApiResponse({ status: 200, type: [AutonomousProcurementExecution] })
  async listExecutions(
    @CurrentUser() user: User,
    @Query('policyId') policyId?: string,
    @Query('status') status?: AutonomousExecutionStatus,
    @Query('triggerType') triggerType?: ExecutionTriggerType,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ): Promise<AutonomousProcurementExecution[]> {
    return this.service.listExecutions({
      organizationId: user.organizationId,
      policyId,
      status,
      triggerType,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
      offset,
      limit,
    });
  }

  @Get('executions/:id')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_admin', 'procurement_analyst', 'procurement_operator')
  @ApiOperation({ summary: 'Get autonomous procurement execution by ID' })
  @ApiResponse({ status: 200, type: AutonomousProcurementExecution })
  async getExecution(@Param('id') id: string): Promise<AutonomousProcurementExecution> {
    return this.service.getExecution(id);
  }

  @Post('executions/:id/approve')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_approver')
  @ApiOperation({ summary: 'Approve autonomous procurement execution' })
  @ApiResponse({ status: 200, type: AutonomousProcurementExecution })
  async approveExecution(
    @Param('id') id: string,
    @Body() body: { comment?: string },
    @CurrentUser() user: User,
  ): Promise<AutonomousProcurementExecution> {
    return this.service.approveExecution(id, user.id, body.comment);
  }

  @Post('executions/:id/reject')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_approver')
  @ApiOperation({ summary: 'Reject autonomous procurement execution' })
  @ApiResponse({ status: 200, type: AutonomousProcurementExecution })
  async rejectExecution(
    @Param('id') id: string,
    @Body() body: { comment: string },
    @CurrentUser() user: User,
  ): Promise<AutonomousProcurementExecution> {
    return this.service.rejectExecution(id, user.id, body.comment);
  }

  @Post('executions/:id/retry')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_admin', 'procurement_operator')
  @ApiOperation({ summary: 'Retry failed autonomous procurement execution' })
  @ApiResponse({ status: 200, type: AutonomousProcurementExecution })
  async retryExecution(@Param('id') id: string): Promise<AutonomousProcurementExecution> {
    return this.service.retryExecution(id);
  }

  // Analytics & Reporting
  @Get('analytics/performance')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_admin', 'procurement_analyst')
  @ApiOperation({ summary: 'Get autonomous procurement performance metrics' })
  @ApiResponse({ status: 200 })
  async getPerformanceMetrics(
    @CurrentUser() user: User,
    @Query('dateFrom') dateFrom: string,
    @Query('dateTo') dateTo: string,
  ): Promise<any> {
    return this.service.getPerformanceMetrics(
      user.organizationId,
      new Date(dateFrom),
      new Date(dateTo),
    );
  }

  @Get('analytics/dashboard')
  @Roles('admin', 'procurement_manager', 'autonomous_procurement_admin', 'procurement_analyst')
  @ApiOperation({ summary: 'Get autonomous procurement dashboard data' })
  @ApiResponse({ status: 200 })
  async getDashboard(@CurrentUser() user: User): Promise<any> {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    
    const metrics = await this.service.getPerformanceMetrics(user.organizationId, thirtyDaysAgo, now);
    const policies = await this.service.listPolicies(user.organizationId, { status: ProcurementPolicyStatus.ACTIVE });
    const recentExecutions = await this.service.listExecutions({
      organizationId: user.organizationId,
      limit: 10,
    });

    return {
      metrics,
      activePolicies: policies.length,
      recentExecutions,
      policyHealth: policies.map(p => ({
        id: p.id,
        name: p.name,
        automationLevel: p.automationLevel,
        lastExecutedAt: p.lastExecutedAt,
        successRate: p.executionCount > 0 ? (p.successfulExecutions / p.executionCount) * 100 : 0,
        executionCount: p.executionCount,
      })),
    };
  }
}