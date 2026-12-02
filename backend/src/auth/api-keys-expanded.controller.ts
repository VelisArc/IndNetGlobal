import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiKeysExpandedService, ApiKeyStatus } from './api-keys-expanded.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from './guards/roles.guard';
import { Roles } from './decorators/roles.decorator';
import { Role } from './dto/login.dto';
import {
  CreateApiKeyDto,
  UpdateApiKeyDto,
  RotateApiKeyDto,
} from './dtos/api-key.dto';

const apiKeyRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.DEVELOPER,
];

@Controller('api/v1/admin/api-keys')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ApiKeysExpandedController {
  constructor(
    private readonly apiKeyService: ApiKeysExpandedService,
  ) {}

  // ============================================================
  // API KEY MANAGEMENT
  // ============================================================

  @Post()
  @Roles(...apiKeyRoles)
  async createApiKey(
    @Req() req: any,
    @Body() body: CreateApiKeyDto,
  ) {
    return this.apiKeyService.createApiKey(
      req.user.organization_id,
      req.user.id,
      body as any,
    );
  }

  @Get()
  @Roles(...apiKeyRoles)
  async listApiKeys(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.apiKeyService.listApiKeys(req.user.organization_id, {
      status: status as ApiKeyStatus | undefined,
      limit: limit ? parseInt(limit, 10) : 100,
    });
  }

  @Get('stats')
  @Roles(...apiKeyRoles)
  @HttpCode(HttpStatus.OK)
  async getUsageStats(@Req() req: any) {
    return this.apiKeyService.getUsageStats(req.user.organization_id);
  }

  @Get(':id')
  @Roles(...apiKeyRoles)
  async getApiKey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.apiKeyService.getApiKey(id, req.user.organization_id);
  }

  @Put(':id')
  @Roles(...apiKeyRoles)
  async updateApiKey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateApiKeyDto,
  ) {
    return this.apiKeyService.updateApiKey(
      req.user.organization_id,
      id,
      body as any,
    );
  }

  @Delete(':id')
  @Roles(...apiKeyRoles)
  async deleteApiKey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.apiKeyService.deleteApiKey(req.user.organization_id, id);
    return { deleted: true };
  }

  // ============================================================
  // API KEY OPERATIONS
  // ============================================================

  @Post(':id/revoke')
  @Roles(...apiKeyRoles)
  async revokeApiKey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.apiKeyService.revokeApiKey(
      req.user.organization_id,
      id,
      req.user.id,
    );
    return { revoked: true };
  }

  @Post(':id/enable')
  @Roles(...apiKeyRoles)
  async enableApiKey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.apiKeyService.enableApiKey(req.user.organization_id, id);
  }

  @Post(':id/suspend')
  @Roles(...apiKeyRoles)
  async suspendApiKey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.apiKeyService.suspendApiKey(req.user.organization_id, id);
  }

  @Post(':id/rotate')
  @Roles(...apiKeyRoles)
  async rotateApiKey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RotateApiKeyDto,
  ) {
    return this.apiKeyService.rotateKey(
      req.user.organization_id,
      id,
      req.user.id,
      body as any,
    );
  }
}