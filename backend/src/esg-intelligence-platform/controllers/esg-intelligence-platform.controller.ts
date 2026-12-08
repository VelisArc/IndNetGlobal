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
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ESGIntelligencePlatformService } from '../services/esg-intelligence-platform.service';
import {
  CreateMetricDto,
  UpdateMetricDto,
  ListMetricsDto,
  MetricResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('ESG Intelligence Platform')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/esg-intelligence-platform')
export class ESGIntelligencePlatformController {
  constructor(private readonly service: ESGIntelligencePlatformService) {}

  @Post('metrics')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an ESG metric' })
  @ApiResponse({ status: 201, type: MetricResponseDto })
  async createMetric(
    @Req() req: any,
    @Body() dto: CreateMetricDto,
  ): Promise<MetricResponseDto> {
    return this.service.createMetric(dto, req.orgId, req.user?.id);
  }

  @Get('metrics')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List ESG metrics' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'pillar', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listMetrics(
    @Req() req: any,
    @Query() dto: ListMetricsDto,
  ): Promise<any> {
    return this.service.listMetrics(dto, req.orgId);
  }

  @Get('metrics/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an ESG metric by id' })
  @ApiResponse({ status: 200, type: MetricResponseDto })
  async getMetric(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<MetricResponseDto> {
    return this.service.getMetric(id, req.orgId);
  }

  @Put('metrics/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update an ESG metric' })
  @ApiResponse({ status: 200, type: MetricResponseDto })
  async updateMetric(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateMetricDto,
  ): Promise<MetricResponseDto> {
    return this.service.updateMetric(id, dto, req.orgId);
  }

  @Delete('metrics/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an ESG metric' })
  async deleteMetric(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteMetric(id, req.orgId);
  }

  @Post('metrics/:id/values')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Record an ESG metric value' })
  @ApiResponse({ status: 201 })
  async recordValue(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.recordValue(
      id,
      req.orgId,
      body.value,
      body.snapshot_date ? new Date(body.snapshot_date) : new Date(),
      body.source,
      body.metadata,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get ESG statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
