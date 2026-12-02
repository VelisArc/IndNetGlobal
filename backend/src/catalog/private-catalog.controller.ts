import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { CatalogService } from './catalog.service';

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
];

@Controller('api/v1/private/catalog')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PrivateCatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  async getSummary(@Req() req: any) {
    return this.catalogService.getWorkspaceSummary(req.user.organization_id);
  }

  @Get('categories')
  @Roles(...READ_ROLES)
  async listCategories(@Req() req: any) {
    await this.catalogService.ensureDefaultCategories(req.user.organization_id);
    return this.catalogService.getCategoryTree(req.user.organization_id);
  }

  @Post('categories')
  @Roles(...WRITE_ROLES)
  createCategory(@Req() req: any, @Body() body: any) {
    return this.catalogService.createCategory(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Put('categories/:id')
  @Roles(...WRITE_ROLES)
  updateCategory(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.catalogService.updateCategory(
      id,
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Delete('categories/:id')
  @Roles(...WRITE_ROLES)
  async deleteCategory(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.catalogService.deleteCategory(
      id,
      req.user.organization_id,
      req.user.id,
    );
    return { success: true };
  }

  @Get('products')
  @Roles(...READ_ROLES)
  async listProducts(@Req() req: any, @Query() query: any) {
    const res = await this.catalogService.getAdminProducts(
      req.user.organization_id,
      query,
    );
    return res.products;
  }

  @Post('products')
  @Roles(...WRITE_ROLES)
  createProduct(@Req() req: any, @Body() body: any) {
    return this.catalogService.createProduct(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Put('products/:id')
  @Roles(...WRITE_ROLES)
  updateProduct(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.catalogService.updateProduct(
      id,
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Delete('products/:id')
  @Roles(...WRITE_ROLES)
  async deleteProduct(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.catalogService.deleteProduct(
      id,
      req.user.organization_id,
      req.user.id,
    );
    return { success: true };
  }
}
