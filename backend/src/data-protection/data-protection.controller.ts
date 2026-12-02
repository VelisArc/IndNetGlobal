import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { DataProtectionService } from './data-protection.service';
import type { MaskPayloadDto, PolicyDto } from './data-protection.service';

const READ_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.FINANCE_VIEWER, Role.APPROVER, Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.PLATFORM_FINANCE,
];
const REVEAL_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.PLATFORM_FINANCE,
];

@ApiTags('Data Protection')
@ApiBearerAuth()
@Controller('api/v1/private/data-protection')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DataProtectionController {
  constructor(private readonly service: DataProtectionService) {}

  @Get('stats')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Data protection dashboard statistics' })
  stats(@Req() req: any) {
    return this.service.getStats(req.user.organization_id);
  }

  @Post('policies')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a field masking policy' })
  createPolicy(@Req() req: any, @Body() dto: PolicyDto) {
    return this.service.createPolicy(req.user.organization_id, dto, req.user.id);
  }

  @Get('policies')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List masking policies' })
  listPolicies(@Req() req: any) {
    return this.service.listPolicies(req.user.organization_id);
  }

  @Post('policies/:id/enabled')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Enable or disable a masking policy' })
  setEnabled(@Req() req: any, @Param('id') id: string, @Body() body: { enabled: boolean }) {
    return this.service.setPolicyEnabled(req.user.organization_id, id, body.enabled === true, req.user.id);
  }

  @Post('mask')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Mask or tokenise selected fields of a payload' })
  mask(@Req() req: any, @Body() dto: MaskPayloadDto) {
    return this.service.maskPayload(req.user.organization_id, dto, req.user.id);
  }

  @Post('detokenize')
  @Roles(...REVEAL_ROLES)
  @ApiOperation({ summary: 'Reveal a single tokenised value (audited)' })
  detokenize(@Req() req: any, @Body() body: { token: string }) {
    return this.service.detokenize(req.user.organization_id, body.token, req.user.id);
  }

  @Get('runs')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List masking runs' })
  runs(@Req() req: any) {
    return this.service.listRuns(req.user.organization_id);
  }

  @Get('events')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List protection events' })
  events(@Req() req: any) {
    return this.service.getEvents(req.user.organization_id);
  }
}
