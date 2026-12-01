import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Query,
  UseGuards,
  BadRequestException,
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { MasterDataManagementService } from './master-data-management.service';
import { parsePagination, requireFields, requireString, requireUuid } from '../utils/validation.util';

@Controller('api/v1/private/mdm')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class MasterDataManagementController {
  constructor(private readonly mdm: MasterDataManagementService) {}

  private orgId(req: any): string {
    return req.user.organization_id;
  }

  private actorId(req: any): string {
    return req.user.id;
  }

  /* ------------------------------------------------- Golden records */
  @Post('golden-records')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async upsertGoldenRecord(@Body() body: any, @Req() req: any) {
    requireFields(body, ['domain', 'golden_key', 'attributes']);
    return this.mdm.upsertGoldenRecord({
      organization_id: this.orgId(req),
      domain: body.domain,
      golden_key: requireString(body.golden_key, 'golden_key', { required: true }),
      source_system: body.source_system,
      source_id: body.source_id,
      attributes: body.attributes,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('golden-records')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listGoldenRecords(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query);
    return this.mdm.listGoldenRecords({
      organization_id: this.orgId(req),
      domain: query.domain,
      status: query.status,
      q: query.q,
      page,
      limit,
    });
  }

  @Get('golden-records/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async getGoldenRecord(@Param('id') id: string, @Req() req: any) {
    requireUuid(id, 'id');
    return this.mdm.getGoldenRecord(id, this.orgId(req));
  }

  @Post('golden-records/:id/retire')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async retireGoldenRecord(@Param('id') id: string, @Req() req: any) {
    requireUuid(id, 'id');
    await this.mdm.retireGoldenRecord(id, this.orgId(req), this.actorId(req));
    return { success: true };
  }

  @Post('golden-records/match')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async findMatches(@Body() body: any, @Req() req: any) {
    requireFields(body, ['domain', 'attributes']);
    return this.mdm.findCandidateMatches({
      organization_id: this.orgId(req),
      domain: body.domain,
      attributes: body.attributes,
    });
  }

  /* ------------------------------------------------- Match rules */
  @Post('match-rules')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async createMatchRule(@Body() body: any, @Req() req: any) {
    requireFields(body, ['domain', 'name', 'match_fields']);
    if (!Array.isArray(body.match_fields) || body.match_fields.length === 0) {
      throw new BadRequestException('match_fields must be a non-empty array');
    }
    return this.mdm.createMatchRule({
      organization_id: this.orgId(req),
      domain: body.domain,
      name: requireString(body.name, 'name', { required: true }),
      match_fields: body.match_fields,
      algorithm: body.algorithm,
      threshold: body.threshold,
      blocking_keys: body.blocking_keys,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('match-rules')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.SYSTEM_ADMIN)
  async listMatchRules(@Req() req: any) {
    return this.mdm.listMatchRules(this.orgId(req));
  }

  /* ------------------------------------------------- Survivorship */
  @Post('survivorship-rules')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async createSurvivorshipRule(@Body() body: any, @Req() req: any) {
    requireFields(body, ['domain', 'field']);
    return this.mdm.createSurvivorshipRule({
      organization_id: this.orgId(req),
      domain: body.domain,
      field: requireString(body.field, 'field', { required: true }),
      strategy: body.strategy,
      priority: body.priority,
      preferred_sources: body.preferred_sources,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('survivorship-rules')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.SYSTEM_ADMIN)
  async listSurvivorshipRules(@Req() req: any) {
    return this.mdm.listSurvivorshipRules(this.orgId(req));
  }

  /* ------------------------------------------------- Quality */
  @Get('quality')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async listQuality(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query);
    return this.mdm.listQualityScores({
      organization_id: this.orgId(req),
      domain: query.domain,
      entity_id: query.entity_id,
      dimension: query.dimension,
      page,
      limit,
    });
  }

  /* ------------------------------------------------- Merge proposals */
  @Post('merge-proposals')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async proposeMerge(@Body() body: any, @Req() req: any) {
    requireFields(body, ['domain', 'source_golden_id', 'target_golden_id', 'proposed_attributes']);
    return this.mdm.proposeMerge({
      organization_id: this.orgId(req),
      domain: body.domain,
      source_golden_id: body.source_golden_id,
      target_golden_id: body.target_golden_id,
      proposed_attributes: body.proposed_attributes,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('merge-proposals')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async listMergeProposals(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query);
    return this.mdm.listMergeProposals({
      organization_id: this.orgId(req),
      domain: query.domain,
      status: query.status,
      page,
      limit,
    });
  }

  @Post('merge-proposals/:id/decide')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async decideMerge(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    requireUuid(id, 'id');
    requireFields(body, ['decision']);
    if (!['approve', 'reject'].includes(body.decision)) {
      throw new BadRequestException('decision must be "approve" or "reject"');
    }
    return this.mdm.decideMerge({
      organization_id: this.orgId(req),
      merge_id: id,
      decision: body.decision,
      actor_user_id: this.actorId(req),
      note: body.note,
    });
  }
}
