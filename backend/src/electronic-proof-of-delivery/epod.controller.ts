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
import { EpodService } from './epod.service';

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
  Role.APPROVER,
];

@Controller('api/v1/private/epod')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class EpodController {
  constructor(private readonly epodService: EpodService) {}

  // ---- Deliveries ----

  @Get('deliveries')
  @Roles(...READ_ROLES)
  listDeliveries(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('q') q?: string,
  ) {
    return this.epodService.listDeliveries(req.user.organization_id, { status, q });
  }

  @Post('deliveries')
  @Roles(...WRITE_ROLES)
  createDelivery(@Req() req: any, @Body() body: any) {
    return this.epodService.createDelivery(req.user, body);
  }

  @Get('deliveries/:id')
  @Roles(...READ_ROLES)
  getDelivery(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.epodService.getDelivery(req.user.organization_id, id);
  }

  @Patch('deliveries/:id/status')
  @Roles(...WRITE_ROLES)
  updateDeliveryStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.epodService.updateDeliveryStatus(req.user, id, body);
  }

  // ---- Photos ----

  @Get('deliveries/:id/photos')
  @Roles(...READ_ROLES)
  listPhotos(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.epodService.listPhotos(req.user.organization_id, id);
  }

  @Post('deliveries/:id/photos')
  @Roles(...WRITE_ROLES)
  addPhoto(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.epodService.addPhoto(req.user, id, body);
  }

  // ---- Exceptions ----

  @Get('exceptions')
  @Roles(...READ_ROLES)
  listAllExceptions(@Req() req: any) {
    return this.epodService.listExceptions(req.user.organization_id);
  }

  @Get('deliveries/:id/exceptions')
  @Roles(...READ_ROLES)
  listExceptions(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.epodService.listExceptions(req.user.organization_id, id);
  }

  @Post('deliveries/:id/exceptions')
  @Roles(...WRITE_ROLES)
  addException(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.epodService.addException(req.user, id, body);
  }

  @Post('exceptions/:id/resolve')
  @Roles(...WRITE_ROLES)
  resolveException(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { resolution: string },
  ) {
    return this.epodService.resolveException(req.user, req.user.organization_id, id, body);
  }

  // ---- Documents ----

  @Get('documents')
  @Roles(...READ_ROLES)
  listAllDocuments(@Req() req: any) {
    return this.epodService.listDocuments(req.user.organization_id);
  }

  @Get('deliveries/:id/documents')
  @Roles(...READ_ROLES)
  listDocuments(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.epodService.listDocuments(req.user.organization_id, id);
  }

  @Post('deliveries/:id/documents')
  @Roles(...WRITE_ROLES)
  generateDocument(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.epodService.generateDocument(req.user, id, body);
  }

  // ---- Performance & summary ----

  @Get('performance')
  @Roles(...READ_ROLES)
  performance(@Req() req: any) {
    return this.epodService.getPerformance(req.user.organization_id);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.epodService.getSummary(req.user.organization_id);
  }
}
