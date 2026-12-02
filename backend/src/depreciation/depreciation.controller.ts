// @ts-nocheck
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { DepreciationService } from './depreciation.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

/** Capitalising, revaluing and posting are finance-and-admin operations. */
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.FINANCE_VIEWER,
];

const PERIOD_RE = /^\d{4}-\d{2}$/;

@Controller('api/v1/private/fixed-assets')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DepreciationController {
  constructor(private readonly service: DepreciationService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summarize(req.user.organization_id);
  }

  @Get('register')
  @Roles(...READ_ROLES)
  register(@Req() req: any) {
    return this.service.register(req.user.organization_id);
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.createAsset(req.user, body);
  }

  @Patch(':id')
  @Roles(...WRITE_ROLES)
  update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateAsset(req.user, id, body);
  }

  @Post(':id/transfer')
  @Roles(...WRITE_ROLES)
  transfer(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.transferAsset(req.user, id, body);
  }

  @Post(':id/impair')
  @Roles(...WRITE_ROLES)
  impair(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.impairAsset(req.user, id, body);
  }

  @Post(':id/dispose')
  @Roles(...WRITE_ROLES)
  dispose(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.disposeAsset(req.user, id, body);
  }

  @Get(':id/movements')
  @Roles(...READ_ROLES)
  movements(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.movements(req.user.organization_id, id);
  }

  @Get('runs')
  @Roles(...READ_ROLES)
  runs(@Req() req: any, @Query('status') status?: string) {
    return this.service.listRuns(req.user.organization_id, status);
  }

  @Post('runs')
  @Roles(...WRITE_ROLES)
  run(@Req() req: any, @Body() body: any) {
    const period = String(body?.period ?? '');
    if (!PERIOD_RE.test(period)) {
      throw new BadRequestException('period is required and must be formatted as YYYY-MM');
    }
    return this.service.runPeriod(req.user, period);
  }

  @Post('runs/:id/post')
  @Roles(...WRITE_ROLES)
  postRun(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.postRun(req.user, id);
  }

  @Post('runs/:id/reverse')
  @Roles(...WRITE_ROLES)
  reverseRun(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.reverseRun(req.user, id);
  }

  @Get('runs/:id/entries')
  @Roles(...READ_ROLES)
  entries(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listEntries(req.user.organization_id, id);
  }
}