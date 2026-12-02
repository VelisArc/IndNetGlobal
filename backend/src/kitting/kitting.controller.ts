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
import { KittingActor, KittingService } from './kitting.service';
import type { AssemblyStatus, KitStatus } from './entities';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/kitting')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class KittingController {
  constructor(private readonly service: KittingService) {}

  private actor(req: any): KittingActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  @Get('kits')
  @Roles(...READ_ROLES)
  kits(@Req() req: any, @Query('status') status?: KitStatus) {
    return this.service.listKits(req.user.organization_id, status);
  }

  @Get('kits/:id')
  @Roles(...READ_ROLES)
  kit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getKit(req.user.organization_id, id);
  }

  @Post('kits')
  @Roles(...WRITE_ROLES)
  createKit(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createKit(this.actor(req), body || {});
  }

  @Patch('kits/:id')
  @Roles(...WRITE_ROLES)
  updateKit(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateKit(this.actor(req), id, body || {});
  }

  @Post('kits/:id/status')
  @Roles(...WRITE_ROLES)
  kitStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: KitStatus },
  ) {
    return this.service.setKitStatus(this.actor(req), id, body?.status as KitStatus);
  }

  @Get('kits/:id/components')
  @Roles(...READ_ROLES)
  components(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listComponents(req.user.organization_id, id);
  }

  @Post('kits/:id/components')
  @Roles(...WRITE_ROLES)
  addComponent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.addComponent(this.actor(req), id, body || {});
  }

  @Post('kits/:id/components/:componentId/remove')
  @Roles(...WRITE_ROLES)
  removeComponent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('componentId', ParseUUIDPipe) componentId: string,
  ) {
    return this.service.removeComponent(this.actor(req), id, componentId);
  }

  @Post('kits/:id/availability')
  @Roles(...WRITE_ROLES)
  availability(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.availability(req.user.organization_id, id, body || {});
  }

  @Get('assemblies')
  @Roles(...READ_ROLES)
  assemblies(
    @Req() req: any,
    @Query('status') status?: AssemblyStatus,
    @Query('kit_id') kitId?: string,
  ) {
    return this.service.listAssemblies(req.user.organization_id, status, kitId);
  }

  @Get('assemblies/:id')
  @Roles(...READ_ROLES)
  assembly(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getAssembly(req.user.organization_id, id);
  }

  @Get('assemblies/:id/lines')
  @Roles(...READ_ROLES)
  lines(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listLines(req.user.organization_id, id);
  }

  @Post('kits/:id/assemblies')
  @Roles(...WRITE_ROLES)
  createAssembly(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.createAssembly(this.actor(req), id, body || {});
  }

  @Post('assemblies/:id/start')
  @Roles(...WRITE_ROLES)
  start(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.startAssembly(this.actor(req), id);
  }

  @Post('assemblies/:id/complete')
  @Roles(...WRITE_ROLES)
  complete(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.completeAssembly(this.actor(req), id);
  }

  @Post('assemblies/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancel(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancelAssembly(this.actor(req), id);
  }

  @Get('events')
  @Roles(...READ_ROLES)
  events(@Req() req: any, @Query('kit_id') kitId?: string) {
    return this.service.listEvents(req.user.organization_id, kitId);
  }
}
