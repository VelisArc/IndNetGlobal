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
import { DeveloperExperienceService } from './developer-experience.service';

@ApiTags('Developer Experience Platform')
@Controller('api/v1/private/developer-experience')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@ApiBearerAuth()
export class DeveloperExperienceController {
  constructor(private readonly experienceService: DeveloperExperienceService) {}

  // ============================================================
  // Developer Profiles
  // ============================================================

  @Get('profiles')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get developer profiles' })
  async getProfiles(@CurrentUser() user: User, @Query() query: any) {
    return this.experienceService.getProfiles(user.organization_id, query);
  }

  @Post('profiles')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Invite a developer to the organization' })
  async createDeveloper(@CurrentUser() user: User, @Body() body: any) {
    return this.experienceService.createDeveloper(user.organization_id, user.id, body);
  }

  @Get('profiles/me')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get current developer profile' })
  async getMyProfile(@CurrentUser() user: User) {
    return this.experienceService.getProfile(user.organization_id, user.id);
  }

  @Put('profiles/me')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Update current developer profile' })
  async updateMyProfile(@CurrentUser() user: User, @Body() body: any) {
    return this.experienceService.updateProfile(user.organization_id, user.id, body);
  }

  @Get('profiles/:id')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get developer profile by ID' })
  async getProfile(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.experienceService.getProfile(user.organization_id, id);
  }

  @Patch('profiles/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a developer profile in the organization' })
  async updateProfile(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.experienceService.updateDeveloper(user.organization_id, id, body);
  }

  // ============================================================
  // API Keys & Credentials
  // ============================================================

  @Get('api-keys')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'List API keys' })
  async listApiKeys(@CurrentUser() user: User, @Query() query: any) {
    return this.experienceService.listApiKeys(user.organization_id, query);
  }

  @Post('api-keys')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Create API key' })
  async createApiKey(@CurrentUser() user: User, @Body() body: any) {
    return this.experienceService.createApiKey(user.organization_id, user.id, body);
  }

  @Post('api-keys/:id/rotate')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Rotate API key' })
  async rotateApiKey(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.experienceService.rotateApiKey(user.organization_id, id, user.id);
  }

  @Post('api-keys/:id/revoke')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Revoke API key' })
  async revokeApiKey(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.experienceService.revokeApiKey(user.organization_id, id, user.id);
  }

  // ============================================================
  // SDKs & Clients
  // ============================================================

  @Get('sdks')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'List available SDKs' })
  async listSdkVersions(@CurrentUser() user: User, @Query() query: any) {
    return this.experienceService.listSdkVersions(user.organization_id, query);
  }

  @Get('sdks/:language/download')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Download SDK' })
  async downloadSdk(@CurrentUser() user: User, @Param('language') language: string, @Query('version') version?: string) {
    return this.experienceService.downloadSdk(user.organization_id, language, version);
  }

  @Get('sdks/:language/examples')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get SDK examples' })
  async getSdkExamples(@CurrentUser() user: User, @Param('language') language: string) {
    return this.experienceService.getSdkExamples(user.organization_id, language);
  }

  // ============================================================
  // Webhooks
  // ============================================================

  @Get('webhooks')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'List webhooks' })
  async listWebhooks(@CurrentUser() user: User, @Query() query: any) {
    return this.experienceService.listWebhooks(user.organization_id, query);
  }

  @Post('webhooks')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Create webhook' })
  async createWebhook(@CurrentUser() user: User, @Body() body: any) {
    return this.experienceService.createWebhook(user.organization_id, user.id, body);
  }

  @Put('webhooks/:id')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Update webhook' })
  async updateWebhook(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.experienceService.updateWebhook(user.organization_id, id, user.id, body);
  }

  @Post('webhooks/:id/test')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Test webhook' })
  async testWebhook(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.experienceService.testWebhook(user.organization_id, id);
  }

  @Delete('webhooks/:id')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Delete webhook' })
  async deleteWebhook(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.experienceService.deleteWebhook(user.organization_id, id, user.id);
  }

  // ============================================================
  // Integration Catalog
  // ============================================================

  @Get('integrations')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'List integrations' })
  async listIntegrations(@CurrentUser() user: User, @Query() query: any) {
    return this.experienceService.listIntegrations(user.organization_id, query);
  }

  @Get('integrations/:id')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get integration details' })
  async getIntegration(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.experienceService.getIntegration(user.organization_id, id);
  }

  @Post('integrations/:id/connect')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Connect integration' })
  async connectIntegration(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.experienceService.connectIntegration(user.organization_id, id, user.id, body);
  }

  // ============================================================
  // API Documentation
  // ============================================================

  @Get('openapi.json')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get OpenAPI specification' })
  async getOpenApi(@CurrentUser() user: User) {
    return this.experienceService.getOpenApi(user.organization_id);
  }

  @Get('api-reference')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get API reference' })
  async getApiReference(@CurrentUser() user: User, @Query() query: any) {
    return this.experienceService.getApiReference(user.organization_id, query);
  }

  // ============================================================
  // Code Generation
  // ============================================================

  @Post('code-generation')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Generate code from API spec' })
  async generateCode(@CurrentUser() user: User, @Body() body: any) {
    return this.experienceService.generateCode(user.organization_id, user.id, body);
  }

  @Get('code-snippets')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get code snippets' })
  async getCodeSnippets(@CurrentUser() user: User, @Query() query: any) {
    return this.experienceService.getCodeSnippets(user.organization_id, query);
  }

  // ============================================================
  // Environment Management
  // ============================================================

  @Get('environments')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'List environments' })
  async listEnvironments(@CurrentUser() user: User) {
    return this.experienceService.listEnvironments(user.organization_id);
  }

  @Post('environments')
  @Roles('owner', 'admin', 'developer')
  @ApiOperation({ summary: 'Create environment' })
  async createEnvironment(@CurrentUser() user: User, @Body() body: any) {
    return this.experienceService.createEnvironment(user.organization_id, user.id, body);
  }

  @Get('environments/:id')
  @Roles('owner', 'admin', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get environment details' })
  async getEnvironment(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.experienceService.getEnvironment(user.organization_id, id);
  }

  // ============================================================
  // Workspace Portal Collections (APIs, Subscriptions, Docs, Marketplace, Tiers)
  // ============================================================

  @Get(['apis', 'subscriptions', 'documentation', 'marketplace', 'tiers'])
  @Roles('owner', 'admin', 'developer', 'viewer')
  async listCollection(@CurrentUser() user: User, @Req() req: any, @Query() query: any) {
    const kind = String(req.path || '').split('/').pop() || 'apis';
    return this.experienceService.listCollection(user.organization_id, kind, query);
  }

  @Post(['apis', 'subscriptions', 'documentation', 'marketplace', 'tiers'])
  @Roles('owner', 'admin', 'developer')
  async createCollectionItem(@CurrentUser() user: User, @Req() req: any, @Body() body: any) {
    const kind = String(req.path || '').split('/').pop() || 'apis';
    return this.experienceService.createCollectionItem(user.organization_id, kind, user.id, body);
  }

  @Patch(['apis/:id', 'subscriptions/:id', 'documentation/:id', 'marketplace/:id', 'tiers/:id'])
  @Roles('owner', 'admin', 'developer')
  async updateCollectionItem(@CurrentUser() user: User, @Req() req: any, @Param('id') id: string, @Body() body: any) {
    const parts = String(req.path || '').split('/');
    const kind = parts[parts.length - 2] || 'apis';
    return this.experienceService.updateCollectionItem(user.organization_id, kind, id, body);
  }

  @Delete(['apis/:id', 'subscriptions/:id', 'documentation/:id', 'marketplace/:id', 'tiers/:id'])
  @Roles('owner', 'admin', 'developer')
  async deleteCollectionItem(@CurrentUser() user: User, @Req() req: any, @Param('id') id: string) {
    const parts = String(req.path || '').split('/');
    const kind = parts[parts.length - 2] || 'apis';
    return this.experienceService.deleteCollectionItem(user.organization_id, kind, id);
  }
}
