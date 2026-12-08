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
import { DataQualityObservabilityService } from '../services/data-quality-observability.service';
import {
  CreateRuleDto,
  UpdateRuleDto,
  ListRulesDto,
  RuleResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Data Quality Observability')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/data-quality-observability')
export class DataQualityObservabilityController {
  constructor(private readonly service: DataQualityObservabilityService) {}

  @Post('rules')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a data quality rule' })
  @ApiResponse({ status: 201, type: RuleResponseDto })
  async createRule(
    @Req() req: any,
    @Body() dto: CreateRuleDto,
  ): Promise<RuleResponseDto> {
    return this.service.createRule(dto, req.orgId, req.user?.id);
  }

  @Get('rules')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List data quality rules' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'dimension', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listRules(
    @Req() req: any,
    @Query() dto: ListRulesDto,
  ): Promise<any> {
    return this.service.listRules(dto, req.orgId);
  }

  @Get('rules/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a data quality rule by id' })
  @ApiResponse({ status: 200, type: RuleResponseDto })
  async getRule(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<RuleResponseDto> {
    return this.service.getRule(id, req.orgId);
  }

  @Put('rules/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a data quality rule' })
  @ApiResponse({ status: 200, type: RuleResponseDto })
  async updateRule(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateRuleDto,
  ): Promise<RuleResponseDto> {
    return this.service.updateRule(id, dto, req.orgId);
  }

  @Delete('rules/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a data quality rule' })
  async deleteRule(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteRule(id, req.orgId);
  }

  @Post('rules/:id/execute')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Execute a data quality rule' })
  @ApiResponse({ status: 201 })
  async executeRule(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.executeRule(id, req.orgId, req.user?.id);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get data quality statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
