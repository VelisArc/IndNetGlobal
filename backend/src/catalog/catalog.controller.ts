import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { Public } from '../auth/decorators/public.decorator';
import { CatalogService } from './catalog.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/public/catalog')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Public()
  @Get('products')
  getProducts(@Query() query: any) {
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    for (const key of ['orgId', 'categoryId']) {
      if (query?.[key] && !uuidPattern.test(String(query[key]))) {
        throw new BadRequestException(`${key} must be a valid UUID`);
      }
    }
    return this.catalogService.getPublicProducts(query);
  }

  @Public()
  @Get('products/:id')
  getProduct(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.getPublicProduct(id);
  }

  @Public()
  @Get('products/:productId/images/:imageId/content')
  async getProductImage(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Res() response: Response,
  ) {
    const image = await this.catalogService.getPublicProductImage(
      productId,
      imageId,
    );
    response.setHeader('Content-Type', image.mimeType);
    response.setHeader('Cache-Control', 'public, max-age=3600');
    response.send(image.buffer);
  }

  @Public()
  @Get('categories')
  getCategories() {
    // No organisation input: a caller-supplied id used to expose any tenant's
    // taxonomy (and none exposed every tenant merged together).
    return this.catalogService.getPublicCategoryTree();
  }

  @Public()
  @Get('categories/tree')
  getCategoryTree() {
    return this.catalogService.getPublicCategoryTree();
  }

  @Get('admin/categories')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getAdminCategories(@Req() req: any) {
    await this.catalogService.ensureDefaultCategories(req.user.organization_id);
    return this.catalogService.getCategoryTree(req.user.organization_id);
  }

  @Post('admin/categories')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  createCategory(@Req() req: any, @Body() body: any) {
    return this.catalogService.createCategory(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Put('admin/categories/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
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

  @Delete('admin/categories/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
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

  @Get('admin/products')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  getAdminProducts(@Req() req: any, @Query() query: any) {
    return this.catalogService.getAdminProducts(
      req.user.organization_id,
      query,
    );
  }

  @Post('admin/products')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  createProduct(@Req() req: any, @Body() body: any) {
    return this.catalogService.createProduct(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Put('admin/products/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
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

  @Get('admin/products/:id/variants')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  getVariants(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.getVariants(req.user.organization_id, id);
  }

  @Get('admin/products/:id/variants/:variantId/stock-history')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  getVariantStockHistory(@Req() req: any, @Param('id', ParseUUIDPipe) id: string,
    @Param('variantId', ParseUUIDPipe) variantId: string, @Query('before') before?: string) {
    return this.catalogService.getVariantStockHistory(req.user.organization_id, id, variantId, before);
  }

  @Post('admin/products/:id/variants/:variantId/stock-history/reconcile')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  reconcileVariantStock(@Req() req: any, @Param('id', ParseUUIDPipe) id: string,
    @Param('variantId', ParseUUIDPipe) variantId: string, @Body() body: { reason?: unknown }) {
    return this.catalogService.reconcileVariantStock(req.user.organization_id, id, variantId, req.user.id, body?.reason);
  }

  @Put('admin/products/:id/variants')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  replaceVariants(@Req() req: any, @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { variants: unknown; revision: string }) {
    return this.catalogService.replaceVariants(req.user.organization_id, id, req.user.id, body?.variants, body?.revision);
  }

  @Get('admin/products/:id/price-tiers')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  getPriceTiers(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.getPriceTiers(req.user.organization_id, id);
  }

  @Put('admin/products/:id/price-tiers')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  replacePriceTiers(@Req() req: any, @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { tiers: unknown; revision: string }) {
    return this.catalogService.replacePriceTiers(req.user.organization_id, id, req.user.id, body?.tiers, body?.revision);
  }

  @Post('admin/products/:id/duplicate')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  duplicateProduct(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.duplicateProduct(
      id,
      req.user.organization_id,
      req.user.id,
    );
  }

  @Delete('admin/products/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async deleteProduct(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.catalogService.deleteProduct(
      id,
      req.user.organization_id,
      req.user.id,
    );
    return { success: true };
  }

  @Post('admin/products/:productId/images/upload')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  uploadImage(
    @Req() req: any,
    @Param('productId', ParseUUIDPipe) productId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('Image file is required');
    return this.catalogService.uploadProductImage(
      productId,
      req.user.organization_id,
      file,
      req.user.id,
    );
  }

  @Delete('admin/products/:productId/images/:imageId')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async deleteImage(
    @Req() req: any,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ) {
    await this.catalogService.deleteProductImage(
      productId,
      imageId,
      req.user.organization_id,
      req.user.id,
    );
    return { success: true };
  }
}
