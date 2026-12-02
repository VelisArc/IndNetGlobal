import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { WhitelabelService } from './services/whitelabel.service';

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.VIEWER,
];

@Controller('api/v1/private/whitelabel')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WhitelabelController {
  constructor(private readonly whitelabelService: WhitelabelService) {}

  @Get('domains')
  @Roles(...READ_ROLES)
  listDomains(@Req() req: any) {
    return this.whitelabelService.listDomains(req.user.organization_id);
  }

  @Post('domains')
  @Roles(...WRITE_ROLES)
  addDomain(@Req() req: any, @Body() body: any) {
    return this.whitelabelService.addDomain(req.user.organization_id, req.user.id, body);
  }

  @Get('domains/:id')
  @Roles(...READ_ROLES)
  getDomain(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.whitelabelService.getDomain(req.user.organization_id, id);
  }

  @Post('domains/:id/verify')
  @Roles(...WRITE_ROLES)
  verifyDomain(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.whitelabelService.verifyDomain(req.user.organization_id, id, req.user.id);
  }

  @Post('domains/:id/activate')
  @Roles(...WRITE_ROLES)
  activateDomain(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.whitelabelService.activateDomain(req.user.organization_id, id, req.user.id);
  }

  @Delete('domains/:id')
  @Roles(...WRITE_ROLES)
  deleteDomain(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.whitelabelService.deleteDomain(req.user.organization_id, req.user.id, id);
  }

  @Patch('domains/:id/branding')
  @Roles(...WRITE_ROLES)
  updateBranding(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.whitelabelService.updateBranding(req.user.organization_id, id, req.user.id, body);
  }

  @Get('email-config')
  @Roles(...READ_ROLES)
  getEmailConfig(@Req() req: any) {
    return this.whitelabelService.getEmailConfig(req.user.organization_id);
  }

  @Post('email-config')
  @Roles(...WRITE_ROLES)
  setEmailConfig(@Req() req: any, @Body() body: any) {
    return this.whitelabelService.setEmailConfig(req.user.organization_id, req.user.id, body);
  }
}
