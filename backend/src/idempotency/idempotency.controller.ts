import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { AuditService } from '../audit/audit.service';
import { IdempotencyService } from './idempotency.service';
import {
  IDEMPOTENCY_STATUSES,
  IdempotencyStatus,
} from './entities/idempotency-receipt.entity';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const ADMIN_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

/**
 * Introspection over the platform's idempotency receipts.
 *
 * The layer itself is invisible to the client: it only adds a header and a
 * replay. These endpoints make it visible to an operator, who can see which
 * keys were used, how often they were replayed and which ones are stuck.
 */
@ApiTags('Idempotency')
@Controller('api/v1/private/idempotency')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class IdempotencyController {
  constructor(
    private readonly idempotency: IdempotencyService,
    private readonly auditService: AuditService,
  ) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Idempotency traffic summary for the workspace' })
  @ApiResponse({ status: 200, description: 'Summary of idempotency receipts' })
  summary(@Req() req: any) {
    return this.idempotency.summary(req.user.organization_id);
  }

  @Get('receipts')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List idempotency receipts' })
  list(@Req() req: any, @Query() query: any) {
    const page = Math.max(1, Number(query?.page ?? 1) || 1);
    const limit = Math.min(Math.max(1, Number(query?.limit ?? 50) || 50), 200);

    return this.idempotency.list(req.user.organization_id, {
      status: query?.status as IdempotencyStatus | undefined,
      idempotency_key: query?.idempotency_key,
      method: query?.method,
      q: query?.q,
      page,
      limit,
    });
  }

  @Get('receipts/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Read one idempotency receipt' })
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.idempotency.get(req.user.organization_id, id);
  }

  @Delete('receipts/:id')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Delete an idempotency receipt' })
  async remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    const receipt = await this.idempotency.get(req.user.organization_id, id);
    await this.idempotency.remove(req.user.organization_id, id);

    await this.auditService.log({
      organization_id: req.user.organization_id,
      actor_user_id: req.user.id,
      action: 'idempotency.receipt_deleted',
      resource_type: 'idempotency_receipt',
      resource_id: receipt.id,
      metadata: { idempotency_key: receipt.idempotency_key },
    });

    return {
      deleted: true,
      id: receipt.id,
      idempotency_key: receipt.idempotency_key,
      status: receipt.status,
    };
  }

  @Get('statuses')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'The receipt states this platform understands' })
  statuses() {
    return { statuses: IDEMPOTENCY_STATUSES };
  }
}
