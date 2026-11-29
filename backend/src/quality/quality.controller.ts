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
import { QualityService } from './quality.service';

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
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/quality')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class QualityController {
  constructor(private readonly qualityService: QualityService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.qualityService.getSummary(req.user.organization_id);
  }

  @Get('inspections')
  @Roles(...READ_ROLES)
  listInspections(
    @Req() req: any,
    @Query('disposition') disposition?: string,
    @Query('q') q?: string,
  ) {
    return this.qualityService.listInspections(req.user.organization_id, {
      disposition,
      q,
    });
  }

  @Post('inspections')
  @Roles(...WRITE_ROLES)
  recordInspection(@Req() req: any, @Body() body: any) {
    return this.qualityService.recordInspection(req.user, body);
  }

  @Get('ncrs')
  @Roles(...READ_ROLES)
  listNcrs(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('q') q?: string,
  ) {
    return this.qualityService.listNcrs(req.user.organization_id, {
      status,
      severity,
      q,
    });
  }

  @Post('ncrs')
  @Roles(...WRITE_ROLES)
  createNcr(@Req() req: any, @Body() body: any) {
    return this.qualityService.createNcr(req.user, body);
  }

  @Patch('ncrs/:id')
  @Roles(...WRITE_ROLES)
  updateNcr(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.qualityService.updateNcr(req.user, id, body);
  }
}
