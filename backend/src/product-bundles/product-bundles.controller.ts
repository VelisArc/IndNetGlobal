import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  ParseUUIDPipe,
  HttpStatus,
  Req,
} from '@nestjs/common';
import { ProductBundlesService } from './product-bundles.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/private/bundles')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ProductBundlesController {
  constructor(private readonly bundlesService: ProductBundlesService) {}

  // ============================================================
  // Bundle Definitions
  // ============================================================

  @Post()
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER)
  async createBundle(@Body() dto: any, @Req() req: any) {
    return this.bundlesService.createBundleDefinition(
      req.user.organization_id,
      dto,
      req.user.id,
    );
  }

  @Get()
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PRODUCT_DESIGNER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.VIEWER,
  )
  async listBundles(@Query() query: any, @Req() req: any) {
    return this.bundlesService.listBundleDefinitions(
      req.user.organization_id,
      query,
    );
  }

  @Get(':id')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PRODUCT_DESIGNER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.VIEWER,
  )
  async getBundle(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.bundlesService.getBundleDefinition(
      req.user.organization_id,
      id,
    );
  }

  @Get('code/:code')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PRODUCT_DESIGNER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.VIEWER,
  )
  async getBundleByCode(
    @Param('code') code: string,
    @Req() req: any,
  ) {
    return this.bundlesService.getBundleDefinitionByCode(
      req.user.organization_id,
      code,
    );
  }

  @Put(':id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER)
  async updateBundle(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.bundlesService.updateBundleDefinition(
      req.user.organization_id,
      id,
      dto,
      req.user.id,
    );
  }

  @Delete(':id')
  @Roles(Role.ORG_ADMIN)
  async deleteBundle(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.bundlesService.deleteBundleDefinition(
      req.user.organization_id,
      id,
      req.user.id,
    );
    return { success: true };
  }

  // ============================================================
  // Bundle Components
  // ============================================================

  @Post(':bundleId/components')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.PRODUCT_DESIGNER)
  async addBundleComponent(
    @Param('bundleId', ParseUUIDPipe) bundleId: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    return this.bundlesService.addBundleComponent(
      req.user.organization_id,
      bundleId,
      dto,
      req.user.id,
    );
  }

  @Get(':bundleId/components')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PRODUCT_DESIGNER,
    Role.APPROVER,
    Role.VIEWER,
  )
  async getBundleComponents(
    @Param('bundleId', ParseUUIDPipe) bundleId: string,
    @Req() req: any,
  ) {
    return this.bundlesService.getBundleComponents(
      req.user.organization_id,
      bundleId,
    );
  }

  // ============================================================
  // Bundle Orders
  // ============================================================

  @Post('orders')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PRODUCT_DESIGNER,
  )
  async createBundleOrder(@Body() dto: any, @Req() req: any) {
    return this.bundlesService.createBundleOrder(
      req.user.organization_id,
      dto,
      req.user.id,
    );
  }

  @Get('orders')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PRODUCT_DESIGNER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.VIEWER,
  )
  async getBundleOrders(
    @Req() req: any,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.bundlesService.getBundleOrders(
      req.user.organization_id,
      page || 1,
      limit || 20,
    );
  }

  // ============================================================
  // Stats
  // ============================================================

  @Get('stats')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.VIEWER,
  )
  async getStats(@Req() req: any) {
    return this.bundlesService.getBundleStats(req.user.organization_id);
  }
}
