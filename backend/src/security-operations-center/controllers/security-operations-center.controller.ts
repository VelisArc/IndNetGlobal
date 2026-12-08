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
import { SecurityOperationsCenterService } from '../services/security-operations-center.service';
import {
  CreateIncidentDto,
  UpdateIncidentDto,
  ListIncidentsDto,
  IncidentResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Security Operations Center')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/security-operations-center')
export class SecurityOperationsCenterController {
  constructor(private readonly service: SecurityOperationsCenterService) {}

  @Post('incidents')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a security incident' })
  @ApiResponse({ status: 201, type: IncidentResponseDto })
  async createIncident(
    @Req() req: any,
    @Body() dto: CreateIncidentDto,
  ): Promise<IncidentResponseDto> {
    return this.service.createIncident(dto, req.orgId, req.user?.id);
  }

  @Get('incidents')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List security incidents' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'incident_type', required: false })
  @ApiQuery({ name: 'severity', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listIncidents(
    @Req() req: any,
    @Query() dto: ListIncidentsDto,
  ): Promise<any> {
    return this.service.listIncidents(dto, req.orgId);
  }

  @Get('incidents/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a security incident by id' })
  @ApiResponse({ status: 200, type: IncidentResponseDto })
  async getIncident(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<IncidentResponseDto> {
    return this.service.getIncident(id, req.orgId);
  }

  @Put('incidents/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a security incident' })
  @ApiResponse({ status: 200, type: IncidentResponseDto })
  async updateIncident(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateIncidentDto,
  ): Promise<IncidentResponseDto> {
    return this.service.updateIncident(id, dto, req.orgId);
  }

  @Delete('incidents/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a security incident' })
  async deleteIncident(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteIncident(id, req.orgId);
  }

  @Post('incidents/:id/resolve')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Resolve a security incident' })
  @ApiResponse({ status: 200, type: IncidentResponseDto })
  async resolveIncident(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<IncidentResponseDto> {
    return this.service.resolveIncident(id, req.orgId, req.user?.id, body.resolution_summary);
  }

  @Post('incidents/:id/close')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Close a security incident' })
  @ApiResponse({ status: 200, type: IncidentResponseDto })
  async closeIncident(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<IncidentResponseDto> {
    return this.service.closeIncident(id, req.orgId, req.user?.id);
  }

  @Post('alerts')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a security alert' })
  @ApiResponse({ status: 201 })
  async createAlert(
    @Req() req: any,
    @Body() body: any,
  ): Promise<any> {
    return this.service.createAlert(
      req.orgId,
      body.title,
      body.severity,
      body.source_system,
      body.alert_data,
      body.trigger_rule,
      body.incident_id,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get SOC statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
