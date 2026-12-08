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
import { ProcessMiningAdvancedService } from '../services/process-mining-advanced.service';
import {
  CreateAnalysisDto,
  UpdateAnalysisDto,
  ListAnalysesDto,
  AnalysisResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Process Mining Advanced')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/process-mining-advanced')
export class ProcessMiningAdvancedController {
  constructor(private readonly service: ProcessMiningAdvancedService) {}

  @Post('analyses')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a process mining analysis' })
  @ApiResponse({ status: 201, type: AnalysisResponseDto })
  async createAnalysis(
    @Req() req: any,
    @Body() dto: CreateAnalysisDto,
  ): Promise<AnalysisResponseDto> {
    return this.service.createAnalysis(dto, req.orgId, req.user?.id);
  }

  @Get('analyses')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List process mining analyses' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'discovery_algorithm', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listAnalyses(
    @Req() req: any,
    @Query() dto: ListAnalysesDto,
  ): Promise<any> {
    return this.service.listAnalyses(dto, req.orgId);
  }

  @Get('analyses/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a process mining analysis by id' })
  @ApiResponse({ status: 200, type: AnalysisResponseDto })
  async getAnalysis(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<AnalysisResponseDto> {
    return this.service.getAnalysis(id, req.orgId);
  }

  @Put('analyses/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a process mining analysis' })
  @ApiResponse({ status: 200, type: AnalysisResponseDto })
  async updateAnalysis(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAnalysisDto,
  ): Promise<AnalysisResponseDto> {
    return this.service.updateAnalysis(id, dto, req.orgId);
  }

  @Delete('analyses/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a process mining analysis' })
  async deleteAnalysis(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteAnalysis(id, req.orgId);
  }

  @Post('analyses/:id/run')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Run a process mining analysis' })
  @ApiResponse({ status: 201 })
  async runAnalysis(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.runAnalysis(id, req.orgId, req.user?.id);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get process mining statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
