import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { CircularEconomyService } from './circular-economy.service';
import {
  DigitalProductPassport,
  DPPStatus,
  MaterialPassport,
  MaterialType,
  CircularProductInstance,
  CircularProductStatus,
  LifecycleStage,
  CircularityStrategy,
  LifeCycleAssessment,
  CarbonCredit,
  CarbonCreditStatus,
  CircularSupplyChainNode,
  CircularMaterialFlow,
  IndustrialSymbiosisExchange,
  CircularEconomyKPI,
} from './entities/circular-economy.entity';

@ApiTags('Circular Economy')
@ApiBearerAuth()
@Controller('api/v1/private/circular-economy')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CircularEconomyController {
  constructor(private readonly service: CircularEconomyService) {}

  // ==================== DIGITAL PRODUCT PASSPORTS ====================

  @Post('dpps')
  @Roles('admin', 'sustainability_manager', 'product_manager')
  @ApiOperation({ summary: 'Create a new Digital Product Passport' })
  @ApiResponse({ status: 201, type: DigitalProductPassport })
  async createDPP(
    @Request() req: any,
    @Body() data: {
      product_id: string;
      version: string;
      productIdentification: DigitalProductPassport['product_identification'];
      materialComposition: DigitalProductPassport['material_composition'];
      circularBom?: DigitalProductPassport['circular_bom'];
      carbonFootprint: DigitalProductPassport['carbon_footprint'];
      circularityMetrics: DigitalProductPassport['circularity_metrics'];
      endOfLifeOptions: DigitalProductPassport['end_of_life_options'];
      regulatoryCompliance?: DigitalProductPassport['regulatory_compliance'];
      certifications?: DigitalProductPassport['certifications'];
      dataAccess?: DigitalProductPassport['data_access'];
      expiresAt?: Date;
    },
  ): Promise<DigitalProductPassport> {
    return this.service.createDPP(req.user.organization_id, req.user.sub, data);
  }

  @Post('dpps/:id/publish')
  @Roles('admin', 'sustainability_manager', 'product_manager')
  @ApiOperation({ summary: 'Publish a Digital Product Passport' })
  @ApiResponse({ status: 200, type: DigitalProductPassport })
  async publishDPP(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DigitalProductPassport> {
    return this.service.publishDPP(req.user.organization_id, req.user.sub, id);
  }

  @Get('dpps')
  @Roles('admin', 'sustainability_manager', 'product_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all Digital Product Passports' })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: DPPStatus })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async getDPPs(
    @Request() req: any,
    @Query('productId') productId?: string,
    @Query('status') status?: DPPStatus,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ): Promise<{ data: DigitalProductPassport[]; total: number }> {
    return this.service.getDPPs(req.user.organization_id, { productId, status, search, page, limit });
  }

  @Get('dpps/:id')
  @Roles('admin', 'sustainability_manager', 'product_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get a Digital Product Passport by ID' })
  @ApiResponse({ status: 200, type: DigitalProductPassport })
  async getDPPById(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DigitalProductPassport> {
    return this.service.getDPPById(req.user.organization_id, id);
  }

  @Patch('dpps/:id')
  @Roles('admin', 'sustainability_manager', 'product_manager')
  @ApiOperation({ summary: 'Update a Digital Product Passport' })
  @ApiResponse({ status: 200, type: DigitalProductPassport })
  async updateDPP(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<DigitalProductPassport>,
  ): Promise<DigitalProductPassport> {
    return this.service.updateDPP(req.user.organization_id, req.user.sub, id, data);
  }

  @Delete('dpps/:id')
  @Roles('admin', 'sustainability_manager', 'product_manager')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a draft Digital Product Passport without registered instances' })
  async deleteDPP(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.service.deleteDPP(req.user.organization_id, req.user.sub, id);
  }

  // ==================== PRODUCT INSTANCES ====================

  @Post('instances')
  @Roles('admin', 'sustainability_manager', 'operations_manager', 'quality_manager')
  @ApiOperation({ summary: 'Register a new product instance' })
  @ApiResponse({ status: 201, type: CircularProductInstance })
  async registerProductInstance(
    @Request() req: any,
    @Body() data: {
      dpp_id: string;
      serialNumber: string;
      batchLotNumber?: string;
      initialOwnerId?: string;
      initialCondition?: CircularProductInstance['current_condition'];
    },
  ): Promise<CircularProductInstance> {
    return this.service.registerProductInstance(req.user.organization_id, req.user.sub, data);
  }

  @Post('instances/:id/lifecycle-events')
  @Roles('admin', 'sustainability_manager', 'operations_manager', 'quality_manager', 'supplier')
  @ApiOperation({ summary: 'Record a lifecycle event for a product instance' })
  @ApiResponse({ status: 200, type: CircularProductInstance })
  async recordLifecycleEvent(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() event: {
      stage: LifecycleStage;
      strategy?: CircularityStrategy;
      location: string;
      actor: { type: string; entity_id: string; entity_name: string };
      description: string;
      inputCondition?: number;
      outputCondition?: number;
      componentsRecovered?: string[];
      materialsRecoveredKg?: number;
      carbonImpactKgCo2e?: number;
      costRevenue?: number;
      documentation?: string[];
      verifiedBy?: string;
    },
  ): Promise<CircularProductInstance> {
    return this.service.recordLifecycleEvent(req.user.organization_id, req.user.sub, id, event);
  }

  @Get('instances')
  @Roles('admin', 'sustainability_manager', 'operations_manager', 'quality_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all product instances' })
  @ApiQuery({ name: 'dppId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: CircularProductStatus })
  @ApiQuery({ name: 'ownerId', required: false })
  @ApiQuery({ name: 'serialNumber', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async getProductInstances(
    @Request() req: any,
    @Query('dppId') dppId?: string,
    @Query('status') status?: CircularProductStatus,
    @Query('ownerId') ownerId?: string,
    @Query('serialNumber') serialNumber?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ): Promise<{ data: CircularProductInstance[]; total: number }> {
    return this.service.getProductInstances(req.user.organization_id, { dppId, status, ownerId, serialNumber, page, limit });
  }

  // ==================== MATERIAL PASSPORTS ====================

  @Post('material-passports')
  @Roles('admin', 'sustainability_manager', 'product_manager', 'quality_manager')
  @ApiOperation({ summary: 'Create a new Material Passport' })
  @ApiResponse({ status: 201, type: MaterialPassport })
  async createMaterialPassport(
    @Request() req: any,
    @Body() data: {
      material_id: string;
      version: string;
      materialType: MaterialType;
      materialName: string;
      description?: string;
      chemicalFormula?: string;
      casNumber?: string;
      ecNumber?: string;
      composition: MaterialPassport['composition'];
      physicalProperties: MaterialPassport['physical_properties'];
      sourcing: MaterialPassport['sourcing'];
      environmentalImpact: MaterialPassport['environmental_impact'];
      circularityPotential: MaterialPassport['circularity_potential'];
      regulatory?: MaterialPassport['regulatory'];
      marketData?: MaterialPassport['market_data'];
    },
  ): Promise<MaterialPassport> {
    return this.service.createMaterialPassport(req.user.organization_id, req.user.sub, data);
  }

  @Get('material-passports')
  @Roles('admin', 'sustainability_manager', 'product_manager', 'quality_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all Material Passports' })
  @ApiQuery({ name: 'materialType', required: false, enum: MaterialType })
  @ApiQuery({ name: 'search', required: false })
  @ApiResponse({ status: 200, type: [MaterialPassport] })
  async getMaterialPassports(
    @Request() req: any,
    @Query('materialType') materialType?: MaterialType,
    @Query('search') search?: string,
  ): Promise<MaterialPassport[]> {
    return this.service.getMaterialPassports(req.user.organization_id, { materialType, search });
  }

  // ==================== LIFE CYCLE ASSESSMENT ====================

  @Post('lcas')
  @Roles('admin', 'sustainability_manager', 'product_manager')
  @ApiOperation({ summary: 'Create a new Life Cycle Assessment' })
  @ApiResponse({ status: 201, type: LifeCycleAssessment })
  async createLCA(
    @Request() req: any,
    @Body() data: {
      productId?: string;
      name: string;
      version: string;
      description?: string;
      standard: string;
      scope: LifeCycleAssessment['scope'];
      functionalUnit: LifeCycleAssessment['functional_unit'];
      systemBoundaries: LifeCycleAssessment['system_boundaries'];
      inventoryAnalysis: LifeCycleAssessment['inventory_analysis'];
      impactAssessment: LifeCycleAssessment['impact_assessment'];
      interpretation?: LifeCycleAssessment['interpretation'];
    },
  ): Promise<LifeCycleAssessment> {
    return this.service.createLCA(req.user.organization_id, req.user.sub, data);
  }

  @Patch('lcas/:id/complete')
  @Roles('admin', 'sustainability_manager', 'product_manager')
  @ApiOperation({ summary: 'Complete a Life Cycle Assessment' })
  @ApiResponse({ status: 200, type: LifeCycleAssessment })
  async completeLCA(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: {
      interpretation?: LifeCycleAssessment['interpretation'];
      verification?: LifeCycleAssessment['verification'];
      epdRegistration?: LifeCycleAssessment['epd_registration'];
    },
  ): Promise<LifeCycleAssessment> {
    return this.service.completeLCA(req.user.organization_id, req.user.sub, id, data);
  }

  @Get('lcas')
  @Roles('admin', 'sustainability_manager', 'product_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all Life Cycle Assessments' })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'standard', required: false })
  @ApiResponse({ status: 200, type: [LifeCycleAssessment] })
  async getLCAs(
    @Request() req: any,
    @Query('productId') productId?: string,
    @Query('status') status?: string,
    @Query('standard') standard?: string,
  ): Promise<LifeCycleAssessment[]> {
    return this.service.getLCAs(req.user.organization_id, { productId, status, standard });
  }

  // ==================== CARBON CREDITS ====================

  @Post('carbon-credits')
  @Roles('admin', 'sustainability_manager', 'finance_manager')
  @ApiOperation({ summary: 'Create a new Carbon Credit record' })
  @ApiResponse({ status: 201, type: CarbonCredit })
  async createCarbonCredit(
    @Request() req: any,
    @Body() data: {
      project_id: string;
      projectName: string;
      projectDescription?: string;
      registry: string;
      serialNumber: string;
      vintage: number;
      quantityTonsCo2e: number;
      projectDetails: CarbonCredit['project_details'];
      purchaseDetails?: CarbonCredit['purchase_details'];
      qualityAttributes?: CarbonCredit['quality_attributes'];
      linkedDppId?: string;
    },
  ): Promise<CarbonCredit> {
    return this.service.createCarbonCredit(req.user.organization_id, req.user.sub, data);
  }

  @Patch('carbon-credits/:id/retire')
  @Roles('admin', 'sustainability_manager', 'finance_manager')
  @ApiOperation({ summary: 'Retire a Carbon Credit' })
  @ApiResponse({ status: 200, type: CarbonCredit })
  async retireCarbonCredit(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: {
      quantity_tons_co2e: number;
      retirementReason: string;
      beneficiary?: string;
    },
  ): Promise<CarbonCredit> {
    return this.service.retireCarbonCredit(req.user.organization_id, req.user.sub, id, data);
  }

  @Get('carbon-credits')
  @Roles('admin', 'sustainability_manager', 'finance_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all Carbon Credits' })
  @ApiQuery({ name: 'status', required: false, enum: CarbonCreditStatus })
  @ApiQuery({ name: 'projectId', required: false })
  @ApiQuery({ name: 'vintage', required: false, type: Number })
  @ApiResponse({ status: 200, type: [CarbonCredit] })
  async getCarbonCredits(
    @Request() req: any,
    @Query('status') status?: CarbonCreditStatus,
    @Query('projectId') projectId?: string,
    @Query('vintage') vintage?: number,
  ): Promise<CarbonCredit[]> {
    return this.service.getCarbonCredits(req.user.organization_id, { status, projectId, vintage });
  }

  // ==================== CIRCULAR SUPPLY CHAIN NODES ====================

  @Post('nodes')
  @Roles('admin', 'sustainability_manager', 'operations_manager', 'supply_chain_manager')
  @ApiOperation({ summary: 'Create a new Circular Supply Chain Node' })
  @ApiResponse({ status: 201, type: CircularSupplyChainNode })
  async createSupplyChainNode(
    @Request() req: any,
    @Body() data: {
      name: string;
      nodeType: CircularSupplyChainNode['node_type'];
      location: CircularSupplyChainNode['location'];
      capacity: CircularSupplyChainNode['capacity'];
      certifications?: CircularSupplyChainNode['certifications'];
      environmentalPerformance: CircularSupplyChainNode['environmental_performance'];
      economics?: CircularSupplyChainNode['economics'];
      partnerships?: CircularSupplyChainNode['partnerships'];
      supplierProfileId?: string;
    },
  ): Promise<CircularSupplyChainNode> {
    return this.service.createSupplyChainNode(req.user.organization_id, req.user.sub, data);
  }

  @Get('nodes')
  @Roles('admin', 'sustainability_manager', 'operations_manager', 'supply_chain_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all Circular Supply Chain Nodes' })
  @ApiQuery({ name: 'nodeType', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, type: [CircularSupplyChainNode] })
  async getSupplyChainNodes(
    @Request() req: any,
    @Query('nodeType') nodeType?: string,
    @Query('status') status?: string,
  ): Promise<CircularSupplyChainNode[]> {
    return this.service.getSupplyChainNodes(req.user.organization_id, { nodeType, status });
  }

  // ==================== MATERIAL FLOWS ====================

  @Post('material-flows')
  @Roles('admin', 'sustainability_manager', 'operations_manager', 'supply_chain_manager')
  @ApiOperation({ summary: 'Record a Material Flow' })
  @ApiResponse({ status: 201, type: CircularMaterialFlow })
  async recordMaterialFlow(
    @Request() req: any,
    @Body() data: {
      from_node_id: string;
      toNodeId: string;
      materialType: MaterialType;
      materialGrade?: string;
      quantityTons: number;
      quality: CircularMaterialFlow['quality'];
      logistics: CircularMaterialFlow['logistics'];
      processing?: CircularMaterialFlow['processing'];
      traceability?: CircularMaterialFlow['traceability'];
      timestamp?: Date;
    },
  ): Promise<CircularMaterialFlow> {
    return this.service.recordMaterialFlow(req.user.organization_id, req.user.sub, data);
  }

  @Get('material-flows')
  @Roles('admin', 'sustainability_manager', 'operations_manager', 'supply_chain_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all Material Flows' })
  @ApiQuery({ name: 'fromNodeId', required: false })
  @ApiQuery({ name: 'toNodeId', required: false })
  @ApiQuery({ name: 'materialType', required: false, enum: MaterialType })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiResponse({ status: 200, type: [CircularMaterialFlow] })
  async getMaterialFlows(
    @Request() req: any,
    @Query('fromNodeId') fromNodeId?: string,
    @Query('toNodeId') toNodeId?: string,
    @Query('materialType') materialType?: MaterialType,
    @Query('fromDate') fromDate?: Date,
    @Query('toDate') toDate?: Date,
  ): Promise<CircularMaterialFlow[]> {
    return this.service.getMaterialFlows(req.user.organization_id, { fromNodeId, toNodeId, materialType, fromDate, toDate });
  }

  // ==================== INDUSTRIAL SYMBIOSIS ====================

  @Post('symbiosis')
  @Roles('admin', 'sustainability_manager', 'supply_chain_manager')
  @ApiOperation({ summary: 'Create an Industrial Symbiosis Exchange' })
  @ApiResponse({ status: 201, type: IndustrialSymbiosisExchange })
  async createSymbiosisExchange(
    @Request() req: any,
    @Body() data: {
      provider_node_id: string;
      receiverNodeId: string;
      name: string;
      description?: string;
      resourceType: MaterialType;
      resourceName?: string;
      annualQuantityTons: number;
      resourceSpecifications: IndustrialSymbiosisExchange['resource_specifications'];
      benefits: IndustrialSymbiosisExchange['benefits'];
      agreement?: IndustrialSymbiosisExchange['agreement'];
    },
  ): Promise<IndustrialSymbiosisExchange> {
    return this.service.createSymbiosisExchange(req.user.organization_id, req.user.sub, data);
  }

  @Get('symbiosis')
  @Roles('admin', 'sustainability_manager', 'supply_chain_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all Industrial Symbiosis Exchanges' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'providerNodeId', required: false })
  @ApiQuery({ name: 'receiverNodeId', required: false })
  @ApiResponse({ status: 200, type: [IndustrialSymbiosisExchange] })
  async getSymbiosisExchanges(
    @Request() req: any,
    @Query('status') status?: string,
    @Query('providerNodeId') providerNodeId?: string,
    @Query('receiverNodeId') receiverNodeId?: string,
  ): Promise<IndustrialSymbiosisExchange[]> {
    return this.service.getSymbiosisExchanges(req.user.organization_id, { status, providerNodeId, receiverNodeId });
  }

  // ==================== KPIs ====================

  @Post('kpis')
  @Roles('admin', 'sustainability_manager', 'finance_manager', 'operations_manager')
  @ApiOperation({ summary: 'Record a Circular Economy KPI' })
  @ApiResponse({ status: 201, type: CircularEconomyKPI })
  async recordKPI(
    @Request() req: any,
    @Body() data: {
      kpi_type: CircularEconomyKPI['kpi_type'];
      kpiName: string;
      value: number;
      unit: string;
      periodStart: Date;
      periodEnd: Date;
      breakdown?: CircularEconomyKPI['breakdown'];
      targets?: CircularEconomyKPI['targets'];
      methodology?: CircularEconomyKPI['methodology'];
    },
  ): Promise<CircularEconomyKPI> {
    return this.service.recordKPI(req.user.organization_id, req.user.sub, data);
  }

  @Get('kpis')
  @Roles('admin', 'sustainability_manager', 'finance_manager', 'operations_manager', 'viewer')
  @ApiOperation({ summary: 'Get all Circular Economy KPIs' })
  @ApiQuery({ name: 'kpiType', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiResponse({ status: 200, type: [CircularEconomyKPI] })
  async getKPIs(
    @Request() req: any,
    @Query('kpiType') kpiType?: string,
    @Query('fromDate') fromDate?: Date,
    @Query('toDate') toDate?: Date,
  ): Promise<CircularEconomyKPI[]> {
    return this.service.getKPIs(req.user.organization_id, { kpiType, fromDate, toDate });
  }

  @Get('indicators')
  @Roles('admin', 'sustainability_manager', 'finance_manager', 'operations_manager', 'viewer')
  @ApiOperation({ summary: 'Calculate Circularity Indicators for a period' })
  @ApiQuery({ name: 'periodStart', required: true })
  @ApiQuery({ name: 'periodEnd', required: true })
  @ApiResponse({ status: 200 })
  async calculateIndicators(
    @Request() req: any,
    @Query('periodStart') periodStart: Date,
    @Query('periodEnd') periodEnd: Date,
  ): Promise<{
    materialCircularityIndicator: number;
    recycledInputRate: number;
    recyclingRate: number;
    reuseRate: number;
    wasteDiversionRate: number;
    carbonFootprintReduction: number;
  }> {
    return this.service.calculateCircularityIndicators(req.user.organization_id, periodStart, periodEnd);
  }
}
