import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { AutomationService } from './automation.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/automation')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AutomationController {
  constructor(private readonly automationService: AutomationService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.automationService.getSummary(req.user.organization_id);
  }

  @Get('events')
  @Roles(...READ_ROLES)
  events() {
    return this.automationService.listEventCatalog();
  }

  @Get('templates')
  @Roles(...READ_ROLES)
  templates() {
    return this.automationService.listTemplates();
  }

  @Post('templates/:key/install')
  @Roles(...WRITE_ROLES)
  installTemplate(@Req() req: any, @Param('key') key: string) {
    return this.automationService.installTemplate(req.user, key);
  }

  @Get('runs')
  @Roles(...READ_ROLES)
  runs(
    @Req() req: any,
    @Query('rule_id') ruleId?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.automationService.listRuns(req.user.organization_id, {
      rule_id: ruleId,
      status,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('rules')
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('q') q?: string,
    @Query('is_active') isActive?: string,
    @Query('trigger_event') triggerEvent?: string,
  ) {
    return this.automationService.listRules(req.user.organization_id, {
      q,
      is_active:
        isActive === undefined ? undefined : isActive === 'true',
      trigger_event: triggerEvent,
    });
  }

  @Post('rules')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.automationService.createRule(req.user, body);
  }

  @Get('rules/:id')
  @Roles(...READ_ROLES)
  detail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.automationService.getRuleDetail(req.user.organization_id, id);
  }

  @Patch('rules/:id')
  @Roles(...WRITE_ROLES)
  update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.automationService.updateRule(req.user, id, body);
  }

  @Delete('rules/:id')
  @Roles(...WRITE_ROLES)
  remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.automationService.deleteRule(req.user, id);
  }

  @Post('rules/:id/toggle')
  @Roles(...WRITE_ROLES)
  toggle(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { is_active: boolean },
  ) {
    return this.automationService.setRuleActive(
      req.user,
      id,
      Boolean(body?.is_active),
    );
  }

  /**
   * Execute a rule against a supplied payload. With `dry_run` the engine
   * evaluates conditions and reports the rendered actions without touching
   * notifications, tasks or webhooks.
   */
  @Post('rules/:id/run')
  @Roles(...WRITE_ROLES)
  run(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { data?: Record<string, any>; dry_run?: boolean },
  ) {
    return this.automationService.runRuleManually(req.user, id, body || {});
  }

  @Post('checks/run')
  @Roles(...WRITE_ROLES)
  runChecks() {
    return this.automationService.runScheduledChecks();
  }
}