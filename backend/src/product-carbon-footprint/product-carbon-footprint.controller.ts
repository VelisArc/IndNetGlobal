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
import { ProductCarbonFootprintService } from './product-carbon-footprint.service';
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
];

@Controller('api/v1/private/product-carbon-footprint')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ProductCarbonFootprintController {
  constructor(private readonly service: ProductCarbonFootprintService) {}

  @Get('assessments')
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('standard') standard?: string,
    @Query('product_code') productCode?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, { defaultLimit: 50, maxLimit: 200 });
    return this.service.list(req.user.organization_id, {
      status,
      standard,
      productCode,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('assessments')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.create(req.user, body);
  }

  @Get('assessments/:id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(req.user.organization_id, id);
  }

  @Post('assessments/:id/stages')
  @Roles(...WRITE_ROLES)
  addStage(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.addLifeCycleStage(req.user.organization_id, id, req.user, body);
  }

  @Post('assessments/:id/allocation')
  @Roles(...WRITE_ROLES)
  addAllocation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.addAllocationRule(req.user.organization_id, id, req.user, body);
  }

  @Post('assessments/:id/recalculate')
  @Roles(...WRITE_ROLES)
  recalculate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.recalculate(req.user.organization_id, id, req.user);
  }

  @Post('assessments/:id/verify')
  @Roles(...WRITE_ROLES)
  verify(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { verifier: string },
  ) {
    return this.service.verify(req.user.organization_id, id, req.user, body);
  }

  @Post('assessments/:id/publish')
  @Roles(...WRITE_ROLES)
  publish(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.publish(req.user.organization_id, id, req.user);
  }

  @Post('assessments/:id/archive')
  @Roles(...WRITE_ROLES)
  archive(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archive(req.user.organization_id, id, req.user);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }
}
