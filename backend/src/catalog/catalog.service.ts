import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from './entities/product.entity';
import { Category } from './entities/category.entity';

@Injectable()
export class CatalogService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
  ) {}

  async findAllProducts() {
    return this.productRepository.find({ relations: ['category', 'organization', 'variants'] });
  }

  async findProductById(id: string) {
    return this.productRepository.findOne({
      where: { id },
      relations: ['category', 'organization', 'variants'],
    });
  }

  async findAllCategories() {
    return this.categoryRepository.find({ relations: ['children'] });
  }
}
