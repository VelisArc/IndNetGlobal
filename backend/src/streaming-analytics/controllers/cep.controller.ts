import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { CepService } from '../services/cep.service';
import {
  CreateCepPatternDto,
  UpdateCepPatternDto,
  CepPatternFilterDto,
  CepMatchQueryDto,
  CepAlertQueryDto,
  CepAlertActionDto,
} from '../dto/cep.dto';
import { CepPattern } from '../entities/complex-event-processing.entity';
import { CepMatch } from '../entities/complex-event-processing.entity';
import { CepAlert } from '../entities/complex-event-processing.entity';
import { CepPatternType, CepStatus } from '../entities/complex-event-processing.entity';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@ApiTags('Complex Event Processing (CEP)')
@ApiBearerAuth()
@Controller('streaming-analytics/cep')
@UseGuards(JwtAuthGuard)
export class CepController {
  constructor(private readonly cepService: CepService) {}

  @Post('patterns')
  @ApiOperation({ summary: 'Create a new CEP pattern' })
  @ApiResponse({ status: 201, description: 'Pattern created', type: CepPattern })
  async createPattern(
    @Body() dto: CreateCepPatternDto,
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
  ): Promise<CepPattern> {
    return this.cepService.createPattern(dto, organizationId, userId);
  }

  @Get('patterns')
  @ApiOperation({ summary: 'List CEP patterns' })
  @ApiResponse({ status: 200, description: 'List of patterns' })
  @ApiQuery({ name: 'status', required: false, enum: CepStatus })
  @ApiQuery({ name: 'patternType', required: false, enum: CepPatternType })
  @ApiQuery({ name: 'processorId', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listPatterns(
    @CurrentUser('organizationId') organizationId: string,
    @Query() filters: CepPatternFilterDto,
  ): Promise<{ data: CepPattern[]; total: number }> {
    return this.cepService.listPatterns(organizationId, filters);
  }

  @Get('patterns/stats')
  @ApiOperation({ summary: 'Get CEP statistics for organization' })
  @ApiResponse({ status: 200, description: 'Organization CEP statistics' })
  async getOrganizationStats(
    @CurrentUser('organizationId') organizationId: string,
  ): Promise<any> {
    return this.cepService.getOrganizationStats(organizationId);
  }

  @Get('patterns/:id')
  @ApiOperation({ summary: 'Get CEP pattern by ID' })
  @ApiResponse({ status: 200, description: 'Pattern details', type: CepPattern })
  async getPattern(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CepPattern> {
    return this.cepService.getPattern(id);
  }

  @Get('patterns/:id/stats')
  @ApiOperation({ summary: 'Get pattern statistics' })
  @ApiResponse({ status: 200, description: 'Pattern statistics' })
  async getPatternStats(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<any> {
    return this.cepService.getPatternStats(id);
  }

  @Put('patterns/:id')
  @ApiOperation({ summary: 'Update CEP pattern' })
  @ApiResponse({ status: 200, description: 'Pattern updated', type: CepPattern })
  async updatePattern(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCepPatternDto,
    @CurrentUser('sub') userId: string,
  ): Promise<CepPattern> {
    return this.cepService.updatePattern(id, dto, userId);
  }

  @Delete('patterns/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete CEP pattern' })
  @ApiResponse({ status: 204, description: 'Pattern deleted' })
  async deletePattern(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.cepService.deletePattern(id);
  }

  @Post('patterns/:id/compile')
  @ApiOperation({ summary: 'Compile CEP pattern' })
  @ApiResponse({ status: 200, description: 'Pattern compiled', type: CepPattern })
  async compilePattern(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ): Promise<CepPattern> {
    return this.cepService.compilePattern(id, userId);
  }

  @Post('patterns/:id/activate')
  @ApiOperation({ summary: 'Activate CEP pattern' })
  @ApiResponse({ status: 200, description: 'Pattern activated', type: CepPattern })
  async activatePattern(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ): Promise<CepPattern> {
    return this.cepService.activatePattern(id, userId);
  }

  @Post('patterns/:id/pause')
  @ApiOperation({ summary: 'Pause CEP pattern' })
  @ApiResponse({ status: 200, description: 'Pattern paused', type: CepPattern })
  async pausePattern(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ): Promise<CepPattern> {
    return this.cepService.pausePattern(id, userId);
  }

  @Post('patterns/:id/process')
  @ApiOperation({ summary: 'Process single event through pattern' })
  @ApiResponse({ status: 200, description: 'Processing results' })
  async processEvent(
    @Param('id', ParseUUIDPipe) patternId: string,
    @Body() event: Record<string, any>,
  ): Promise<any> {
    const pattern = await this.cepService.getPattern(patternId);
    if (!pattern.processorId) {
      throw new Error('Pattern not associated with a processor');
    }
    return this.cepService.processEvent(pattern.processorId, event);
  }

  @Post('patterns/:id/process/batch')
  @ApiOperation({ summary: 'Process batch of events through pattern' })
  @ApiResponse({ status: 200, description: 'Processing results' })
  async processEventBatch(
    @Param('id', ParseUUIDPipe) patternId: string,
    @Body() body: { events: Record<string, any>[] },
  ): Promise<any> {
    const pattern = await this.cepService.getPattern(patternId);
    if (!pattern.processorId) {
      throw new Error('Pattern not associated with a processor');
    }
    return this.cepService.processEventBatch(pattern.processorId, body.events);
  }

  @Get('matches')
  @ApiOperation({ summary: 'Query CEP matches' })
  @ApiResponse({ status: 200, description: 'List of matches' })
  @ApiQuery({ name: 'patternId', required: false, type: String })
  @ApiQuery({ name: 'eventId', required: false, type: String })
  @ApiQuery({ name: 'fromDate', required: false, type: Date })
  @ApiQuery({ name: 'toDate', required: false, type: Date })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getMatches(
    @Query() query: CepMatchQueryDto,
  ): Promise<{ data: CepMatch[]; total: number }> {
    return this.cepService.getMatches(query);
  }

  @Get('alerts')
  @ApiOperation({ summary: 'Query CEP alerts' })
  @ApiResponse({ status: 200, description: 'List of alerts' })
  @ApiQuery({ name: 'patternId', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'severity', required: false, type: String })
  @ApiQuery({ name: 'fromDate', required: false, type: Date })
  @ApiQuery({ name: 'toDate', required: false, type: Date })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getAlerts(
    @Query() query: CepAlertQueryDto,
  ): Promise<{ data: CepAlert[]; total: number }> {
    return this.cepService.getAlerts(query);
  }

  @Post('alerts/:id/acknowledge')
  @ApiOperation({ summary: 'Acknowledge alert' })
  @ApiResponse({ status: 200, description: 'Alert acknowledged', type: CepAlert })
  async acknowledgeAlert(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CepAlertActionDto,
  ): Promise<CepAlert> {
    return this.cepService.acknowledgeAlert(id, dto);
  }

  @Post('alerts/:id/resolve')
  @ApiOperation({ summary: 'Resolve alert' })
  @ApiResponse({ status: 200, description: 'Alert resolved', type: CepAlert })
  async resolveAlert(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CepAlertActionDto,
  ): Promise<CepAlert> {
    return this.cepService.resolveAlert(id, dto);
  }
}