import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { AiSupplierMatchingService } from '../services/ai-supplier-matching.service';

@Controller('api/v1/ai/supplier-matching')
export class AiSupplierMatchingController {
  constructor(private readonly service: AiSupplierMatchingService) {}

  @Post('match')
  async findMatchingSuppliers(@Body() body: any, @Query('orgId') orgId: string) {
    return this.service.findMatchingSuppliers({
      orgId,
      category: body.category,
      requiredCapabilities: body.requiredCapabilities || [],
      location: body.location,
      minRating: body.minRating,
      maxPrice: body.maxPrice,
      minReliability: body.minReliability,
      excludeSupplierIds: body.excludeSupplierIds,
      limit: body.limit,
    });
  }

  @Post('score')
  async scoreSupplier(@Body() body: { supplierId: string; orgId: string; criteria: Record<string, number> }) {
    return this.service.scoreSupplier(body.supplierId, body.orgId, body.criteria);
  }

  @Get('recommendations')
  async getRecommendations(@Query('orgId') orgId: string, @Query('category') category: string) {
    return this.service.generateSupplierRecommendations(orgId, category);
  }
}