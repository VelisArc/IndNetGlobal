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
import { MdmService } from './mdm.service';
import {
  CreateMdmDomainDto,
  UpdateMdmDomainDto,
  CreateMdmRecordDto,
  UpdateMdmRecordDto,
  CreateMdmGoldenRecordDto,
  UpdateMdmGoldenRecordDto,
  CreateMdmDuplicateGroupDto,
  UpdateMdmDuplicateGroupDto,
  CreateMdmSurvivorshipRuleDto,
  UpdateMdmSurvivorshipRuleDto,
} from './dto';

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

const READ_ROLES = [
  ...WRITE_ROLES,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

@Controller('api/v1/private/mdm')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class MdmController {
  constructor(private readonly service: MdmService) {}

  private actor(req: any) {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  // ------------------------------------------------------------- domains

  @Get('domains')
  @Roles(...READ_ROLES)
  listDomains(@Req() req: any, @Query() query: any) {
    return this.service.listDomains(this.actor(req), query || {});
  }

  @Post('domains')
  @Roles(...WRITE_ROLES)
  createDomain(@Req() req: any, @Body() dto: CreateMdmDomainDto) {
    return this.service.createDomain(this.actor(req), dto);
  }

  @Patch('domains/:id')
  @Roles(...WRITE_ROLES)
  updateDomain(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMdmDomainDto,
  ) {
    return this.service.updateDomain(this.actor(req), id, dto);
  }

  @Delete('domains/:id')
  @Roles(...WRITE_ROLES)
  deleteDomain(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteDomain(this.actor(req), id);
  }

  // ------------------------------------------------------------- records

  @Get('domains/:domainId/records')
  @Roles(...READ_ROLES)
  listRecords(
    @Req() req: any,
    @Param('domainId', ParseUUIDPipe) domainId: string,
    @Query() query: any,
  ) {
    return this.service.listRecords(this.actor(req), domainId, query || {});
  }

  @Post('domains/:domainId/records')
  @Roles(...WRITE_ROLES)
  createRecord(
    @Req() req: any,
    @Param('domainId', ParseUUIDPipe) domainId: string,
    @Body() dto: CreateMdmRecordDto,
  ) {
    return this.service.createRecord(this.actor(req), domainId, dto);
  }

  @Patch('records/:id')
  @Roles(...WRITE_ROLES)
  updateRecord(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMdmRecordDto,
  ) {
    return this.service.updateRecord(this.actor(req), id, dto);
  }

  // ------------------------------------------------------------- duplicate detection

  @Post('domains/:domainId/detect-duplicates')
  @Roles(...WRITE_ROLES)
  detectDuplicates(
    @Req() req: any,
    @Param('domainId', ParseUUIDPipe) domainId: string,
    @Query('threshold') threshold?: string,
  ) {
    return this.service.detectDuplicates(
      this.actor(req),
      domainId,
      threshold ? parseInt(threshold, 10) : 70,
    );
  }

  // ------------------------------------------------------------- golden records

  @Get('domains/:domainId/golden')
  @Roles(...READ_ROLES)
  listGoldenRecords(
    @Req() req: any,
    @Param('domainId', ParseUUIDPipe) domainId: string,
    @Query() query: any,
  ) {
    return this.service.listGoldenRecords(this.actor(req), domainId, query || {});
  }

  @Post('domains/:domainId/golden')
  @Roles(...WRITE_ROLES)
  createGoldenRecord(
    @Req() req: any,
    @Param('domainId', ParseUUIDPipe) domainId: string,
    @Body() dto: CreateMdmGoldenRecordDto,
  ) {
    return this.service.createGoldenRecord(this.actor(req), domainId, dto);
  }

  @Post('duplicate-groups/:groupId/merge')
  @Roles(...WRITE_ROLES)
  mergeDuplicateGroup(
    @Req() req: any,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() body: { strategy?: string; preferred_source_table?: string },
  ) {
    return this.service.mergeDuplicateGroup(
      this.actor(req),
      groupId,
      body?.strategy || 'richest',
      body?.preferred_source_table ?? null,
    );
  }

  // ------------------------------------------------------------- survivorship rules

  @Get('domains/:domainId/survivorship-rules')
  @Roles(...READ_ROLES)
  listSurvivorshipRules(
    @Req() req: any,
    @Param('domainId', ParseUUIDPipe) domainId: string,
  ) {
    return this.service.listSurvivorshipRules(this.actor(req), domainId);
  }

  @Post('domains/:domainId/survivorship-rules')
  @Roles(...WRITE_ROLES)
  createSurvivorshipRule(
    @Req() req: any,
    @Param('domainId', ParseUUIDPipe) domainId: string,
    @Body() dto: CreateMdmSurvivorshipRuleDto,
  ) {
    return this.service.createSurvivorshipRule(this.actor(req), domainId, dto);
  }

  // ------------------------------------------------------------- summary

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(this.actor(req));
  }

  // ------------------------------------------------------------- flat aggregates (frontend contract)

  @Get('records')
  @Roles(...READ_ROLES)
  listAllRecords(@Req() req: any, @Query() query: any) {
    return this.service.listAllRecords(this.actor(req), query || {});
  }

  @Post('records')
  @Roles(...WRITE_ROLES)
  createRecordFlat(@Req() req: any, @Body() dto: any) {
    return this.service.createRecordFlat(this.actor(req), dto);
  }

  @Get('golden')
  @Roles(...READ_ROLES)
  listAllGolden(@Req() req: any, @Query() query: any) {
    return this.service.listAllGoldenRecords(this.actor(req), query || {});
  }

  @Get('duplicate-groups')
  @Roles(...READ_ROLES)
  listAllDuplicateGroups(@Req() req: any, @Query() query: any) {
    return this.service.listAllDuplicateGroups(this.actor(req), query || {});
  }

  @Get('survivorship-rules')
  @Roles(...READ_ROLES)
  listAllSurvivorshipRules(@Req() req: any, @Query() query: any) {
    return this.service.listAllSurvivorshipRules(this.actor(req), query || {});
  }
}
