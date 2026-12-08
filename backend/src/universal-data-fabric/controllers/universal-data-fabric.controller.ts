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
import { UniversalDataFabricService } from '../services/data-fabric.service';
import {
  CreateDataSourceDto,
  UpdateDataSourceDto,
  ListDataSourcesDto,
  DataSourceResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Universal Data Fabric')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/universal-data-fabric')
export class UniversalDataFabricController {
  constructor(private readonly service: UniversalDataFabricService) {}

  @Post('data-sources')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a data source' })
  @ApiResponse({ status: 201, type: DataSourceResponseDto })
  async createDataSource(
    @Req() req: any,
    @Body() dto: CreateDataSourceDto,
  ): Promise<DataSourceResponseDto> {
    return this.service.createDataSource(dto, req.orgId, req.user?.id);
  }

  @Get('data-sources')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List data sources' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'source_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listDataSources(
    @Req() req: any,
    @Query() dto: ListDataSourcesDto,
  ): Promise<any> {
    return this.service.listDataSources(dto, req.orgId);
  }

  @Get('data-sources/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a data source by id' })
  @ApiResponse({ status: 200, type: DataSourceResponseDto })
  async getDataSource(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<DataSourceResponseDto> {
    return this.service.getDataSource(id, req.orgId);
  }

  @Put('data-sources/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a data source' })
  @ApiResponse({ status: 200, type: DataSourceResponseDto })
  async updateDataSource(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateDataSourceDto,
  ): Promise<DataSourceResponseDto> {
    return this.service.updateDataSource(id, dto, req.orgId);
  }

  @Delete('data-sources/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a data source' })
  async deleteDataSource(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteDataSource(id, req.orgId);
  }

  @Post('data-sources/:id/connect')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Connect to a data source' })
  @ApiResponse({ status: 200 })
  async connectDataSource(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.connectDataSource(id, req.orgId);
  }

  @Post('data-sources/:id/sync')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Sync a data source' })
  @ApiResponse({ status: 201 })
  async syncDataSource(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.syncDataSource(id, req.orgId, req.user?.id);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get data fabric statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
