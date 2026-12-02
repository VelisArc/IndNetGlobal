import {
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
import { ClmService } from './clm.service';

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

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

const APPROVER_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.APPROVER,
];

/**
 * Contract lifecycle management: templates, agreements, amendments,
 * approvals, obligations and the renewal calendar.
 */
@Controller('api/v1/private/clm')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ClmController {
  constructor(private readonly clm: ClmService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.clm.summary(req.user.organization_id);
  }

  @Get('calendar')
  @Roles(...READ_ROLES)
  calendar(@Req() req: any, @Query() query: any) {
    return this.clm.calendar(req.user.organization_id, query);
  }

  @Post('sweep')
  @Roles(...WRITE_ROLES)
  sweep(@Req() req: any) {
    return this.clm.sweep(req.user.organization_id);
  }

  // ---- templates ---------------------------------------------------------

  @Get('templates')
  @Roles(...READ_ROLES)
  listTemplates(@Req() req: any, @Query() query: any) {
    return this.clm.listTemplates(req.user.organization_id, query);
  }

  @Post('templates')
  @Roles(...WRITE_ROLES)
  createTemplate(@Req() req: any, @Body() body: any) {
    return this.clm.createTemplate(req.user, body);
  }

  @Patch('templates/:id')
  @Roles(...WRITE_ROLES)
  updateTemplate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.clm.updateTemplate(req.user, id, body);
  }

  @Post('templates/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveTemplate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.clm.archiveTemplate(req.user, id);
  }

  // ---- agreements --------------------------------------------------------

  @Get('agreements')
  @Roles(...READ_ROLES)
  listAgreements(@Req() req: any, @Query() query: any) {
    return this.clm.listAgreements(req.user.organization_id, query);
  }

  @Get('agreements/:id')
  @Roles(...READ_ROLES)
  getAgreement(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.clm.getAgreement(req.user.organization_id, id);
  }

  @Post('agreements')
  @Roles(...WRITE_ROLES)
  createAgreement(@Req() req: any, @Body() body: any) {
    return this.clm.createAgreement(req.user, body);
  }

  @Patch('agreements/:id')
  @Roles(...WRITE_ROLES)
  updateAgreement(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.clm.updateAgreement(req.user, id, body);
  }

  @Post('agreements/:id/status')
  @Roles(...WRITE_ROLES)
  transition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.clm.transitionAgreement(req.user, id, body);
  }

  @Post('agreements/:id/amendments')
  @Roles(...WRITE_ROLES)
  amend(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.clm.amendAgreement(req.user, id, body);
  }

  @Post('agreements/:id/approvals/:stepId')
  @Roles(...APPROVER_ROLES)
  decideApproval(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('stepId', ParseUUIDPipe) stepId: string,
    @Body() body: any,
  ) {
    return this.clm.decideApproval(req.user, stepId, body);
  }

  // ---- obligations -------------------------------------------------------

  @Get('obligations')
  @Roles(...READ_ROLES)
  listObligations(@Req() req: any, @Query() query: any) {
    return this.clm.listObligations(req.user.organization_id, query);
  }

  @Post('obligations')
  @Roles(...WRITE_ROLES)
  createObligation(@Req() req: any, @Body() body: any) {
    return this.clm.createObligation(req.user, body);
  }

  @Patch('obligations/:id')
  @Roles(...WRITE_ROLES)
  updateObligation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.clm.updateObligation(req.user, id, body);
  }
}
