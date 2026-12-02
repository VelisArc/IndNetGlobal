import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  Req,
  UseGuards,
  Query,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { WebhookReliabilityService } from './webhook-reliability.service';

const ADMIN_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

const READ_ROLES = [
  ...ADMIN_ROLES,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

@Controller('api/v1/private/webhook-reliability')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WebhookReliabilityController {
  constructor(private readonly webhook: WebhookReliabilityService) {}

  @Post('attempts')
  @Roles(...ADMIN_ROLES)
  recordAttempt(@Req() req: any, @Body() body: any) {
    return this.webhook.recordAttempt({
      organization_id: req.user.organization_id,
      endpoint_url: body.endpoint_url,
      event_type: body.event_type,
      payload: body.payload,
      max_attempts: body.max_attempts,
    });
  }

  @Post('attempts/:id/sent')
  @Roles(...ADMIN_ROLES)
  markSent(
    @Param('id') id: string,
    @Body() body: { status: number; body?: string },
  ) {
    return this.webhook.markSent(id, body.status, body.body ?? '');
  }

  @Post('attempts/:id/failed')
  @Roles(...ADMIN_ROLES)
  markFailed(
    @Param('id') id: string,
    @Body() body: { error?: string; status?: number },
  ) {
    return this.webhook.markFailed(id, body.error, body.status);
  }

  @Get('retries/due')
  @Roles(...ADMIN_ROLES)
  listDueRetries(@Query('limit') limit?: string) {
    return this.webhook.listDueRetries(limit ? parseInt(limit, 10) : 100);
  }

  @Get('dead-letters')
  @Roles(...READ_ROLES)
  listDeadLetters(@Req() req: any) {
    return this.webhook.listDeadLetters(req.user.organization_id);
  }

  @Post('dead-letters/:id/replay')
  @Roles(...ADMIN_ROLES)
  replay(@Req() req: any, @Param('id') id: string) {
    return this.webhook.replayDeadLetter(id, req.user.organization_id);
  }

  @Post('dead-letters/:id/discard')
  @Roles(...ADMIN_ROLES)
  discard(@Req() req: any, @Param('id') id: string) {
    return this.webhook.discardDeadLetter(id, req.user.organization_id);
  }

  @Get('circuits')
  @Roles(...READ_ROLES)
  listCircuits() {
    return this.webhook.listCircuits();
  }

  @Get('circuits/:endpoint')
  @Roles(...READ_ROLES)
  getCircuit(@Param('endpoint') endpoint: string) {
    return this.webhook.getCircuit(decodeURIComponent(endpoint));
  }
}
