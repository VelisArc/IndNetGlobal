import {
  Controller,
  All,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  Res,
  Next,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { GraphQLGatewayService } from './graphql-gateway.service';
import { SchemaRegistryService } from './schema-registry.service';
import { FederationService } from './federation.service';
import { SubgraphManagerService } from './subgraph-manager.service';
import { SubgraphConfig, SubgraphHealth } from './interfaces';
import * as __decoratedTypes0 from './interfaces';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}

@ApiTags('graphql-gateway')
@ApiBearerAuth()
@Controller('api/v1/private/graphql-gateway')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class GraphQLGatewayController {
  constructor(
    private readonly gatewayService: GraphQLGatewayService,
    private readonly schemaRegistry: SchemaRegistryService,
    private readonly federationService: FederationService,
    private readonly subgraphManager: SubgraphManagerService,
  ) {}

  @All('graphql')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'developer')
  @ApiOperation({ summary: 'Execute a GraphQL request through Apollo Federation' })
  handleGraphQLRequest(
    @Req() request: Request,
    @Res() response: Response,
    @Next() next: NextFunction,
  ) {
    return this.gatewayService.getMiddleware()(request, response, next);
  }

  private getActor(user: User): Actor {
    return {
      id: user.id,
      organization_id: user.organization_id,
      role: user.role,
      first_name: user.first_name,
      last_name: user.last_name,
    };
  }

  // ============ GATEWAY OPERATIONS ============

  @Post('execute')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'developer')
  @ApiOperation({ summary: 'Execute GraphQL operation through gateway' })
  @HttpCode(HttpStatus.OK)
  async executeOperation(
    @CurrentUser() user: User,
    @Body() operation: {
      query: string;
      variables?: Record<string, any>;
      operationName?: string;
      context?: Record<string, any>;
    }
  ) {
    return this.gatewayService.executeOperation({
      ...operation,
      context: {
        ...operation.context,
        userId: this.getActor(user).id,
        organizationId: this.getActor(user).organization_id,
      },
    });
  }

  @Get('health')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer')
  @ApiOperation({ summary: 'Check gateway and subgraph health' })
  async checkHealth() {
    const subgraphHealth = await this.gatewayService.checkSubgraphHealth();
    const metrics = this.gatewayService.getMetrics();

    return {
      gateway: 'healthy',
      subgraphs: subgraphHealth,
      metrics,
      timestamp: new Date(),
    };
  }

  @Get('metrics')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer')
  @ApiOperation({ summary: 'Get gateway metrics' })
  async getMetrics() {
    return this.gatewayService.getMetrics();
  }

  @Get('supergraph')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer', 'developer')
  @ApiOperation({ summary: 'Get composed supergraph SDL' })
  async getSupergraph() {
    const sdl = await this.federationService.getSupergraphSDL();
    return { sdl };
  }

  @Post('refresh')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin')
  @ApiOperation({ summary: 'Refresh gateway composition' })
  @HttpCode(HttpStatus.OK)
  async refreshGateway() {
    await this.gatewayService.refreshGateway();
    return { success: true, message: 'Gateway refreshed' };
  }

  // ============ SUBGRAPH MANAGEMENT ============

  @Get('subgraphs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer')
  @ApiOperation({ summary: 'List all subgraphs' })
  async listSubgraphs() {
    return this.subgraphManager.getAllSubgraphs();
  }

  @Get('subgraphs/active')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer')
  @ApiOperation({ summary: 'List active subgraphs' })
  async listActiveSubgraphs() {
    return this.subgraphManager.getActiveSubgraphs();
  }

  @Get('subgraphs/:name')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer')
  @ApiOperation({ summary: 'Get subgraph details' })
  @ApiParam({ name: 'name', description: 'Subgraph name' })
  async getSubgraph(@Param('name') name: string) {
    return this.subgraphManager.getSubgraph(name);
  }

  @Post('subgraphs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin')
  @ApiOperation({ summary: 'Register new subgraph' })
  async registerSubgraph(
    @CurrentUser() user: User,
    @Body() config: __decoratedTypes0.SubgraphConfig
  ) {
    const subgraph = await this.subgraphManager.registerSubgraph(config);
    await this.gatewayService.refreshGateway();
    return subgraph;
  }

  @Put('subgraphs/:name')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin')
  @ApiOperation({ summary: 'Update subgraph configuration' })
  @ApiParam({ name: 'name', description: 'Subgraph name' })
  async updateSubgraph(
    @CurrentUser() user: User,
    @Param('name') name: string,
    @Body() updates: Partial<SubgraphConfig>
  ) {
    const subgraph = await this.subgraphManager.updateSubgraph(name, updates);
    if (subgraph) await this.gatewayService.refreshGateway();
    return subgraph;
  }

  @Delete('subgraphs/:name')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin')
  @ApiOperation({ summary: 'Unregister subgraph' })
  @ApiParam({ name: 'name', description: 'Subgraph name' })
  @HttpCode(HttpStatus.OK)
  async unregisterSubgraph(@Param('name') name: string) {
    await this.subgraphManager.unregisterSubgraph(name);
    await this.gatewayService.refreshGateway();
    return { success: true, name };
  }

  @Get('subgraphs/:name/health')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer')
  @ApiOperation({ summary: 'Get subgraph health' })
  @ApiParam({ name: 'name', description: 'Subgraph name' })
  async getSubgraphHealth(@Param('name') name: string) {
    return this.subgraphManager.getHealth(name);
  }

  @Get('subgraphs/:name/metrics')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer')
  @ApiOperation({ summary: 'Get subgraph metrics' })
  @ApiParam({ name: 'name', description: 'Subgraph name' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async getSubgraphMetrics(
    @Param('name') name: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.subgraphManager.getMetrics(name, new Date(from), new Date(to));
  }

  @Get('subgraphs/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer')
  @ApiOperation({ summary: 'Get subgraph statistics' })
  async getSubgraphStats() {
    return this.subgraphManager.getSubgraphStats();
  }

  @Post('subgraphs/:name/schema')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin')
  @ApiOperation({ summary: 'Update subgraph schema' })
  @ApiParam({ name: 'name', description: 'Subgraph name' })
  async updateSubgraphSchema(
    @CurrentUser() user: User,
    @Param('name') name: string,
    @Body() body: { schema: string }
  ) {
    await this.subgraphManager.updateSchema(name, body.schema);
    await this.gatewayService.refreshGateway();
    return { success: true, name };
  }

  // ============ SCHEMA REGISTRY ============

  @Get('schemas')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer', 'developer')
  @ApiOperation({ summary: 'List schema versions' })
  @ApiQuery({ name: 'subgraphName', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listSchemaVersions(
    @Query('subgraphName') subgraphName?: string,
    @Query('limit') limit?: number,
  ) {
    if (subgraphName) {
      return this.schemaRegistry.getSchemaHistory(subgraphName, limit || 50);
    }
    // Would return all schemas - simplified
    return [];
  }

  @Get('schemas/:subgraphName/latest')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer', 'developer')
  @ApiOperation({ summary: 'Get latest schema for subgraph' })
  @ApiParam({ name: 'subgraphName', description: 'Subgraph name' })
  async getLatestSchema(@Param('subgraphName') subgraphName: string) {
    return this.schemaRegistry.getLatestSchema(subgraphName);
  }

  @Get('schemas/:subgraphName/:version')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer', 'developer')
  @ApiOperation({ summary: 'Get specific schema version' })
  @ApiParam({ name: 'subgraphName', description: 'Subgraph name' })
  @ApiParam({ name: 'version', description: 'Schema version' })
  async getSchemaVersion(
    @Param('subgraphName') subgraphName: string,
    @Param('version') version: number,
  ) {
    return this.schemaRegistry.getSchemaVersion(subgraphName, version);
  }

  @Post('schemas/check')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'developer')
  @ApiOperation({ summary: 'Check schema for breaking changes' })
  async checkSchema(
    @CurrentUser() user: User,
    @Body() body: {
      subgraphName: string;
      oldSchema: string;
      newSchema: string;
    }
  ) {
    return this.schemaRegistry.checkSchemaChanges(body.oldSchema, body.newSchema);
  }

  @Post('schemas/:subgraphName/rollback')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin')
  @ApiOperation({ summary: 'Rollback schema to previous version' })
  @ApiParam({ name: 'subgraphName', description: 'Subgraph name' })
  @ApiQuery({ name: 'targetVersion', required: true, type: Number })
  async rollbackSchema(
    @CurrentUser() user: User,
    @Param('subgraphName') subgraphName: string,
    @Query('targetVersion') targetVersion: number,
  ) {
    return this.schemaRegistry.rollbackSchema(subgraphName, targetVersion);
  }

  @Get('schemas/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer')
  @ApiOperation({ summary: 'Get schema registry statistics' })
  async getSchemaStats() {
    return this.schemaRegistry.getSchemaStats();
  }

  // ============ FEDERATION ============

  @Get('federation/validate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'developer')
  @ApiOperation({ summary: 'Validate federation composition' })
  async validateFederation() {
    const subgraphs = await this.subgraphManager.getActiveSubgraphs();
    return this.federationService.validateComposition(subgraphs);
  }

  @Get('federation/errors')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer')
  @ApiOperation({ summary: 'Get composition errors' })
  async getCompositionErrors() {
    return this.federationService.getCompositionErrors();
  }

  @Get('federation/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'gateway_admin', 'gateway_viewer')
  @ApiOperation({ summary: 'Get federation statistics' })
  async getFederationStats() {
    return this.federationService.getFederationStats();
  }
}
