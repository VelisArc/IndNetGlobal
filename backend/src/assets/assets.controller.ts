import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { AssetsService } from './assets.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.PRODUCT_DESIGNER,
  Role.FINANCE_VIEWER,
  Role.APPROVER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.PRODUCT_DESIGNER,
];

@Controller('api/v1/private/assets')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.assetsService.getSummary(req.user.organization_id);
  }

  @Get('assets')
  @Roles(...READ_ROLES)
  listAssets(@Req() req: any, @Query() query: any) {
    return this.assetsService.listAssets(req.user.organization_id, {
      status: query?.status,
      category: query?.category,
      location: query?.location,
      q: query?.q,
      warranty_expiring: query?.warranty_expiring,
      page: query?.page,
      limit: query?.limit,
    });
  }

  @Get('assets/:id')
  @Roles(...READ_ROLES)
  getAsset(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.assetsService.getAsset(req.user.organization_id, id);
  }

  @Post('assets')
  @Roles(...WRITE_ROLES)
  createAsset(@Req() req: any, @Body() body: any) {
    return this.assetsService.createAsset(req.user, body);
  }

  @Patch('assets/:id')
  @Roles(...WRITE_ROLES)
  updateAsset(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.assetsService.updateAsset(req.user, id, body);
  }

  @Get('plans')
  @Roles(...READ_ROLES)
  listPlans(@Req() req: any, @Query() query: any) {
    return this.assetsService.listPlans(req.user.organization_id, {
      asset_id: query?.asset_id,
      due: query?.due,
    });
  }

  @Post('plans')
  @Roles(...WRITE_ROLES)
  createPlan(@Req() req: any, @Body() body: any) {
    return this.assetsService.createPlan(req.user, body);
  }

  @Get('work-orders')
  @Roles(...READ_ROLES)
  listWorkOrders(@Req() req: any, @Query() query: any) {
    return this.assetsService.listWorkOrders(req.user.organization_id, {
      status: query?.status,
      assetId: query?.asset_id,
      work_order_type: query?.work_order_type,
      q: query?.q,
      page: query?.page,
      limit: query?.limit,
    });
  }

  @Post('work-orders')
  @Roles(...WRITE_ROLES)
  createWorkOrder(@Req() req: any, @Body() body: any) {
    return this.assetsService.createWorkOrder(req.user, body);
  }

  @Patch('work-orders/:id')
  @Roles(...WRITE_ROLES)
  updateWorkOrder(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.assetsService.updateWorkOrder(req.user, id, body);
  }

  @Post('downtime/:id/close')
  @Roles(...WRITE_ROLES)
  closeDowntime(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.assetsService.closeDowntime(req.user, id, body);
  }
}
