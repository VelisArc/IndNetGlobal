import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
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
import { BarcodeService } from './barcode.service';
import type { BarcodeActor, GenerateLabelInput } from './barcode.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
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

@Controller('api/v1/private/barcodes')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class BarcodeController {
  constructor(private readonly service: BarcodeService) {}

  private actor(req: any): BarcodeActor {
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

  @Post('generate')
  @Roles(...WRITE_ROLES)
  generate(@Req() req: any, @Body() body: GenerateLabelInput) {
    return this.service.generate(this.actor(req), body);
  }

  @Post('bulk')
  @Roles(...WRITE_ROLES)
  bulk(@Req() req: any, @Body() body: { labels: GenerateLabelInput[] }) {
    return this.service.bulkGenerate(this.actor(req), body?.labels || []);
  }

  @Post('scan')
  @Roles(...WRITE_ROLES)
  scan(@Req() req: any, @Body() body: { payload: string }) {
    return this.service.scan(this.actor(req), body?.payload);
  }

  @Get()
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('entity_type') entityType?: string,
    @Query('symbology') symbology?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.list(req.user.organization_id, { entity_type: entityType, symbology, q, page, limit });
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(req.user.organization_id, id);
  }

  @Post(':id/print')
  @Roles(...WRITE_ROLES)
  print(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { copies?: number } = {},
  ) {
    return this.service.print(this.actor(req), id, body.copies);
  }

  @Delete(':id')
  @Roles(...WRITE_ROLES)
  remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(this.actor(req), id);
  }
}
