import { Controller, Get, Param } from '@nestjs/common';
import { CatalogService } from './catalog.service';

@Controller('api/v1/catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('products')
  async getProducts() {
    return this.catalogService.findAllProducts();
  }

  @Get('products/:id')
  async getProduct(@Param('id') id: string) {
    return this.catalogService.findProductById(id);
  }

  @Get('categories')
  async getCategories() {
    return this.catalogService.findAllCategories();
  }
}
