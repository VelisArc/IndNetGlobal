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
import { RealTimeStreamingAnalyticsService } from '../services/real-time-streaming-analytics.service';
import {
  CreatePipelineDto,
  UpdatePipelineDto,
  ListPipelinesDto,
  PipelineResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Real-Time Streaming Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/real-time-streaming-analytics')
export class RealTimeStreamingAnalyticsController {
  constructor(private readonly service: RealTimeStreamingAnalyticsService) {}

  @Post('pipelines')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a stream pipeline' })
  @ApiResponse({ status: 201, type: PipelineResponseDto })
  async createPipeline(
    @Req() req: any,
    @Body() dto: CreatePipelineDto,
  ): Promise<PipelineResponseDto> {
    return this.service.createPipeline(dto, req.orgId, req.user?.id);
  }

  @Get('pipelines')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List stream pipelines' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'stream_source_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listPipelines(
    @Req() req: any,
    @Query() dto: ListPipelinesDto,
  ): Promise<any> {
    return this.service.listPipelines(dto, req.orgId);
  }

  @Get('pipelines/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a stream pipeline by id' })
  @ApiResponse({ status: 200, type: PipelineResponseDto })
  async getPipeline(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<PipelineResponseDto> {
    return this.service.getPipeline(id, req.orgId);
  }

  @Put('pipelines/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a stream pipeline' })
  @ApiResponse({ status: 200, type: PipelineResponseDto })
  async updatePipeline(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePipelineDto,
  ): Promise<PipelineResponseDto> {
    return this.service.updatePipeline(id, dto, req.orgId);
  }

  @Delete('pipelines/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a stream pipeline' })
  async deletePipeline(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deletePipeline(id, req.orgId);
  }

  @Post('pipelines/:id/start')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Start a stream pipeline' })
  @ApiResponse({ status: 200 })
  async startPipeline(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.startPipeline(id, req.orgId);
  }

  @Post('pipelines/:id/stop')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Stop a stream pipeline' })
  @ApiResponse({ status: 200 })
  async stopPipeline(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.stopPipeline(id, req.orgId);
  }

  @Post('pipelines/:id/ingest')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Ingest an event into a stream pipeline' })
  @ApiResponse({ status: 201 })
  async ingestEvent(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.ingestEvent(
      id,
      req.orgId,
      body.event_data,
      body.event_type,
      body.timestamp ? new Date(body.timestamp) : undefined,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get streaming analytics statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
