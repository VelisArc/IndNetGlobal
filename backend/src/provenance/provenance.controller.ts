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

import { ProvenanceService } from './provenance.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.PRODUCT_DESIGNER,
  Role.APPROVER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.PRODUCT_DESIGNER,
];

/** Tenant-scoped provenance ledger administration. */
@Controller('api/v1/private/provenance')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ProvenanceController {
  constructor(private readonly provenance: ProvenanceService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.provenance.summary(req.user.organization_id);
  }

  @Get('assets')
  @Roles(...READ_ROLES)
  listAssets(@Req() req: any, @Query() query: any) {
    return this.provenance.listAssets(req.user.organization_id, query);
  }

  @Post('assets')
  @Roles(...WRITE_ROLES)
  registerAsset(@Req() req: any, @Body() body: any) {
    return this.provenance.registerAsset(req.user, body);
  }

  @Get('assets/:id')
  @Roles(...READ_ROLES)
  getAsset(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.provenance.getAsset(req.user.organization_id, id);
  }

  @Get('assets/:id/events')
  @Roles(...READ_ROLES)
  listEvents(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: any,
  ) {
    return this.provenance.listEvents(req.user.organization_id, id, query);
  }

  @Post('assets/:id/events')
  @Roles(...WRITE_ROLES)
  appendEvent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.provenance.appendEvent(req.user, id, body);
  }

  @Post('assets/:id/verify')
  @Roles(...READ_ROLES)
  verifyChain(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.provenance.verifyChain(req.user.organization_id, id, req.user);
  }

  @Get('assets/:id/trace')
  @Roles(...READ_ROLES)
  trace(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('depth') depth?: string,
    @Query('direction') direction?: 'both' | 'forward' | 'backward',
  ) {
    return this.provenance.trace(
      req.user.organization_id,
      id,
      depth === undefined ? 3 : Number(depth),
      direction ?? 'both',
    );
  }

  @Post('assets/:id/recall')
  @Roles(...WRITE_ROLES)
  recall(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.provenance.recall(req.user, id, body);
  }

  @Post('assets/:id/certificates')
  @Roles(...WRITE_ROLES)
  issueCertificate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.provenance.issueCertificate(req.user, id, body);
  }

  @Get('certificates')
  @Roles(...READ_ROLES)
  listCertificates(@Req() req: any, @Query() query: any) {
    return this.provenance.listCertificates(req.user.organization_id, query);
  }

  @Get('certificates/:id')
  @Roles(...READ_ROLES)
  getCertificate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.provenance.getCertificate(req.user.organization_id, id);
  }

  @Patch('certificates/:id/revoke')
  @Roles(...WRITE_ROLES)
  revokeCertificate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.provenance.revokeCertificate(req.user, id, body?.reason);
  }

  @Get('verifications')
  @Roles(...READ_ROLES)
  listVerifications(@Req() req: any, @Query() query: any) {
    return this.provenance.listVerifications(req.user.organization_id, query);
  }
}
