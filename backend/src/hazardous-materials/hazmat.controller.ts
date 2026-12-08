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
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { HazmatService } from './hazmat.service';
import type { HazMatTransportMode } from './hazmat-math.util';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.ESG_MANAGER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/hazmat')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class HazmatController {
  constructor(private readonly hazmatService: HazmatService) {}

  // ---- Register ----

  @Get('register')
  @Roles(...READ_ROLES)
  listRegister(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('q') q?: string,
  ) {
    return this.hazmatService.listRegister(req.user.organization_id, { status, q });
  }

  @Post('register')
  @Roles(...WRITE_ROLES)
  createRegister(@Req() req: any, @Body() body: any) {
    return this.hazmatService.createRegister(req.user, body);
  }

  @Get('register/:id')
  @Roles(...READ_ROLES)
  getRegister(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.hazmatService.getRegister(req.user.organization_id, id);
  }

  @Patch('register/:id')
  @Roles(...WRITE_ROLES)
  updateRegister(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.hazmatService.updateRegister(req.user, id, body);
  }

  @Post('register/:id/retire')
  @Roles(...WRITE_ROLES)
  retireRegister(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.hazmatService.retireRegister(req.user, id);
  }

  // ---- SDS ----

  @Get('sds')
  @Roles(...READ_ROLES)
  listSds(
    @Req() req: any,
    @Query('register_id') registerId?: string,
    @Query('status') status?: string,
  ) {
    return this.hazmatService.listSds(req.user.organization_id, { register_id: registerId, status });
  }

  @Post('sds')
  @Roles(...WRITE_ROLES)
  createSds(@Req() req: any, @Body() body: any) {
    return this.hazmatService.createSds(req.user, body);
  }

  // ---- Declarations ----

  @Get('declarations')
  @Roles(...READ_ROLES)
  listDeclarations(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('mode') mode?: string,
    @Query('q') q?: string,
  ) {
    return this.hazmatService.listDeclarations(req.user.organization_id, { status, mode, q });
  }

  @Post('declarations')
  @Roles(...WRITE_ROLES)
  createDeclaration(@Req() req: any, @Body() body: any) {
    return this.hazmatService.createDeclaration(req.user, body);
  }

  @Get('declarations/:id')
  @Roles(...READ_ROLES)
  getDeclaration(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.hazmatService.getDeclaration(req.user.organization_id, id);
  }

  @Post('declarations/:id/submit')
  @Roles(...WRITE_ROLES)
  submitDeclaration(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.hazmatService.submitDeclaration(req.user, id);
  }

  @Post('declarations/:id/decide')
  @Roles(...WRITE_ROLES)
  decideDeclaration(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: 'accepted' | 'rejected'; notes?: string },
  ) {
    return this.hazmatService.decideDeclaration(req.user, id, body);
  }

  // ---- Incompatibility ----

  @Get('incompatibilities')
  @Roles(...READ_ROLES)
  listIncompatibilities(
    @Query('class_a') classA?: string,
    @Query('class_b') classB?: string,
    @Query('mode') mode?: string,
  ) {
    return this.hazmatService.listIncompatibilities({ class_a: classA, class_b: classB, mode });
  }

  @Post('incompatibilities')
  @Roles(...WRITE_ROLES)
  createIncompatibility(@Req() req: any, @Body() body: any) {
    return this.hazmatService.createIncompatibility(req.user, body);
  }

  // ---- Storage zones ----

  @Get('storage-zones')
  @Roles(...READ_ROLES)
  listStorageZones(
    @Req() req: any,
    @Query('active') active?: string,
    @Query('zone_type') zoneType?: string,
  ) {
    return this.hazmatService.listStorageZones(req.user.organization_id, {
      active: active === undefined ? undefined : active === 'true',
      zone_type: zoneType,
    });
  }

  @Post('storage-zones')
  @Roles(...WRITE_ROLES)
  createStorageZone(@Req() req: any, @Body() body: any) {
    return this.hazmatService.createStorageZone(req.user, body);
  }

  // ---- Compatibility check ----

  @Post('compatibility/check')
  @Roles(...READ_ROLES)
  checkCompatibility(@Req() req: any, @Body() body: { class_a: string; class_b: string; transport_mode?: HazMatTransportMode }) {
    return this.hazmatService.checkCompatibility(req.user.organization_id, body);
  }

  // ---- Summary ----

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.hazmatService.getSummary(req.user.organization_id);
  }
}
