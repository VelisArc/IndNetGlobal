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
import { IntegrationsService } from './integrations.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

@Controller('api/v1/private/integrations')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Get('catalog')
  @Roles(...READ_ROLES)
  catalog() {
    return this.integrationsService.listCatalog();
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.integrationsService.getSummary(req.user);
  }

  @Get('connections')
  @Roles(...READ_ROLES)
  listConnections(@Req() req: any) {
    return this.integrationsService.listConnections(req.user);
  }

  @Post('connections')
  @Roles(...WRITE_ROLES)
  createConnection(@Req() req: any, @Body() body: any) {
    return this.integrationsService.createConnection(req.user, body);
  }

  @Get('runs')
  @Roles(...READ_ROLES)
  listRuns(
    @Req() req: any,
    @Query('connection_id') connectionId?: string,
    @Query('limit') limit?: string,
  ) {
    const parsed = Number(limit);
    return this.integrationsService.listRuns(
      req.user,
      connectionId,
      Number.isInteger(parsed) ? parsed : 50,
    );
  }

  @Get('connections/:id')
  @Roles(...READ_ROLES)
  getConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.integrationsService.getConnection(req.user, id);
  }

  @Patch('connections/:id')
  @Roles(...WRITE_ROLES)
  updateConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.integrationsService.updateConnection(req.user, id, body);
  }

  @Post('connections/:id/status')
  @Roles(...WRITE_ROLES)
  setStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.integrationsService.setStatus(req.user, id, String(body?.status || ''));
  }

  @Delete('connections/:id')
  @Roles(...WRITE_ROLES)
  deleteConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.integrationsService.deleteConnection(req.user, id);
  }

  @Post('connections/:id/run')
  @Roles(...WRITE_ROLES)
  runSync(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.integrationsService.runSync(req.user, id, 'manual');
  }

  @Post('connections/:id/test')
  @Roles(...WRITE_ROLES)
  testConnection(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.integrationsService.testConnection(req.user, id);
  }

  @Post('connections/:id/signing-secret/rotate')
  @Roles(...WRITE_ROLES)
  rotateSigningSecret(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.integrationsService.rotateSigningSecret(req.user, id);
  }

  @Post('runs/:id/retry')
  @Roles(...WRITE_ROLES)
  retryRun(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    // A retry is a new run against the same connection; the failed run stays
    // in the ledger for audit purposes.
    return this.integrationsService.retryRun(req.user, id);
  }
}
