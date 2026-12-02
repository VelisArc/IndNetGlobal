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
import { CarbonAccountingService } from './carbon-accounting.service';
import {
  parseBoundedInt,
  parsePagination,
} from '../utils/validation.util';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.ESG_MANAGER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.ESG_MANAGER,
];

@Controller('api/v1/private/carbon-accounting')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CarbonAccountingController {
  constructor(private readonly carbonService: CarbonAccountingService) {}

  @Get('emissions')
  @Roles(...READ_ROLES)
  listEmissions(
    @Req() req: any,
    @Query('scope') scope?: string,
    @Query('category') category?: string,
    @Query('facility_id') facilityId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.carbonService.listEmissions(req.user.organization_id, {
      scope,
      category,
      facilityId,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('emissions')
  @Roles(...WRITE_ROLES)
  createEmission(@Req() req: any, @Body() body: any) {
    return this.carbonService.createEmission(req.user, body);
  }

  @Get('emissions/:id')
  @Roles(...READ_ROLES)
  getEmission(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.carbonService.getEmission(req.user.organization_id, id);
  }

  @Post('emissions/:id/calculate')
  @Roles(...WRITE_ROLES)
  calculateEmissions(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.carbonService.calculateEmissions(
      req.user.organization_id,
      id,
      req.user,
    );
  }

  @Post('emissions/:id/reduction-targets')
  @Roles(...WRITE_ROLES)
  setReductionTarget(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.carbonService.setReductionTarget(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.carbonService.getSummary(req.user.organization_id);
  }

  @Get('esg-report')
  @Roles(...READ_ROLES)
  getESGReport(
    @Req() req: any,
    @Query('start_date') startDate?: string,
    @Query('end_date') endDate?: string,
  ) {
    return this.carbonService.getESGReport(
      req.user.organization_id,
      startDate,
      endDate,
    );
  }

  @Get('benchmark')
  @Roles(...READ_ROLES)
  getBenchmark(@Req() req: any) {
    return this.carbonService.getBenchmark(req.user.organization_id);
  }

  @Post('emissions/:id/archive')
  @Roles(...WRITE_ROLES)
  archiveEmission(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.carbonService.archiveEmission(
      req.user.organization_id,
      id,
      req.user,
    );
  }
}
