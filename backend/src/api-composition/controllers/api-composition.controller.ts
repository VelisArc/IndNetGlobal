import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { ApiCompositionService } from '../services/api-composition.service';
import {
  CreateSubgraphDto,
  UpdateSubgraphDto,
  SubgraphFilterDto,
  CreateCompositionDto,
  UpdateCompositionDto,
  CompositionFilterDto,
  CreateGatewayDto,
  UpdateGatewayDto,
  GatewayFilterDto,
  CreatePolicyDto,
  UpdatePolicyDto,
  PolicyFilterDto,
  CreateRouteDto,
  UpdateRouteDto,
  SchemaChangeFilterDto,
  AnalyticsFilterDto,
  CreateDocumentationDto,
} from '../dto/api-composition.dto';

@ApiTags('API Composition (GraphQL Federation)')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('api-composition')
export class ApiCompositionController {
  constructor(private readonly apiCompositionService: ApiCompositionService) {}

  // ==================== SUBGRAPHS ====================

  @Post('subgraphs')
  @ApiOperation({ summary: 'Register a new GraphQL subgraph' })
  @ApiResponse({ status: 201, description: 'Subgraph registered successfully' })
  async createSubgraph(
    @Request() req: any,
    @Body() dto: CreateSubgraphDto,
  ) {
    return this.apiCompositionService.createSubgraph(req.user.organizationId, req.user.id, dto);
  }

  @Get('subgraphs')
  @ApiOperation({ summary: 'Get registered subgraphs' })
  @ApiResponse({ status: 200, description: 'Subgraphs retrieved successfully' })
  async getSubgraphs(
    @Request() req: any,
    @Query() filter: SubgraphFilterDto,
  ) {
    return this.apiCompositionService.getSubgraphs(req.user.organizationId, filter);
  }

  @Get('subgraphs/:id')
  @ApiOperation({ summary: 'Get a subgraph by ID' })
  @ApiResponse({ status: 200, description: 'Subgraph retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Subgraph not found' })
  async getSubgraphById(@Request() req: any, @Param('id') id: string) {
    return this.apiCompositionService.getSubgraphById(id, req.user.organizationId);
  }

  @Put('subgraphs/:id')
  @ApiOperation({ summary: 'Update a subgraph' })
  @ApiResponse({ status: 200, description: 'Subgraph updated successfully' })
  @ApiResponse({ status: 404, description: 'Subgraph not found' })
  async updateSubgraph(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateSubgraphDto,
  ) {
    return this.apiCompositionService.updateSubgraph(id, req.user.organizationId, dto);
  }

  @Put('subgraphs/:id/schema')
  @ApiOperation({ summary: 'Update subgraph schema' })
  @ApiResponse({ status: 200, description: 'Schema updated successfully' })
  @ApiResponse({ status: 404, description: 'Subgraph not found' })
  async updateSubgraphSchema(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { schema: string; schemaSDL?: Record<string, any> },
  ) {
    return this.apiCompositionService.updateSubgraphSchema(
      id,
      req.user.organizationId,
      body.schema,
      body.schemaSDL,
    );
  }

  @Post('subgraphs/:id/health')
  @ApiOperation({ summary: 'Check subgraph health' })
  @ApiResponse({ status: 200, description: 'Health check completed' })
  async checkSubgraphHealth(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.apiCompositionService.checkSubgraphHealth(id, req.user.organizationId);
  }

  @Delete('subgraphs/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a subgraph' })
  @ApiResponse({ status: 204, description: 'Subgraph deleted successfully' })
  @ApiResponse({ status: 400, description: 'Subgraph used in active compositions' })
  @ApiResponse({ status: 404, description: 'Subgraph not found' })
  async deleteSubgraph(@Request() req: any, @Param('id') id: string) {
    return this.apiCompositionService.deleteSubgraph(id, req.user.organizationId);
  }

  // ==================== COMPOSITIONS ====================

  @Post('compositions')
  @ApiOperation({ summary: 'Create a new schema composition' })
  @ApiResponse({ status: 201, description: 'Composition created successfully' })
  async createComposition(
    @Request() req: any,
    @Body() dto: CreateCompositionDto,
  ) {
    return this.apiCompositionService.createComposition(req.user.organizationId, req.user.id, dto);
  }

  @Get('compositions')
  @ApiOperation({ summary: 'Get schema compositions' })
  @ApiResponse({ status: 200, description: 'Compositions retrieved successfully' })
  async getCompositions(
    @Request() req: any,
    @Query() filter: CompositionFilterDto,
  ) {
    return this.apiCompositionService.getCompositions(req.user.organizationId, filter);
  }

  @Get('compositions/:id')
  @ApiOperation({ summary: 'Get a composition by ID' })
  @ApiResponse({ status: 200, description: 'Composition retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Composition not found' })
  async getCompositionById(@Request() req: any, @Param('id') id: string) {
    return this.apiCompositionService.getCompositionById(id, req.user.organizationId);
  }

  @Post('compositions/:id/compose')
  @ApiOperation({ summary: 'Compose the federated schema' })
  @ApiResponse({ status: 200, description: 'Schema composed successfully' })
  @ApiResponse({ status: 400, description: 'Composition failed' })
  async composeSchema(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.apiCompositionService.composeSchema(id, req.user.organizationId);
  }

  @Post('compositions/:id/publish')
  @ApiOperation({ summary: 'Publish a composed schema' })
  @ApiResponse({ status: 200, description: 'Composition published successfully' })
  @ApiResponse({ status: 400, description: 'Can only publish composed schemas' })
  async publishComposition(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.apiCompositionService.publishComposition(id, req.user.organizationId, req.user.id);
  }

  @Post('compositions/:id/rollback')
  @ApiOperation({ summary: 'Rollback to previous composition' })
  @ApiResponse({ status: 200, description: 'Composition rolled back successfully' })
  @ApiResponse({ status: 400, description: 'No previous composition to rollback to' })
  async rollbackComposition(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.apiCompositionService.rollbackComposition(id, req.user.organizationId);
  }

  @Put('compositions/:id')
  @ApiOperation({ summary: 'Update a composition' })
  @ApiResponse({ status: 200, description: 'Composition updated successfully' })
  @ApiResponse({ status: 400, description: 'Cannot update published composition' })
  @ApiResponse({ status: 404, description: 'Composition not found' })
  async updateComposition(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateCompositionDto,
  ) {
    return this.apiCompositionService.updateComposition(id, req.user.organizationId, dto);
  }

  @Delete('compositions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a composition' })
  @ApiResponse({ status: 204, description: 'Composition deleted successfully' })
  @ApiResponse({ status: 400, description: 'Cannot delete published composition' })
  @ApiResponse({ status: 404, description: 'Composition not found' })
  async deleteComposition(@Request() req: any, @Param('id') id: string) {
    return this.apiCompositionService.deleteComposition(id, req.user.organizationId);
  }

  // ==================== GATEWAYS ====================

  @Post('gateways')
  @ApiOperation({ summary: 'Create a new API gateway' })
  @ApiResponse({ status: 201, description: 'Gateway created successfully' })
  async createGateway(
    @Request() req: any,
    @Body() dto: CreateGatewayDto,
  ) {
    return this.apiCompositionService.createGateway(req.user.organizationId, req.user.id, dto);
  }

  @Get('gateways')
  @ApiOperation({ summary: 'Get API gateways' })
  @ApiResponse({ status: 200, description: 'Gateways retrieved successfully' })
  async getGateways(
    @Request() req: any,
    @Query() filter: GatewayFilterDto,
  ) {
    return this.apiCompositionService.getGateways(req.user.organizationId, filter);
  }

  @Get('gateways/:id')
  @ApiOperation({ summary: 'Get a gateway by ID' })
  @ApiResponse({ status: 200, description: 'Gateway retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Gateway not found' })
  async getGatewayById(@Request() req: any, @Param('id') id: string) {
    return this.apiCompositionService.getGatewayById(id, req.user.organizationId);
  }

  @Put('gateways/:id')
  @ApiOperation({ summary: 'Update a gateway' })
  @ApiResponse({ status: 200, description: 'Gateway updated successfully' })
  @ApiResponse({ status: 404, description: 'Gateway not found' })
  async updateGateway(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateGatewayDto,
  ) {
    return this.apiCompositionService.updateGateway(id, req.user.organizationId, dto);
  }

  @Post('gateways/:id/health')
  @ApiOperation({ summary: 'Check gateway health' })
  @ApiResponse({ status: 200, description: 'Health check completed' })
  async checkGatewayHealth(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.apiCompositionService.checkGatewayHealth(id, req.user.organizationId);
  }

  @Delete('gateways/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a gateway' })
  @ApiResponse({ status: 204, description: 'Gateway deleted successfully' })
  @ApiResponse({ status: 404, description: 'Gateway not found' })
  async deleteGateway(@Request() req: any, @Param('id') id: string) {
    return this.apiCompositionService.deleteGateway(id, req.user.organizationId);
  }

  // ==================== POLICIES ====================

  @Post('gateways/:gatewayId/policies')
  @ApiOperation({ summary: 'Create a gateway policy' })
  @ApiResponse({ status: 201, description: 'Policy created successfully' })
  async createPolicy(
    @Request() req: any,
    @Param('gatewayId') gatewayId: string,
    @Body() dto: CreatePolicyDto,
  ) {
    return this.apiCompositionService.createPolicy(gatewayId, req.user.organizationId, dto);
  }

  @Get('gateways/:gatewayId/policies')
  @ApiOperation({ summary: 'Get gateway policies' })
  @ApiResponse({ status: 200, description: 'Policies retrieved successfully' })
  async getPolicies(
    @Request() req: any,
    @Param('gatewayId') gatewayId: string,
    @Query() filter: PolicyFilterDto,
  ) {
    return this.apiCompositionService.getPolicies(gatewayId, req.user.organizationId, filter);
  }

  @Put('policies/:id')
  @ApiOperation({ summary: 'Update a policy' })
  @ApiResponse({ status: 200, description: 'Policy updated successfully' })
  @ApiResponse({ status: 404, description: 'Policy not found' })
  async updatePolicy(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdatePolicyDto,
  ) {
    return this.apiCompositionService.updatePolicy(id, req.user.organizationId, dto);
  }

  @Delete('policies/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a policy' })
  @ApiResponse({ status: 204, description: 'Policy deleted successfully' })
  @ApiResponse({ status: 404, description: 'Policy not found' })
  async deletePolicy(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.apiCompositionService.deletePolicy(id, req.user.organizationId);
  }

  // ==================== ROUTES ====================

  @Post('gateways/:gatewayId/routes')
  @ApiOperation({ summary: 'Create a gateway route' })
  @ApiResponse({ status: 201, description: 'Route created successfully' })
  async createRoute(
    @Request() req: any,
    @Param('gatewayId') gatewayId: string,
    @Body() dto: CreateRouteDto,
  ) {
    return this.apiCompositionService.createRoute(gatewayId, req.user.organizationId, dto);
  }

  @Get('gateways/:gatewayId/routes')
  @ApiOperation({ summary: 'Get gateway routes' })
  @ApiResponse({ status: 200, description: 'Routes retrieved successfully' })
  async getRoutes(
    @Request() req: any,
    @Param('gatewayId') gatewayId: string,
  ) {
    return this.apiCompositionService.getRoutes(gatewayId, req.user.organizationId);
  }

  @Put('routes/:id')
  @ApiOperation({ summary: 'Update a route' })
  @ApiResponse({ status: 200, description: 'Route updated successfully' })
  @ApiResponse({ status: 404, description: 'Route not found' })
  async updateRoute(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateRouteDto,
  ) {
    return this.apiCompositionService.updateRoute(id, req.user.organizationId, dto);
  }

  @Delete('routes/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a route' })
  @ApiResponse({ status: 204, description: 'Route deleted successfully' })
  @ApiResponse({ status: 404, description: 'Route not found' })
  async deleteRoute(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.apiCompositionService.deleteRoute(id, req.user.organizationId);
  }

  // ==================== SCHEMA CHANGES ====================

  @Get('schema-changes')
  @ApiOperation({ summary: 'Get schema changes' })
  @ApiResponse({ status: 200, description: 'Schema changes retrieved successfully' })
  async getSchemaChanges(
    @Request() req: any,
    @Query() filter: SchemaChangeFilterDto,
  ) {
    return this.apiCompositionService.getSchemaChanges(req.user.organizationId, filter);
  }

  // ==================== ANALYTICS ====================

  @Get('analytics')
  @ApiOperation({ summary: 'Get API mesh analytics' })
  @ApiResponse({ status: 200, description: 'Analytics retrieved successfully' })
  async getAnalytics(
    @Request() req: any,
    @Query() filter: AnalyticsFilterDto,
  ) {
    return this.apiCompositionService.getAnalytics(req.user.organizationId, filter);
  }

  // ==================== DOCUMENTATION ====================

  @Post('documentation')
  @ApiOperation({ summary: 'Create API documentation' })
  @ApiResponse({ status: 201, description: 'Documentation created successfully' })
  async createDocumentation(
    @Request() req: any,
    @Body() dto: CreateDocumentationDto,
  ) {
    return this.apiCompositionService.createDocumentation(req.user.organizationId, req.user.id, dto);
  }

  @Get('documentation')
  @ApiOperation({ summary: 'Get API documentation' })
  @ApiQuery({ name: 'subgraphId', required: false, type: String })
  @ApiQuery({ name: 'compositionId', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Documentation retrieved successfully' })
  async getDocumentation(
    @Request() req: any,
    @Query('subgraphId') subgraphId?: string,
    @Query('compositionId') compositionId?: string,
  ) {
    return this.apiCompositionService.getDocumentation(
      req.user.organizationId,
      subgraphId,
      compositionId,
    );
  }
}