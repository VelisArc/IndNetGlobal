import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  Delete,
  NotFoundException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../auth/dto/login.dto';
import { AiProcessMiningService, type ProcessMiningAnalysisRequest, type ProcessMiningEvent } from '../services/ai-process-mining.service';
import { AiService } from '../ai.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
  Role.OPERATIONS_MANAGER,
  Role.PROCESS_OWNER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.OPERATIONS_MANAGER,
  Role.PROCESS_OWNER,
];

@Controller('api/v1/private/ai/process-mining')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AiProcessMiningController {
  constructor(
    private readonly processMiningService: AiProcessMiningService,
    private readonly aiService: AiService,
  ) {}

  // ========================================
  // Event Recording
  // ========================================

  @Post('events')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  async recordEvent(@Req() req: any, @Body() event: ProcessMiningEvent) {
    event.organization_id = req.user.organization_id;
    const recorded = await this.processMiningService.recordEvent(event);
    return recorded;
  }

  @Post('events/batch')
  @Roles(...WRITE_ROLES)
  async recordBatchEvents(@Req() req: any, @Body() body: { events: ProcessMiningEvent[] }) {
    const events = (body.events || []).map(e => ({
      ...e,
      organization_id: req.user.organization_id,
    }));
    const recorded = await this.processMiningService.recordBatchEvents(events);
    return { recorded: recorded.length };
  }

  // ========================================
  // Pattern Discovery
  // ========================================

  @Post('patterns/discover')
  @Roles(...WRITE_ROLES)
  async discoverPatterns(
    @Req() req: any,
    @Body() body: {
      startDate?: string;
      endDate?: string;
      process_types?: string[];
      min_support?: number;
      min_confidence?: number;
    },
  ) {
    const result = await this.processMiningService.discoverPatterns(req.user.organization_id, {
      organizationId: req.user.organization_id,
      startDate: body.startDate,
      endDate: body.endDate,
      processTypes: body.process_types,
      minSupport: body.min_support ?? 0.1,
      minConfidence: body.min_confidence ?? 0.6,
    });
    return result;
  }

  @Get('patterns')
  @Roles(...READ_ROLES)
  async listPatterns(
    @Req() req: any,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    const where: any = { organization_id: req.user.organization_id };
    if (type) where.pattern_type = type;
    if (status) where.status = status;

    const patterns = await this.processMiningService['patternRepo'].find({
      where,
      order: { frequency: 'DESC' },
      take: limit ? Number(limit) : 50,
    });

    return patterns;
  }

  // ========================================
  // Insight Generation
  // ========================================

  @Post('insights/generate')
  @Roles(...WRITE_ROLES)
  async generateInsights(
    @Req() req: any,
    @Body() body: { insight_type?: 'bottleneck' | 'efficiency' | 'risk' | 'compliance' },
  ) {
    const insightType = body.insight_type || 'efficiency';
    const insights = await this.processMiningService.generateInsights(
      req.user.organization_id,
      insightType,
    );
    return insights;
  }

  @Get('insights')
  @Roles(...READ_ROLES)
  async listInsights(
    @Req() req: any,
    @Query('type') type?: string,
    @Query('severity') severity?: string,
    @Query('resolved') resolved?: string,
    @Query('limit') limit?: string,
  ) {
    const where: any = { organization_id: req.user.organization_id };
    if (type) where.insight_type = type;
    if (severity) where.severity = severity;
    if (resolved === 'true') where.resolved = true;
    if (resolved === 'false') where.resolved = false;

    const insights = await this.processMiningService['insightRepo'].find({
      where,
      order: { severity: 'DESC', impact_score: 'DESC' },
      take: limit ? Number(limit) : 50,
      relations: ['pattern'],
    });

    return insights;
  }

  @Post('insights/:id/resolve')
  @Roles(...WRITE_ROLES)
  async resolveInsight(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { notes?: string },
  ) {
    const insight = await this.processMiningService['insightRepo'].findOne({
      where: { id, organization_id: req.user.organization_id },
    });
    if (!insight) throw new NotFoundException('Insight not found');

    insight.resolved = true;
    insight.resolved_at = new Date();
    insight.resolution_notes = body.notes;
    insight.resolvedById = req.user.id;

    return this.processMiningService['insightRepo'].save(insight);
  }

  // ========================================
  // Timeline & Analysis
  // ========================================

  @Get('timeline/:caseId')
  @Roles(...READ_ROLES)
  async getProcessTimeline(
    @Req() req: any,
    @Param('caseId') caseId: string,
  ) {
    return this.processMiningService.getProcessTimeline(req.user.organization_id, caseId);
  }

  @Get('performance')
  @Roles(...READ_ROLES)
  async getPerformanceMetrics(
    @Req() req: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.processMiningService.getPerformanceMetrics(
      req.user.organization_id,
      startDate,
      endDate,
    );
  }

  @Get('events')
  @Roles(...READ_ROLES)
  async listEvents(
    @Req() req: any,
    @Query('caseId') caseId?: string,
    @Query('type') type?: string,
    @Query('limit') limit?: string,
  ) {
    const where: any = { organization_id: req.user.organization_id };
    if (caseId) where.case_id = caseId;
    if (type) where.event_type = type;

    const events = await this.processMiningService['eventRepo'].find({
      where,
      order: { start_time: 'DESC' },
      take: limit ? Number(limit) : 100,
    });

    return events;
  }

  // ========================================
  // AI-Powered Analysis
  // ========================================

  @Post('analyze')
  @Roles(...READ_ROLES)
  async analyzeProcess(
    @Req() req: any,
    @Body() body: {
      analysis_type: 'bottleneck' | 'efficiency' | 'risk' | 'optimization' | 'compliance';
      scope?: 'current' | 'historical' | 'all';
      parameters?: Record<string, any>;
    },
  ) {
    return this.aiService.executeTool(
      req.user.organization_id,
      req.user.id,
      'analyze_process',
      {
        analysis_type: body.analysis_type,
        scope: body.scope || 'current',
        parameters: body.parameters || {},
        organization_id: req.user.organization_id,
      },
    );
  }

  @Post('predict-delay')
  @Roles(...WRITE_ROLES)
  async predictDelay(
    @Req() req: any,
    @Body() body: {
      predicted_activities: string[];
      current_status: string;
      context?: Record<string, any>;
    },
  ) {
    return this.aiService.executeTool(
      req.user.organization_id,
      req.user.id,
      'predict_delay',
      {
        predicted_activities: body.predicted_activities,
        current_status: body.current_status,
        context: body.context || {},
      },
    );
  }

  @Post('optimize-workflow')
  @Roles(...WRITE_ROLES)
  async optimizeWorkflow(
    @Req() req: any,
    @Body() body: {
      workflow_definition: Record<string, any>;
      constraints?: Record<string, any>;
      objectives?: string[];
    },
  ) {
    return this.aiService.executeTool(
      req.user.organization_id,
      req.user.id,
      'optimize_workflow',
      {
        workflow_definition: body.workflow_definition,
        constraints: body.constraints || {},
        objectives: body.objectives || ['efficiency', 'cost_savings'],
      },
    );
  }

  // ========================================
  // Data Management
  // ========================================

  @Delete('events')
  @Roles(...WRITE_ROLES)
  async clearEvents(
    @Req() req: any,
    @Query('before') before?: string,
  ) {
    const beforeDate = before ? new Date(before) : undefined;
    return this.processMiningService.clearEvents(req.user.organization_id, beforeDate);
  }
}
