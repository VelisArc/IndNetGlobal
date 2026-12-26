import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { FeatureFlagGuard } from '../platform-flags/feature-flag.guard';
import { RequiresFeatureFlag } from '../platform-flags/feature-flag.decorator';
import { GeoRoutePlanService } from './geo-route-plan.service';

@Controller('api/v1/geo/route-plans')
@UseGuards(JwtAuthGuard, RolesGuard, FeatureFlagGuard)
@Roles(Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PLATFORM_ADMIN, Role.SUPER_ADMIN)
@RequiresFeatureFlag('geo_route_optimization')
export class GeoRoutePlanController {
  constructor(private readonly plans: GeoRoutePlanService) {}

  @Get('stops')
  stops(@Req() req: any, @Query('page') page?: string, @Query('q') q?: string) {
    return this.plans.eligible(req.user.organization_id, page === undefined ? 1 : Number(page), q || '');
  }

  @Post('preview')
  preview(@Req() req: any, @Body() body: any) {
    return this.plans.preview(req.user.organization_id, body);
  }

  @Get()
  list(@Req() req: any, @Query('status') status?: string, @Query('page') page?: string) {
    return this.plans.list(req.user.organization_id, status || 'active', page === undefined ? 1 : Number(page));
  }

  @Post()
  create(@Req() req: any, @Body() body: any) {
    return this.plans.create(req.user.organization_id, req.user.id, body);
  }

  @Get(':id')
  detail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.plans.detail(req.user.organization_id, id);
  }

  @Put(':id')
  update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.plans.change(req.user.organization_id, req.user.id, id, body, false);
  }

  @Post(':id/archive')
  archive(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.plans.change(req.user.organization_id, req.user.id, id, body, true);
  }
}
