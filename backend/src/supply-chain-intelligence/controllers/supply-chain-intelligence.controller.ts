import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { SupplyChainIntelligenceService } from '../services/supply-chain-intelligence.service';

@Controller('api/v1/private/supply-chain-intelligence')
export class SupplyChainIntelligenceController {
  constructor(private readonly service: SupplyChainIntelligenceService) {}

  @Get('supplier-scores')
  async getSupplierScores(@Query('orgId') orgId: string) {
    return this.service.getSupplierScores(orgId);
  }

  @Post('supplier-scores')
  async calculateSupplierScore(@Query('orgId') orgId: string, @Body() body: { supplierId: string }) {
    return this.service.calculateSupplierScore(orgId, body.supplierId);
  }

  @Post('risk-assessment')
  async assessRisk(@Body() body: { entityId: string; entityType: string }) {
    return this.service.assessRisk(body.entityId, body.entityType);
  }
}