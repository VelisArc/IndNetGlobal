import {
  BadRequestException,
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
import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { DataGovernanceService } from './data-governance.service';
import { GOVERNANCE_DOMAINS, isDomainKey } from './governance-domains';

const GOVERNANCE_DOMAIN_KEYS = GOVERNANCE_DOMAINS.map((domain) => domain.domain);

/** Roles allowed to view governance telemetry. */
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

/** Roles allowed to change rules, run scans or execute merges. */
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/data-governance')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DataGovernanceController {
  constructor(private readonly service: DataGovernanceService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summarize(req.user.organization_id);
  }

  @Get('domains')
  @Roles(...READ_ROLES)
  domains(@Req() req: any) {
    return this.service.listDomains(req.user.organization_id);
  }

  @Get('rules')
  @Roles(...READ_ROLES)
  rules(@Req() req: any, @Query('domain') domain?: string) {
    if (!isDomainKey(domain)) {
      throw new BadRequestException(
        `domain is required and must be one of: ${GOVERNANCE_DOMAIN_KEYS.join(', ')}`,
      );
    }
    return this.service.listRules(req.user.organization_id, domain);
  }

  @Post('rules')
  @Roles(...WRITE_ROLES)
  createRule(@Req() req: any, @Body() body: any) {
    return this.service.createRule(req.user, body);
  }

  @Patch('rules/:id')
  @Roles(...WRITE_ROLES)
  updateRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.setRuleActive(req.user, id, body?.is_active);
  }

  @Delete('rules/:id')
  @Roles(...WRITE_ROLES)
  deleteRule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteRule(req.user, id);
  }

  @Get('assessments')
  @Roles(...READ_ROLES)
  assessments(
    @Req() req: any,
    @Query('domain') domain: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listAssessments(req.user.organization_id, domain, Number(limit) || 20);
  }

  @Post('assessments')
  @Roles(...WRITE_ROLES)
  runAssessment(@Req() req: any, @Body() body: any) {
    return this.service.runAssessment(req.user, body?.domain ?? 'product');
  }

  @Get('duplicates')
  @Roles(...READ_ROLES)
  duplicates(
    @Req() req: any,
    @Query('domain') domain: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listCandidates(req.user.organization_id, domain, Number(limit) || 50);
  }

  @Post('duplicates/detect')
  @Roles(...WRITE_ROLES)
  detect(@Req() req: any, @Body() body: any) {
    return this.service.detectDuplicates(
      req.user,
      body?.domain ?? 'product',
      Number(body?.threshold) || 0.8,
    );
  }

  @Post('duplicates/:id/resolve')
  @Roles(...WRITE_ROLES)
  resolve(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    if (body?.decision !== 'confirm' && body?.decision !== 'dismiss') {
      throw new BadRequestException('decision must be "confirm" or "dismiss"');
    }
    return this.service.resolveCandidate(req.user, id, body.decision);
  }

  @Post('merges')
  @Roles(...WRITE_ROLES)
  merge(@Req() req: any, @Body() body: any) {
    return this.service.mergeRecords(req.user, body);
  }

  @Get('merges')
  @Roles(...READ_ROLES)
  merges(@Req() req: any, @Query('domain') domain?: string) {
    return this.service.listMerges(req.user.organization_id, domain);
  }
}