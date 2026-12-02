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
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { ApiGovernanceService } from './api-governance.service';

@ApiTags('API Governance')
@Controller('api/v1/private/api-governance')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@ApiBearerAuth()
export class ApiGovernanceController {
  constructor(private readonly governanceService: ApiGovernanceService) {}

  // ============================================================
  // API Lifecycle Management
  // ============================================================

  @Get('apis')
  @Roles('owner', 'admin', 'api_manager', 'developer')
  @ApiOperation({ summary: 'List all APIs in the organization' })
  async listApis(@CurrentUser() user: User, @Query() query: any) {
    return this.governanceService.listApis(user.organization_id, query);
  }

  @Get('apis/:id')
  @Roles('owner', 'admin', 'api_manager', 'developer')
  @ApiOperation({ summary: 'Get API details by ID' })
  async getApi(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.governanceService.getApi(user.organization_id, id);
  }

  @Post('apis')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Create a new API definition' })
  async createApi(@CurrentUser() user: User, @Body() body: any) {
    return this.governanceService.createApi(user.organization_id, user.id, body);
  }

  @Put('apis/:id')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Update API definition' })
  async updateApi(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.governanceService.updateApi(user.organization_id, id, user.id, body);
  }

  @Delete('apis/:id')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Delete API definition' })
  async deleteApi(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.governanceService.deleteApi(user.organization_id, id, user.id);
  }

  @Post('apis/:id/publish')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Publish an API definition' })
  async publishApi(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.governanceService.publishApi(user.organization_id, id, user.id);
  }

  @Post('apis/:id/deprecate')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Deprecate an API definition' })
  async deprecateApi(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.governanceService.deprecateApi(user.organization_id, id, user.id);
  }

  // ============================================================
  // API Versions
  // ============================================================

  @Get('apis/:id/versions')
  @Roles('owner', 'admin', 'api_manager', 'developer')
  @ApiOperation({ summary: 'List API versions' })
  async listVersions(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.governanceService.listVersions(user.organization_id, id);
  }

  @Post('apis/:id/versions')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Create a new API version' })
  async createVersion(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) apiId: string, @Body() body: any) {
    return this.governanceService.createVersion(user.organization_id, apiId, user.id, body);
  }

  @Post('apis/:id/versions/:versionId/deprecate')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Deprecate an API version' })
  async deprecateVersion(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) apiId: string, @Param('versionId') versionId: string, @Body() body: any) {
    return this.governanceService.deprecateVersion(user.organization_id, apiId, versionId, user.id, body);
  }

  // ============================================================
  // API Contracts
  // ============================================================

  @Get('apis/:id/contracts')
  @Roles('owner', 'admin', 'api_manager', 'developer')
  @ApiOperation({ summary: 'Get API contracts' })
  async getContracts(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) apiId: string) {
    return this.governanceService.getContracts(user.organization_id, apiId);
  }

  @Post('apis/:id/contracts')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Create an API contract' })
  async createContract(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) apiId: string, @Body() body: any) {
    return this.governanceService.createContract(user.organization_id, apiId, user.id, body);
  }

  // ============================================================
  // API Policies
  // ============================================================

  @Get('policies')
  @Roles('owner', 'admin', 'api_manager', 'security')
  @ApiOperation({ summary: 'List API policies' })
  async listPolicies(@CurrentUser() user: User, @Query() query: any) {
    return this.governanceService.listPolicies(user.organization_id, query);
  }

  @Post('policies')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Create an API policy' })
  async createPolicy(@CurrentUser() user: User, @Body() body: any) {
    return this.governanceService.createPolicy(user.organization_id, user.id, body);
  }

  @Put('policies/:id')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Update API policy' })
  async updatePolicy(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.governanceService.updatePolicy(user.organization_id, id, user.id, body);
  }

  @Delete('policies/:id')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Delete API policy' })
  async deletePolicy(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.governanceService.deletePolicy(user.organization_id, id, user.id);
  }

  // ============================================================
  // API Analytics
  // ============================================================

  @Get('analytics')
  @Roles('owner', 'admin', 'api_manager', 'analytics_user')
  @ApiOperation({ summary: 'Get API analytics' })
  async getAnalytics(@CurrentUser() user: User, @Query() query: any) {
    return this.governanceService.getAnalytics(user.organization_id, query);
  }

  @Get('analytics/top-endpoints')
  @Roles('owner', 'admin', 'api_manager', 'analytics_user')
  @ApiOperation({ summary: 'Get top API endpoints by usage' })
  async getTopEndpoints(@CurrentUser() user: User, @Query('limit') limit?: string) {
    return this.governanceService.getTopEndpoints(user.organization_id, limit ? parseInt(limit, 10) : 10);
  }

  @Get('analytics/errors')
  @Roles('owner', 'admin', 'api_manager', 'analytics_user')
  @ApiOperation({ summary: 'Get API error analytics' })
  async getErrorAnalytics(@CurrentUser() user: User, @Query() query: any) {
    return this.governanceService.getErrorAnalytics(user.organization_id, query);
  }

  @Get('analytics/latency')
  @Roles('owner', 'admin', 'api_manager', 'analytics_user')
  @ApiOperation({ summary: 'Get API latency analytics' })
  async getLatencyAnalytics(@CurrentUser() user: User, @Query() query: any) {
    return this.governanceService.getLatencyAnalytics(user.organization_id, query);
  }

  @Get('analytics/tps')
  @Roles('owner', 'admin', 'api_manager', 'analytics_user')
  @ApiOperation({ summary: 'Get transactions per second analytics' })
  async getTpsAnalytics(@CurrentUser() user: User, @Query() query: any) {
    return this.governanceService.getTpsAnalytics(user.organization_id, query);
  }

  // ============================================================
  // API Health & Validation
  // ============================================================

  @Post('validate-api')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Validate API compliance' })
  async validateApi(@CurrentUser() user: User, @Body() body: { api_id: string }) {
    return this.governanceService.validateApi(user.organization_id, body.api_id);
  }

  @Get('health-checks')
  @Roles('owner', 'admin', 'api_manager', 'devops')
  @ApiOperation({ summary: 'Get API health checks' })
  async getHealthChecks(@CurrentUser() user: User) {
    return this.governanceService.getHealthChecks(user.organization_id);
  }

  @Post('health-checks/:apiId/test')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Run health check test for API' })
  async runHealthCheck(@CurrentUser() user: User, @Param('apiId', ParseUUIDPipe) apiId: string) {
    return this.governanceService.runHealthCheck(user.organization_id, apiId);
  }

  // ============================================================
  // API Documentation
  // ============================================================

  @Get('docs')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get API documentation index' })
  async getDocs(@CurrentUser() user: User, @Query() query: any) {
    return this.governanceService.getDocs(user.organization_id, query);
  }

  @Get('docs/:apiId/openapi.json')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get OpenAPI specification' })
  async getOpenApiSpec(@CurrentUser() user: User, @Param('apiId', ParseUUIDPipe) apiId: string) {
    return this.governanceService.getOpenApiSpec(user.organization_id, apiId);
  }

  // ============================================================
  // API Discovery
  // ============================================================

  @Get('discovery')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Discover APIs by tags and categories' })
  async discoverApis(@CurrentUser() user: User, @Query('tags') tags?: string, @Query('categories') categories?: string) {
    return this.governanceService.discoverApis(user.organization_id, {
      tags: tags?.split(','),
      categories: categories?.split(','),
    });
  }

  @Get('search')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Search APIs' })
  async searchApis(@CurrentUser() user: User, @Query('q') q: string) {
    return this.governanceService.searchApis(user.organization_id, q);
  }

  // ============================================================
  // Enhanced API Discovery
  // ============================================================

  @Get('discovery/catalog')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get API discovery catalog with filtering' })
  async getDiscoveryCatalog(
    @CurrentUser() user: User,
    @Query('tags') tags?: string,
    @Query('categories') categories?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.governanceService.getDiscoveryCatalog(user.organization_id, {
      tags: tags?.split(','),
      categories: categories?.split(','),
      search,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get('discovery/compatibility/:apiId')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Check API version compatibility' })
  async getApiCompatibility(
    @CurrentUser() user: User,
    @Param('apiId', ParseUUIDPipe) apiId: string,
    @Query('targetVersion') targetVersion?: string,
  ) {
    return this.governanceService.getApiCompatibility(user.organization_id, apiId, targetVersion);
  }

  @Get('usage-stats/:apiId')
  @Roles('owner', 'admin', 'api_manager', 'executor')
  @ApiOperation({ summary: 'Get API usage statistics' })
  async getApiUsageStats(
    @CurrentUser() user: User,
    @Param('apiId', ParseUUIDPipe) apiId: string,
    @Query('period') period?: '7d' | '30d' | '90d',
  ) {
    return this.governanceService.getApiUsageStats(user.organization_id, apiId, period);
  }

  @Get('endpoints/search')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Search API endpoints across all APIs' })
  async searchEndpoints(
    @CurrentUser() user: User,
    @Query('q') q: string,
    @Query('methods') methods?: string,
    @Query('status') status?: string,
  ) {
    return this.governanceService.searchEndpoints(user.organization_id, q, {
      methods: methods?.split(','),
      status,
    });
  }

  @Get('sdk-options/:apiId/:language')
  @Roles('owner', 'admin', 'api_manager', 'developer')
  @ApiOperation({ summary: 'Get SDK generation options for an API' })
  async getSdkGenerateOptions(
    @CurrentUser() user: User,
    @Param('apiId', ParseUUIDPipe) apiId: string,
    @Param('language') language: string,
  ) {
    return this.governanceService.getSdkGenerateOptions(user.organization_id, apiId, language);
  }

  @Get('health-status')
  @Roles('owner', 'admin', 'devops', 'developer')
  @ApiOperation({ summary: 'Get overall API health status' })
  async getHealthStatus(@CurrentUser() user: User) {
    return this.governanceService.getHealthStatus(user.organization_id);
  }

  @Get('lifecycle-metrics')
  @Roles('owner', 'admin', 'api_manager', 'executive')
  @ApiOperation({ summary: 'Get API lifecycle metrics and deprecation risk' })
  async getLifecycleMetrics(@CurrentUser() user: User) {
    return this.governanceService.getLifecycleMetrics(user.organization_id);
  }

  @Get('sdk/:apiId/language/:language')
  @Roles('owner', 'admin', 'api_manager', 'developer')
  @ApiOperation({ summary: 'Generate SDK for an API in specified language' })
  async generateSdk(
    @CurrentUser() user: User,
    @Param('apiId', ParseUUIDPipe) apiId: string,
    @Param('language') language: string,
    @Body() body: any,
  ) {
    const options = await this.governanceService.getSdkGenerateOptions(
      user.organization_id,
      apiId,
      language,
    );
    
    return {
      ...options,
      generation_url: `/api/v1/private/api-governance/apis/${apiId}/generate-sdk`,
      status: 'ready',
    };
  }

  // ============================================================
  // Workspace Governance: Versions, Quotas, Usage, SLAs
  // ============================================================

  @Get('versions')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'List API versions across organization' })
  async listOrgVersions(@CurrentUser() user: User) {
    return this.governanceService.listAllVersions(user.organization_id);
  }

  @Post('versions')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Create an API version lifecycle record' })
  async createOrgVersion(@CurrentUser() user: User, @Body() body: any) {
    return this.governanceService.createStandaloneVersion(user.organization_id, user.id, body);
  }

  @Patch('versions/:id/status')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Update API version status' })
  async updateOrgVersionStatus(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
  ) {
    return this.governanceService.updateVersionStatus(user.organization_id, id, user.id, body?.status);
  }

  @Get('quotas')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'List API rate quotas' })
  async listQuotas(@CurrentUser() user: User) {
    return this.governanceService.listQuotas(user.organization_id);
  }

  @Post('quotas')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Create an API rate quota' })
  async createQuota(@CurrentUser() user: User, @Body() body: any) {
    return this.governanceService.createQuota(user.organization_id, body);
  }

  @Get('slas')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'List API SLAs' })
  async listSlas(@CurrentUser() user: User) {
    return this.governanceService.listSlas(user.organization_id);
  }

  @Get('usage')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'List API usage logs' })
  async listUsage(@CurrentUser() user: User, @Query('limit') limit?: string) {
    return this.governanceService.listUsage(user.organization_id, limit ? parseInt(limit, 10) : 50);
  }
}
