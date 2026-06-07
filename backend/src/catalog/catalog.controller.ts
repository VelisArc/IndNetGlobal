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
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { Public } from '../auth/decorators/public.decorator';
import { CatalogService } from './catalog.service';

@Controller('api/v1/public/catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Public()
  @Get('products')
  getProducts(@Query() query: any) {
    return this.catalogService.getPublicProducts(query);
  }

  @Public()
  @Get('products/:id')
  getProduct(@Param('id') id: string) {
    return this.catalogService.getPublicProduct(id);
  }

  @Public()
  @Get('products/:productId/images/:imageId/content')
  async getProductImage(
    @Param('productId') productId: string,
    @Param('imageId') imageId: string,
    @Res() response: Response,
  ) {
    const image = await this.catalogService.getPublicProductImage(productId, imageId);
    response.setHeader('Content-Type', image.mimeType);
    response.setHeader('Cache-Control', 'public, max-age=3600');
    response.send(image.buffer);
  }

  @Public()
  @Get('categories')
  getCategories(@Query('organizationId') organizationId?: string) {
    return this.catalogService.getCategoryTree(organizationId);
  }

  @Public()
  @Get('categories/tree')
  getCategoryTree(@Query('organizationId') organizationId?: string) {
    return this.catalogService.getCategoryTree(organizationId);
  }

  @Get('admin/categories')
  async getAdminCategories(@Req() req: any) {
    await this.catalogService.ensureDefaultCategories(req.user.organization_id);
    return this.catalogService.getCategoryTree(req.user.organization_id);
  }

  @Post('admin/categories')
  createCategory(@Req() req: any, @Body() body: any) {
    return this.catalogService.createCategory(req.user.organization_id, body, req.user.id);
  }

  @Get('admin/products')
  getAdminProducts(@Req() req: any) {
    return this.catalogService.getAdminProducts(req.user.organization_id);
  }

  @Post('admin/products')
  createProduct(@Req() req: any, @Body() body: any) {
    return this.catalogService.createProduct(req.user.organization_id, body, req.user.id);
  }

  @Put('admin/products/:id')
  updateProduct(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.catalogService.updateProduct(id, req.user.organization_id, body, req.user.id);
  }

  @Post('admin/products/:id/duplicate')
  duplicateProduct(@Req() req: any, @Param('id') id: string) {
    return this.catalogService.duplicateProduct(id, req.user.organization_id, req.user.id);
  }

  @Delete('admin/products/:id')
  async deleteProduct(@Req() req: any, @Param('id') id: string) {
    await this.catalogService.deleteProduct(id, req.user.organization_id, req.user.id);
    return { success: true };
  }

  @Post('admin/products/:productId/images/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  uploadImage(
    @Req() req: any,
    @Param('productId') productId: string,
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
  async deleteImage(
    @Req() req: any,
    @Param('productId') productId: string,
    @Param('imageId') imageId: string,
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
