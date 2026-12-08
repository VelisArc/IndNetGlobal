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
import { PredictiveMaintenanceMlService } from '../services/predictive-maintenance-ml.service';
import {
  CreateAssetDto,
  UpdateAssetDto,
  ListAssetsDto,
  AssetResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Predictive Maintenance ML')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/predictive-maintenance-ml')
export class PredictiveMaintenanceMlController {
  constructor(private readonly service: PredictiveMaintenanceMlService) {}

  @Post('assets')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a maintenance asset' })
  @ApiResponse({ status: 201, type: AssetResponseDto })
  async createAsset(
    @Req() req: any,
    @Body() dto: CreateAssetDto,
  ): Promise<AssetResponseDto> {
    return this.service.createAsset(dto, req.orgId, req.user?.id);
  }

  @Get('assets')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List maintenance assets' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'asset_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'health_status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listAssets(
    @Req() req: any,
    @Query() dto: ListAssetsDto,
  ): Promise<any> {
    return this.service.listAssets(dto, req.orgId);
  }

  @Get('assets/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a maintenance asset by id' })
  @ApiResponse({ status: 200, type: AssetResponseDto })
  async getAsset(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<AssetResponseDto> {
    return this.service.getAsset(id, req.orgId);
  }

  @Put('assets/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a maintenance asset' })
  @ApiResponse({ status: 200, type: AssetResponseDto })
  async updateAsset(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAssetDto,
  ): Promise<AssetResponseDto> {
    return this.service.updateAsset(id, dto, req.orgId);
  }

  @Delete('assets/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a maintenance asset' })
  async deleteAsset(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteAsset(id, req.orgId);
  }

  @Post('assets/:id/maintenance/schedule')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Schedule maintenance for an asset' })
  @ApiResponse({ status: 201 })
  async scheduleMaintenance(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.scheduleMaintenance(
      id,
      req.orgId,
      body.maintenance_type,
      body.title,
      body.description,
      body.scheduled_date ? new Date(body.scheduled_date) : new Date(),
      body.assigned_to,
      body.estimated_cost,
      body.estimated_duration_hours,
    );
  }

  @Post('assets/:id/predict-failure')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Predict asset failure probability' })
  @ApiResponse({ status: 200 })
  async predictFailure(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.predictFailure(id, req.orgId);
  }

  @Post('assets/:id/sensor-reading')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Record a sensor reading for an asset' })
  @ApiResponse({ status: 201 })
  async recordSensorReading(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.recordSensorReading(
      id,
      req.orgId,
      body.sensor_id,
      body.sensor_type,
      body.value,
      body.unit,
      body.timestamp ? new Date(body.timestamp) : new Date(),
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get predictive maintenance statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
