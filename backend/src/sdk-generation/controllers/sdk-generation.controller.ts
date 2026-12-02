import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import { SdkGenerationService } from '../sdk-generation.service';
import { GenerateSdkDto, SdkGenerationOptionsDto, SdkLanguage } from '../dtos';
import type { Response } from 'express';

@ApiTags('SDK Generation')
@Controller('api/v1/private/sdk-generation')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SdkGenerationController {
  constructor(private readonly sdkGenerationService: SdkGenerationService) {}

  @Post('sdks/generate')
  @Roles('owner', 'admin', 'api_manager', 'developer')
  @ApiOperation({ summary: 'Generate a new SDK for an API' })
  @ApiResponse({ status: 201, description: 'SDK generated successfully' })
  async generateSdk(
    @CurrentUser() user: User,
    @Body() dto: GenerateSdkDto,
    @Body('apiMetadata') apiMetadata: any,
  ) {
    return this.sdkGenerationService.generateSdk(user.organization_id, user.id, dto, apiMetadata);
  }

  @Get('sdks')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'List all SDKs for the organization' })
  @ApiQuery({ name: 'language', required: false })
  @ApiQuery({ name: 'featured', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async listSdks(
    @CurrentUser() user: User,
    @Query('language') language?: string,
    @Query('featured') featured?: string,
    @Query('limit') limit?: string,
  ) {
    return this.sdkGenerationService.listSdks(user.organization_id, {
      language,
      featured: featured ? featured === 'true' : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get('sdks/:id')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get SDK details by ID' })
  async getSdk(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.sdkGenerationService.getSdk(user.organization_id, id);
  }

  @Delete('sdks/:id')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Delete an SDK' })
  async deleteSdk(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.sdkGenerationService.deleteSdk(user.organization_id, id, user.id);
  }

  @Put('sdks/:id/config')
  @Roles('owner', 'admin', 'api_manager', 'developer')
  @ApiOperation({ summary: 'Update SDK generation configuration' })
  async updateSdkConfig(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SdkGenerationOptionsDto,
  ) {
    return this.sdkGenerationService.updateSdkConfig(user.organization_id, id, user.id, dto);
  }

  @Post('sdks/:id/feature')
  @Roles('owner', 'admin', 'api_manager')
  @ApiOperation({ summary: 'Mark SDK as featured' })
  @ApiResponse({ status: 200, description: 'SDK marked as featured' })
  async markAsFeatured(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { featured: boolean },
  ) {
    return this.sdkGenerationService.markAsFeatured(user.organization_id, id, body.featured, user.id);
  }

  @Get('sdks/:id/download')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Download an SDK' })
  async downloadSdk(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('token') token: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const sdk = await this.sdkGenerationService.getSdk(user.organization_id, id);
    
    if (!token || token !== sdk.download_token) {
      throw new Error('Invalid or missing download token');
    }

    const download = await this.sdkGenerationService.downloadSdk(user.organization_id, token);
    
    response.setHeader('Content-Type', download.contentType);
    response.setHeader('Content-Disposition', `attachment; filename="${download.filename}"`);
    response.setHeader('Cache-Control', 'no-store');
    
    return new StreamableFile(download.content);
  }

  @Get('sdks/:id/download/:token')
  @Roles('owner', 'admin', 'api_manager', 'developer', 'viewer')
  @ApiOperation({ summary: 'Download an SDK using download token' })
  @ApiResponse({ status: 200, description: 'SDK downloaded successfully' })
  async downloadSdkByToken(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('token') token: string,
  ) {
    const sdk = await this.sdkGenerationService.getSdk(user.organization_id, id);
    
    const download = await this.sdkGenerationService.downloadSdk(user.organization_id, token);
    
    return download;
  }

  @Get('options/:apiId/:language')
  @Roles('owner', 'admin', 'api_manager', 'developer')
  @ApiOperation({ summary: 'Get SDK generation options for an API' })
  async getSdkOptions(
    @CurrentUser() user: User,
    @Param('apiId', ParseUUIDPipe) apiId: string,
    @Param('language') language: keyof typeof SdkLanguage,
  ) {
    return this.sdkGenerationService.getSdkOptions(user.organization_id, apiId, language);
  }

  @Post('sdks/:id/regenerate')
  @Roles('owner', 'admin', 'api_manager', 'developer')
  @ApiOperation({ summary: 'Regenerate an SDK' })
  @ApiResponse({ status: 200, description: 'SDK regenerated successfully' })
  async regenerateSdk(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    const sdk = await this.sdkGenerationService.getSdk(user.organization_id, id);
    return this.sdkGenerationService.generateSdk(
      user.organization_id,
      user.id,
      {
        language: sdk.language as any,
        name: sdk.name,
        description: sdk.description || '',
        package_name: sdk.package_name,
        version: sdk.version,
      },
      { api_id: sdk.api_id, name: sdk.name, version: sdk.version },
    );
  }
}