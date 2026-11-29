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
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AssetService } from './asset.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PRODUCT_DESIGNER,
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
  Role.PRODUCT_DESIGNER,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/asset-serials')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AssetController {
  constructor(private readonly assetService: AssetService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.assetService.summary(req.user);
  }

  @Get()
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('sku') sku?: string,
    @Query('production_order_id') productionOrderId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.assetService.list(req.user, {
      status,
      sku,
      production_order_id: productionOrderId,
      q,
      page: Number(page) || undefined,
      limit: Number(limit) || undefined,
    });
  }

  @Post()
  @Roles(...WRITE_ROLES)
  register(@Req() req: any, @Body() body: any) {
    return this.assetService.register(req.user, {
      serials: Array.isArray(body?.serials)
        ? body.serials.map((s: unknown) => String(s))
        : undefined,
      count: body?.count !== undefined ? Number(body.count) : undefined,
      prefix: body?.prefix,
      sku: body?.sku,
      item_name: body?.item_name,
      warehouse_id: body?.warehouse_id,
      warehouse_name: body?.warehouse_name,
      production_order_id: body?.production_order_id,
      production_order_number: body?.production_order_number,
      product_id: body?.product_id,
      source: body?.source,
      current_holder: body?.current_holder,
      customer_name: body?.customer_name,
      customer_reference: body?.customer_reference,
      manufactured_date: body?.manufactured_date,
      warranty_months: body?.warranty_months
        ? Number(body.warranty_months)
        : undefined,
      notes: body?.notes,
    });
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  detail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.assetService.findOne(req.user, id);
  }

  @Get(':id/events')
  @Roles(...READ_ROLES)
  events(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.assetService.events(req.user, id);
  }

  @Post(':id/transition')
  @Roles(...WRITE_ROLES)
  transition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.assetService.transition(req.user, id, body?.status, {
      holder: body?.holder,
      customer_name: body?.customer_name,
      customer_reference: body?.customer_reference,
      warehouse_id: body?.warehouse_id,
      scrap_reason: body?.scrap_reason,
      notes: body?.notes,
    });
  }
}