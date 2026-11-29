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
import { WEBHOOK_EVENT_TOPICS } from './entities/webhook-endpoint.entity';
import { WebhooksService } from './webhooks.service';

@Controller('api/v1/private/webhooks')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Get('summary')
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.FINANCE_VIEWER,
  )
  getSummary(@Req() req: any) {
    return this.webhooksService.getSummary(req.user.organization_id);
  }

  @Get('topics')
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.FINANCE_VIEWER,
  )
  getTopics() {
    return { topics: WEBHOOK_EVENT_TOPICS };
  }

  @Get('endpoints')
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
  )
  listEndpoints(@Req() req: any) {
    return this.webhooksService.listEndpoints(req.user.organization_id);
  }

  @Post('endpoints')
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
  )
  createEndpoint(@Req() req: any, @Body() body: any) {
    return this.webhooksService.createEndpoint(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Patch('endpoints/:id')
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
  )
  updateEndpoint(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.webhooksService.updateEndpoint(
      req.user.organization_id,
      id,
      body,
      req.user.id,
    );
  }

  @Post('endpoints/:id/rotate-secret')
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
  )
  rotateSecret(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.webhooksService.rotateSecret(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }

  @Post('endpoints/:id/test')
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
  )
  sendTestPing(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.webhooksService.sendTestPing(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }

  @Delete('endpoints/:id')
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
  )
  deleteEndpoint(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.webhooksService.deleteEndpoint(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }

  @Get('deliveries')
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
  )
  listDeliveries(
    @Req() req: any,
    @Query('endpoint_id') endpointId?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.webhooksService.listDeliveries(req.user.organization_id, {
      endpoint_id: endpointId,
      status,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('deliveries/replay-dead-letters')
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
  )
  replayDeadLetters(@Req() req: any) {
    return this.webhooksService.replayDeadLetters(
      req.user.organization_id,
      req.user.id,
    );
  }

  @Post('deliveries/:id/retry')
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
  )
  retryDelivery(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.webhooksService.retryDelivery(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }
}
