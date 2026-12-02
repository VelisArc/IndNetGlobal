import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  ParseUUIDPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { BusinessRulesEngineService } from './business-rules-engine.service';
import { Rule, RuleTriggerType, RuleActionType } from './entities/rule.entity';
import { RuleStatus } from './entities/rule.entity';

@Controller('api/v1/business-rules')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BusinessRulesController {
  constructor(private readonly rules: BusinessRulesEngineService) {}

  // --------------------------------------------------------------
  // Rules
  // --------------------------------------------------------------
  @Get()
  listRules(@Req() req: any) {
    return this.rules.listRules(req.user.organization_id);
  }

  @Post()
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  createRule(@Req() req: any, @Body() body: Partial<Rule>) {
    return this.rules.createRule(req.user.organization_id, {
      name: body.name,
      description: body.description,
      status: body.status,
      trigger_type: body.trigger_type as RuleTriggerType,
      trigger_config: body.trigger_config,
      conditions: body.conditions,
      actions: body.actions,
      priority: body.priority,
      is_active: body.is_active,
    });
  }

  @Get(':id')
  getRule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.rules.getRule(req.user.organization_id, id);
  }

  @Put(':id')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  updateRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<Rule>,
  ) {
    return this.rules.updateRule(req.user.organization_id, id, body);
  }

  @Delete(':id')
  @Roles(Role.ORG_ADMIN)
  deleteRule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.rules.deleteRule(req.user.organization_id, id);
  }

  @Post(':id/status')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  setStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: RuleStatus },
  ) {
    return this.rules.setRuleStatus(req.user.organization_id, id, body.status);
  }

  @Post(':id/execute')
  @Roles(Role.ORG_ADMIN, Role.OPERATIONS_MANAGER)
  executeRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { trigger_data?: Record<string, any> },
  ) {
    return this.rules.executeRule(req.user.organization_id, id, body.trigger_data || {});
  }

  // --------------------------------------------------------------
  // Executions
  // --------------------------------------------------------------
  @Get('executions')
  listExecutions(
    @Req() req: any,
    @Query() query: { rule_id?: string; limit?: string },
  ) {
    return this.rules.listExecutions(
      req.user.organization_id,
      query.rule_id,
      query.limit ? parseInt(query.limit, 10) : 50,
    );
  }

  @Get('executions/:id')
  getExecution(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.rules.getExecution(req.user.organization_id, id);
  }
}
