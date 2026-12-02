import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { DeveloperPortalService } from '../services/developer-portal.service';

@Controller('api/v1/private/developer-portal')
export class DeveloperPortalController {
  constructor(private readonly service: DeveloperPortalService) {}

  @Get('api-keys')
  async listApiKeys(@Query('orgId') orgId: string) {
    return this.service.listApiKeys(orgId);
  }

  @Post('api-keys')
  async createApiKey(@Query('orgId') orgId: string, @Body() body: any) {
    return this.service.createApiKey(orgId, body);
  }

  @Get('sdk-docs')
  async listSdkDocs() {
    return this.service.listSdkDocs();
  }
}