import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { FederationGatewayService } from '../services/federation-gateway.service';
import {
  CreateGatewayDto,
  UpdateGatewayDto,
  GatewayQueryDto,
  CreateSubgraphDto,
  UpdateSubgraphDto,
  CreatePolicyDto,
  UpdatePolicyDto,
  CompositionRequestDto,
  QueryExecutionDto,
} from '../dto/federation-gateway.dto';

@ApiTags('GraphQL Federation Gateway')
@ApiBearerAuth()
@Controller('graphql/federation')
export class FederationGatewayController {
  constructor(private readonly gatewayService: FederationGatewayService) {}

  // ==================== GATEWAY ENDPOINTS ====================

  @Post('gateways')
  @ApiOperation({ summary: 'Create a new GraphQL federation gateway' })
  @ApiResponse({ status: 201, description: 'Gateway created successfully' })
  @ApiResponse({ status: 409, description: 'Gateway with this name already exists' })
  async createGateway(@Body() dto: CreateGatewayDto) {
    return this.gatewayService.createGateway(dto);
  }

  @Get('gateways')
  @ApiOperation({ summary: 'List federation gateways with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of gateways' })
  async listGateways(@Query() query: GatewayQueryDto) {
    return this.gatewayService.listGateways(query);
  }

  @Get('gateways/:id')
  @ApiOperation({ summary: 'Get a gateway by ID' })
  @ApiParam({ name: 'id', description: 'Gateway ID' })
  @ApiResponse({ status: 200, description: 'Gateway details with subgraphs and policies' })
  @ApiResponse({ status: 404, description: 'Gateway not found' })
  async getGateway(@Param('id', ParseUUIDPipe) id: string) {
    return this.gatewayService.getGateway(id);
  }

  @Get('gateways/:id/statistics')
  @ApiOperation({ summary: 'Get gateway statistics and metrics' })
  @ApiParam({ name: 'id', description: 'Gateway ID' })
  @ApiResponse({ status: 200, description: 'Gateway statistics' })
  async getGatewayStatistics(@Param('id', ParseUUIDPipe) id: string) {
    return this.gatewayService.getGatewayStatistics(id);
  }

  @Get('gateways/:id/supergraph')
  @ApiOperation({ summary: 'Get the composed supergraph SDL' })
  @ApiParam({ name: 'id', description: 'Gateway ID' })
  @ApiResponse({ status: 200, description: 'Supergraph SDL' })
  async getSupergraphSdl(@Param('id', ParseUUIDPipe) id: string) {
    const sdl = await this.gatewayService.getSupergraphSdl(id);
    return { supergraphSdl: sdl };
  }

  @Put('gateways/:id')
  @ApiOperation({ summary: 'Update a gateway' })
  @ApiParam({ name: 'id', description: 'Gateway ID' })
  @ApiResponse({ status: 200, description: 'Gateway updated successfully' })
  @ApiResponse({ status: 404, description: 'Gateway not found' })
  async updateGateway(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGatewayDto
  ) {
    return this.gatewayService.updateGateway(id, dto);
  }

  @Delete('gateways/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a gateway (soft delete by default)' })
  @ApiParam({ name: 'id', description: 'Gateway ID' })
  @ApiQuery({ name: 'hardDelete', required: false, type: Boolean })
  @ApiResponse({ status: 204, description: 'Gateway deleted successfully' })
  @ApiResponse({ status: 404, description: 'Gateway not found' })
  async deleteGateway(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('hardDelete', new DefaultValuePipe(false), ParseIntPipe) hardDelete: boolean
  ) {
    return this.gatewayService.deleteGateway(id, hardDelete);
  }

  // ==================== SUBGRAPH ENDPOINTS ====================

  @Post('gateways/:gatewayId/subgraphs')
  @ApiOperation({ summary: 'Create a new subgraph in a gateway' })
  @ApiParam({ name: 'gatewayId', description: 'Gateway ID' })
  @ApiResponse({ status: 201, description: 'Subgraph created successfully' })
  @ApiResponse({ status: 409, description: 'Subgraph with this name already exists' })
  @ApiResponse({ status: 400, description: 'Invalid schema SDL' })
  async createSubgraph(
    @Param('gatewayId', ParseUUIDPipe) gatewayId: string,
    @Body() dto: CreateSubgraphDto
  ) {
    return this.gatewayService.createSubgraph({ ...dto, gatewayId });
  }

  @Get('gateways/:gatewayId/subgraphs')
  @ApiOperation({ summary: 'List subgraphs in a gateway' })
  @ApiParam({ name: 'gatewayId', description: 'Gateway ID' })
  @ApiQuery({ name: 'status', required: false, enum: ['active', 'inactive', 'degraded', 'composing'] })
  @ApiResponse({ status: 200, description: 'List of subgraphs' })
  async listSubgraphs(
    @Param('gatewayId', ParseUUIDPipe) gatewayId: string,
    @Query('status') status?: string,
  ) {
    return this.gatewayService.listSubgraphs(gatewayId, { status });
  }

  @Get('subgraphs/:id')
  @ApiOperation({ summary: 'Get a subgraph by ID' })
  @ApiParam({ name: 'id', description: 'Subgraph ID' })
  @ApiResponse({ status: 200, description: 'Subgraph details' })
  @ApiResponse({ status: 404, description: 'Subgraph not found' })
  async getSubgraph(@Param('id', ParseUUIDPipe) id: string) {
    return this.gatewayService.getSubgraph(id);
  }

  @Put('subgraphs/:id')
  @ApiOperation({ summary: 'Update a subgraph' })
  @ApiParam({ name: 'id', description: 'Subgraph ID' })
  @ApiResponse({ status: 200, description: 'Subgraph updated successfully' })
  @ApiResponse({ status: 404, description: 'Subgraph not found' })
  async updateSubgraph(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubgraphDto
  ) {
    return this.gatewayService.updateSubgraph(id, dto);
  }

  @Post('subgraphs/:id/health')
  @ApiOperation({ summary: 'Check subgraph health' })
  @ApiParam({ name: 'id', description: 'Subgraph ID' })
  @ApiResponse({ status: 200, description: 'Health check result' })
  async checkSubgraphHealth(@Param('id', ParseUUIDPipe) id: string) {
    return this.gatewayService.checkSubgraphHealth(id);
  }

  @Delete('subgraphs/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a subgraph (soft delete by default)' })
  @ApiParam({ name: 'id', description: 'Subgraph ID' })
  @ApiQuery({ name: 'hardDelete', required: false, type: Boolean })
  @ApiResponse({ status: 204, description: 'Subgraph deleted successfully' })
  @ApiResponse({ status: 404, description: 'Subgraph not found' })
  async deleteSubgraph(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('hardDelete', new DefaultValuePipe(false), ParseIntPipe) hardDelete: boolean
  ) {
    return this.gatewayService.deleteSubgraph(id, hardDelete);
  }

  // ==================== POLICY ENDPOINTS ====================

  @Post('gateways/:gatewayId/policies')
  @ApiOperation({ summary: 'Create a new federation policy' })
  @ApiParam({ name: 'gatewayId', description: 'Gateway ID' })
  @ApiResponse({ status: 201, description: 'Policy created successfully' })
  @ApiResponse({ status: 409, description: 'Policy with this name already exists' })
  async createPolicy(
    @Param('gatewayId', ParseUUIDPipe) gatewayId: string,
    @Body() dto: CreatePolicyDto
  ) {
    return this.gatewayService.createPolicy({ ...dto, gatewayId });
  }

  @Get('gateways/:gatewayId/policies')
  @ApiOperation({ summary: 'List policies for a gateway' })
  @ApiParam({ name: 'gatewayId', description: 'Gateway ID' })
  @ApiResponse({ status: 200, description: 'List of policies ordered by priority' })
  async listPolicies(@Param('gatewayId', ParseUUIDPipe) gatewayId: string) {
    return this.gatewayService.listPolicies(gatewayId);
  }

  @Get('policies/:id')
  @ApiOperation({ summary: 'Get a policy by ID' })
  @ApiParam({ name: 'id', description: 'Policy ID' })
  @ApiResponse({ status: 200, description: 'Policy details' })
  @ApiResponse({ status: 404, description: 'Policy not found' })
  async getPolicy(@Param('id', ParseUUIDPipe) id: string) {
    return this.gatewayService.getPolicy(id);
  }

  @Put('policies/:id')
  @ApiOperation({ summary: 'Update a policy' })
  @ApiParam({ name: 'id', description: 'Policy ID' })
  @ApiResponse({ status: 200, description: 'Policy updated successfully' })
  @ApiResponse({ status: 404, description: 'Policy not found' })
  async updatePolicy(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePolicyDto
  ) {
    return this.gatewayService.updatePolicy(id, dto);
  }

  @Delete('policies/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a policy (soft delete by default)' })
  @ApiParam({ name: 'id', description: 'Policy ID' })
  @ApiQuery({ name: 'hardDelete', required: false, type: Boolean })
  @ApiResponse({ status: 204, description: 'Policy deleted successfully' })
  @ApiResponse({ status: 404, description: 'Policy not found' })
  async deletePolicy(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('hardDelete', new DefaultValuePipe(false), ParseIntPipe) hardDelete: boolean
  ) {
    return this.gatewayService.deletePolicy(id, hardDelete);
  }

  // ==================== COMPOSITION ENDPOINTS ====================

  @Post('gateways/:id/compose')
  @ApiOperation({ summary: 'Trigger gateway composition' })
  @ApiParam({ name: 'id', description: 'Gateway ID' })
  @ApiResponse({ status: 200, description: 'Composition result' })
  async composeGateway(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompositionRequestDto
  ) {
    return this.gatewayService.composeGateway(id, { ...dto, gatewayId: id });
  }

  // ==================== QUERY EXECUTION ENDPOINTS ====================

  @Post('gateways/:id/query')
  @ApiOperation({ summary: 'Execute a GraphQL query against the gateway' })
  @ApiParam({ name: 'id', description: 'Gateway ID' })
  @ApiResponse({ status: 200, description: 'Query execution result' })
  @ApiResponse({ status: 400, description: 'Invalid query or gateway not active' })
  async executeQuery(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QueryExecutionDto
  ) {
    return this.gatewayService.executeQuery({ ...dto, gatewayId: id });
  }

  @Get('gateways/:id/metrics')
  @ApiOperation({ summary: 'Get gateway metrics' })
  @ApiParam({ name: 'id', description: 'Gateway ID' })
  @ApiQuery({ name: 'since', required: false, type: String, description: 'ISO date string' })
  @ApiQuery({ name: 'until', required: false, type: String, description: 'ISO date string' })
  @ApiQuery({ name: 'operationName', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Gateway metrics' })
  async getGatewayMetrics(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('since') since?: string,
    @Query('until') until?: string,
    @Query('operationName') operationName?: string,
    @Query('limit', new DefaultValuePipe(1000), ParseIntPipe) limit?: number,
  ) {
    return this.gatewayService.getGatewayMetrics(id, {
      since: since ? new Date(since) : undefined,
      until: until ? new Date(until) : undefined,
      operationName,
      limit,
    });
  }
}