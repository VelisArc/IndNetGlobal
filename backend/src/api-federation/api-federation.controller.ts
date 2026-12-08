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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { FederationService } from './services/federation.service';
import { CreateApiGatewayDto } from './dto/create-gateway.dto';
import { SchemaStatus, ApiGateway } from './entities';

@ApiTags('api-federation')
@Controller('api/v1/federation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class FederationController {
  constructor(private readonly service: FederationService) {}

  // Schema Management
  @Post('schemas')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new federated schema' })
  async createSchema(
    @Request() req,
    @Body() data: { name: string; version: string; definition: any },
  ) {
    return this.service.createSchema(
      req.user.organizationId,
      data.name,
      data.version,
      data.definition,
    );
  }

  @Get('schemas')
  @ApiOperation({ summary: 'List federated schemas' })
  async getSchemas(
    @Request() req,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.getSchemas(req.user.organizationId, {
      status: status as SchemaStatus,
      page: parseInt(page, 10) || 1,
      limit: parseInt(limit, 10) || 20,
    });
  }

  @Get('schemas/:id')
  @ApiOperation({ summary: 'Get schema by ID' })
  async getSchema(@Request() req, @Param('id') id: string) {
    return this.service.getSchema(req.user.organizationId, id);
  }

  @Put('schemas/:id')
  @ApiOperation({ summary: 'Update schema' })
  async updateSchema(
    @Request() req,
    @Param('id') id: string,
    @Body() data: Partial<{ status: SchemaStatus; definition: any }>,
  ) {
    return this.service.updateSchema(req.user.organizationId, id, data);
  }

  @Delete('schemas/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete schema' })
  async deleteSchema(@Request() req, @Param('id') id: string) {
    return this.service.deleteSchema(req.user.organizationId, id);
  }

  @Post('schemas/compose')
  @ApiOperation({ summary: 'Compose multiple schemas into one' })
  async composeSchema(
    @Request() req,
    @Body() data: { schema_ids: string[] },
  ) {
    return this.service.composeSchema(req.user.organizationId, data.schema_ids);
  }

  @Post('schemas/:id/deprecate')
  @ApiOperation({ summary: 'Deprecate a schema' })
  async deprecateSchema(
    @Request() req,
    @Param('id') id: string,
    @Body() data: {
      deprecated_at: Date;
      sunset_date: Date;
      migration_guide: string;
      replacement_schema: string;
    },
  ) {
    return this.service.updateSchemaDeprecation(req.user.organizationId, id, data);
  }

  // API Gateway Management
  @Post('gateways')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new API gateway' })
  async createGateway(
    @Request() req,
    @Body() data: CreateApiGatewayDto,
  ) {
    return this.service.createGateway(req.user.organizationId, data);
  }

  @Get('gateways')
  @ApiOperation({ summary: 'List API gateways' })
  async getGateways(
    @Request() req,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.getGateways(req.user.organizationId, {
      status: status as any,
      page: parseInt(page, 10) || 1,
      limit: parseInt(limit, 10) || 20,
    });
  }

  @Get('gateways/:id')
  @ApiOperation({ summary: 'Get API gateway by ID' })
  async getGateway(@Request() req, @Param('id') id: string) {
    return this.service.getGateway(req.user.organizationId, id);
  }

  @Put('gateways/:id')
  @ApiOperation({ summary: 'Update API gateway' })
  async updateGateway(
    @Request() req,
    @Param('id') id: string,
    @Body() data: Partial<{ status: ApiGateway['status']; routes: ApiGateway['routes'][]; name: string }>,
  ) {
    return this.service.updateGateway(req.user.organizationId, id, data);
  }

  @Delete('gateways/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete API gateway' })
  async deleteGateway(@Request() req, @Param('id') id: string) {
    return this.service.deleteGateway(req.user.organizationId, id);
  }

  @Post('gateways/:id/deploy')
  @ApiOperation({ summary: 'Deploy API gateway' })
  async deployGateway(@Request() req, @Param('id') id: string) {
    return this.service.deployGateway(req.user.organizationId, id);
  }

  @Get('gateways/:id/analytics')
  @ApiOperation({ summary: 'Get API gateway analytics' })
  async getAnalytics(
    @Request() req,
    @Param('id') id: string,
    @Query('hours') hours?: string,
    @Query('path') path?: string,
    @Query('method') method?: string,
  ) {
    return this.service.getApiAnalytics(req.user.organizationId, id, {
      hours: hours ? parseInt(hours, 10) : undefined,
      path,
      method,
    });
  }

  @Post('gateways/:id/sdk')
  @ApiOperation({ summary: 'Generate SDK for gateway' })
  async generateSdk(
    @Request() req,
    @Param('id') id: string,
    @Body() data: { language: 'typescript' | 'python' | 'java' | 'go' | 'csharp'; withExamples?: boolean; withTests?: boolean },
  ) {
    return this.service.generateSdk(id, data.language, {
      withExamples: data.withExamples,
      withTests: data.withTests,
    });
  }
}