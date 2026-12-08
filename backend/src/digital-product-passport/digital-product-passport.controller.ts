import {
  Body,
  Controller,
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
import { DigitalProductPassportService } from './digital-product-passport.service';
import { parsePagination } from '../utils/validation.util';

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
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/digital-product-passport')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DigitalProductPassportController {
  constructor(private readonly passportService: DigitalProductPassportService) {}

  @Get('passports')
  @Roles(...READ_ROLES)
  listPassports(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.passportService.listPassports(req.user.organization_id, {
      status,
      category,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('passports')
  @Roles(...WRITE_ROLES)
  createPassport(@Req() req: any, @Body() body: any) {
    return this.passportService.createPassport(req.user, body);
  }

  @Get('passports/:id')
  @Roles(...READ_ROLES)
  getPassport(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.passportService.getPassport(req.user.organization_id, id);
  }

  @Post('passports/:id')
  @Roles(...WRITE_ROLES)
  updatePassport(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.passportService.updatePassport(
      req.user,
      req.user.organization_id,
      id,
      body,
    );
  }

  @Post('passports/:id/activate')
  @Roles(...WRITE_ROLES)
  activatePassport(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.passportService.activatePassport(
      req.user,
      req.user.organization_id,
      id,
    );
  }

  @Post('passports/:id/archive')
  @Roles(...WRITE_ROLES)
  archivePassport(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.passportService.archivePassport(
      req.user,
      req.user.organization_id,
      id,
    );
  }

  @Post('passports/:id/events')
  @Roles(...WRITE_ROLES)
  addLifecycleEvent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.passportService.addLifecycleEvent(
      req.user,
      req.user.organization_id,
      id,
      body,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.passportService.getSummary(req.user.organization_id);
  }

  @Post('passports/:id/generate-url')
  @Roles(...WRITE_ROLES)
  generateDppUrl(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.passportService.generateDPPUrl(
      req.user.organization_id,
      id,
    );
  }
}
