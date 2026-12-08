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
import { IntelligentDocumentPipelineService } from '../services/intelligent-document-pipeline.service';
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

@ApiTags('Intelligent Document Pipeline')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/intelligent-document-pipeline')
export class IntelligentDocumentPipelineController {
  constructor(private readonly service: IntelligentDocumentPipelineService) {}

  @Post('pipelines')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a document pipeline' })
  @ApiResponse({ status: 201, type: PipelineResponseDto })
  async createPipeline(
    @Req() req: any,
    @Body() dto: CreatePipelineDto,
  ): Promise<PipelineResponseDto> {
    return this.service.createPipeline(dto, req.orgId, req.user?.id);
  }

  @Get('pipelines')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List document pipelines' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'pipeline_type', required: false })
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
  @ApiOperation({ summary: 'Get a document pipeline by id' })
  @ApiResponse({ status: 200, type: PipelineResponseDto })
  async getPipeline(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<PipelineResponseDto> {
    return this.service.getPipeline(id, req.orgId);
  }

  @Put('pipelines/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a document pipeline' })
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
  @ApiOperation({ summary: 'Delete a document pipeline' })
  async deletePipeline(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deletePipeline(id, req.orgId);
  }

  @Post('pipelines/:id/documents')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Upload a document to a pipeline' })
  @ApiResponse({ status: 201 })
  async uploadDocument(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.uploadDocument(
      id,
      req.orgId,
      body.filename,
      body.original_filename,
      body.file_type,
      body.file_size_bytes,
      body.file_url,
      req.user?.id,
    );
  }

  @Post('documents/:id/process')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Process a document' })
  @ApiResponse({ status: 200 })
  async processDocument(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.processDocument(id, req.orgId);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get document pipeline statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
