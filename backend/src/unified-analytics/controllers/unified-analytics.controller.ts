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
import { UnifiedAnalyticsService } from '../services/unified-analytics.service';
import {
  CreateDatasetDto,
  UpdateDatasetDto,
  ListDatasetsDto,
  DatasetResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Unified Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/unified-analytics')
export class UnifiedAnalyticsController {
  constructor(private readonly service: UnifiedAnalyticsService) {}

  @Post('datasets')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an analytics dataset' })
  @ApiResponse({ status: 201, type: DatasetResponseDto })
  async createDataset(
    @Req() req: any,
    @Body() dto: CreateDatasetDto,
  ): Promise<DatasetResponseDto> {
    return this.service.createDataset(dto, req.orgId, req.user?.id);
  }

  @Get('datasets')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List analytics datasets' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'dataset_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listDatasets(
    @Req() req: any,
    @Query() dto: ListDatasetsDto,
  ): Promise<any> {
    return this.service.listDatasets(dto, req.orgId);
  }

  @Get('datasets/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an analytics dataset by id' })
  @ApiResponse({ status: 200, type: DatasetResponseDto })
  async getDataset(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<DatasetResponseDto> {
    return this.service.getDataset(id, req.orgId);
  }

  @Put('datasets/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update an analytics dataset' })
  @ApiResponse({ status: 200, type: DatasetResponseDto })
  async updateDataset(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateDatasetDto,
  ): Promise<DatasetResponseDto> {
    return this.service.updateDataset(id, dto, req.orgId);
  }

  @Delete('datasets/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an analytics dataset' })
  async deleteDataset(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteDataset(id, req.orgId);
  }

  @Post('datasets/:id/queries')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Execute a query on a dataset' })
  @ApiResponse({ status: 201 })
  async executeQuery(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.executeQuery(
      id,
      req.orgId,
      req.user?.id,
      body.query_text,
      body.query_name,
      body.query_params,
    );
  }

  @Post('datasets/:id/refresh')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Refresh an analytics dataset' })
  @ApiResponse({ status: 200 })
  async refreshDataset(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.refreshDataset(id, req.orgId);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get unified analytics statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
