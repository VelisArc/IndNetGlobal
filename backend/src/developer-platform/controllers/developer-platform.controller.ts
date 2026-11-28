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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

import { DeveloperPlatformService } from '../services/developer-platform.service';
import { ApiKeyStatus, ApiKeyScope } from '../entities/api-key.entity';
import { ApplicationStatus, ApplicationType, OAuthGrantType } from '../entities/application.entity';

@ApiTags('developer-platform')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/developer-platform')
export class DeveloperPlatformController {
  constructor(private readonly developerPlatformService: DeveloperPlatformService) {}

  // ==================== API KEY ENDPOINTS ====================

  @Post('api-keys')
  @ApiOperation({ summary: 'Create a new API key' })
  @ApiResponse({ status: 201, description: 'API key created successfully' })
  async createApiKey(
    @Request() req: any,
    @Body() dto: {
      name: string;
      description?: string;
      scopes?: ApiKeyScope[];
      allowedIps?: string[];
      allowedOrigins?: string[];
      expiresAt?: string;
      rateLimit?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ) {
    return this.developerPlatformService.createApiKey(req.user.organization_id, req.user.id, {
      ...dto,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
    });
  }

  @Get('api-keys')
  @ApiOperation({ summary: 'List API keys' })
  @ApiResponse({ status: 200, description: 'List of API keys' })
  async getApiKeys(
    @Request() req: any,
    @Query() query: {
      search?: string;
      status?: ApiKeyStatus;
      userId?: string;
      page?: number;
      limit?: number;
      sortBy?: string;
      sortOrder?: 'ASC' | 'DESC';
    },
  ) {
    return this.developerPlatformService.getApiKeys(req.user.organization_id, query);
  }

  @Get('api-keys/:id')
  @ApiOperation({ summary: 'Get API key by ID' })
  @ApiResponse({ status: 200, description: 'API key details' })
  async getApiKey(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.developerPlatformService.getApiKey(req.user.organization_id, id);
  }

  @Put('api-keys/:id')
  @ApiOperation({ summary: 'Update API key' })
  @ApiResponse({ status: 200, description: 'API key updated successfully' })
  async updateApiKey(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: Partial<{
      name: string;
      description: string;
      scopes: ApiKeyScope[];
      allowedIps: string[];
      allowedOrigins: string[];
      status: ApiKeyStatus;
      expiresAt: string;
      rateLimit: Record<string, any>;
      metadata: Record<string, any>;
    }>,
  ) {
    return this.developerPlatformService.updateApiKey(req.user.organization_id, req.user.id, id, {
      ...dto,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
    });
  }

  @Post('api-keys/:id/revoke')
  @ApiOperation({ summary: 'Revoke API key' })
  @ApiResponse({ status: 200, description: 'API key revoked' })
  async revokeApiKey(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.developerPlatformService.revokeApiKey(req.user.organization_id, req.user.id, id);
  }

  @Delete('api-keys/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete API key' })
  @ApiResponse({ status: 204, description: 'API key deleted successfully' })
  async deleteApiKey(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.developerPlatformService.deleteApiKey(req.user.organization_id, req.user.id, id);
  }

  // ==================== APPLICATION ENDPOINTS ====================

  @Post('applications')
  @ApiOperation({ summary: 'Create a new application' })
  @ApiResponse({ status: 201, description: 'Application created successfully' })
  async createApplication(
    @Request() req: any,
    @Body() dto: {
      name: string;
      description?: string;
      type?: ApplicationType;
      redirectUris?: string[];
      allowedOrigins?: string[];
      grantTypes?: OAuthGrantType[];
      scopes?: string[];
      logoUrl?: string;
      websiteUrl?: string;
      privacyPolicyUrl?: string;
      termsOfServiceUrl?: string;
      metadata?: Record<string, any>;
    },
  ) {
    return this.developerPlatformService.createApplication(req.user.organization_id, req.user.id, dto);
  }

  @Get('applications')
  @ApiOperation({ summary: 'List applications' })
  @ApiResponse({ status: 200, description: 'List of applications' })
  async getApplications(
    @Request() req: any,
    @Query() query: {
      search?: string;
      status?: ApplicationStatus;
      type?: ApplicationType;
      userId?: string;
      page?: number;
      limit?: number;
      sortBy?: string;
      sortOrder?: 'ASC' | 'DESC';
    },
  ) {
    return this.developerPlatformService.getApplications(req.user.organization_id, query);
  }

  @Get('applications/:id')
  @ApiOperation({ summary: 'Get application by ID' })
  @ApiResponse({ status: 200, description: 'Application details' })
  async getApplication(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.developerPlatformService.getApplication(req.user.organization_id, id);
  }

  @Put('applications/:id')
  @ApiOperation({ summary: 'Update application' })
  @ApiResponse({ status: 200, description: 'Application updated successfully' })
  async updateApplication(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: Partial<{
      name: string;
      description: string;
      redirectUris: string[];
      allowedOrigins: string[];
      grantTypes: OAuthGrantType[];
      scopes: string[];
      logoUrl: string;
      websiteUrl: string;
      privacyPolicyUrl: string;
      termsOfServiceUrl: string;
      metadata: Record<string, any>;
    }>,
  ) {
    return this.developerPlatformService.updateApplication(req.user.organization_id, req.user.id, id, dto);
  }

  @Post('applications/:id/approve')
  @ApiOperation({ summary: 'Approve application' })
  @ApiResponse({ status: 200, description: 'Application approved' })
  async approveApplication(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.developerPlatformService.approveApplication(req.user.organization_id, req.user.id, id);
  }

  @Post('applications/:id/reject')
  @ApiOperation({ summary: 'Reject application' })
  @ApiResponse({ status: 200, description: 'Application rejected' })
  async rejectApplication(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: { reason: string },
  ) {
    return this.developerPlatformService.rejectApplication(req.user.organization_id, req.user.id, id, dto.reason);
  }

  @Post('applications/:id/suspend')
  @ApiOperation({ summary: 'Suspend application' })
  @ApiResponse({ status: 200, description: 'Application suspended' })
  async suspendApplication(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.developerPlatformService.suspendApplication(req.user.organization_id, req.user.id, id);
  }

  @Delete('applications/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete application' })
  @ApiResponse({ status: 204, description: 'Application deleted successfully' })
  async deleteApplication(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.developerPlatformService.deleteApplication(req.user.organization_id, req.user.id, id);
  }
}
