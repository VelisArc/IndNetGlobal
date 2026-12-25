import { Body, CanActivate, Controller, ExecutionContext, ForbiddenException, Get, Header, Injectable, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { parseBoundedInt } from '../utils/validation.util';
import { DocumentHoldService } from './document-hold.service';
import { DocumentEvidenceService } from './document-evidence.service';

@Injectable()
class InteractiveHoldGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    if (context.switchToHttp().getRequest().apiKeyContext) {
      throw new ForbiddenException('Legal holds require an interactive user session');
    }
    return true;
  }
}

@Controller('api/v1/private/document-holds')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard, InteractiveHoldGuard)
@Roles(Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN)
export class DocumentHoldController {
  constructor(private readonly holds: DocumentHoldService, private readonly evidence: DocumentEvidenceService) {}
  @Get() list(@Req() req: any, @Query('page') page: string) {
    return this.holds.list(req.user.organization_id, parseBoundedInt(page, 1, 1, 100000));
  }
  @Get('documents/:id') history(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.holds.history(req.user.organization_id, id);
  }
  @Get('documents/:id/evidence') @Header('Cache-Control', 'private, no-store')
  evidenceExport(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.evidence.export(req.user.organization_id, req.user.id, id);
  }
  @Post('documents/:id') place(@Req() req: any, @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { client_request_id: string; reason: string }) {
    return this.holds.place(req.user.organization_id, req.user.id, id, body.client_request_id, body.reason);
  }
  @Post(':id/release') release(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: { reason: string }) {
    return this.holds.release(req.user.organization_id, req.user.id, id, body.reason);
  }
}
