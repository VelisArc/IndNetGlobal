import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { AdvancedDocumentIntelligenceService } from './services/advanced-document-intelligence.service';

@ApiTags('Advanced Document Intelligence')
@Controller(['api/v1/private/advanced-document-intelligence', 'private/advanced-document-intelligence'])
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AdvancedDocumentIntelligenceController {
  constructor(private readonly documentService: AdvancedDocumentIntelligenceService) {}

  @Post('documents/process')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Process a document with AI-powered extraction and analysis' })
  @ApiResponse({ status: 202, description: 'Document processing started' })
  @ApiConsumes('multipart/form-data')
  async processDocument(
    @Request() req,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: {
      documentType?: string;
      extractEntities?: boolean;
      extractKeyValuePairs?: boolean;
      extractTables?: boolean;
      validate?: boolean;
      generateSummary?: boolean;
      outputFormat?: 'json' | 'markdown' | 'txt';
    },
  ) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    return this.documentService.processDocument(file, {
      organizationId: req.user.organizationId,
      userId: req.user.id,
      ...body,
    });
  }

  @Get('documents')
  @ApiOperation({ summary: 'Get all documents for the organization' })
  @ApiResponse({ status: 200, description: 'List of documents' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'page', required: false, type: () => Number, defaultValue: 1 })
  @ApiQuery({ name: 'limit', required: false, type: () => Number, defaultValue: 20 })
  async findAll(
    @Request() req,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('page', { defaultValue: 1 }) page: number = 1,
    @Query('limit', { defaultValue: 20 }) limit: number = 20,
  ) {
    return this.documentService.findAllDocuments(req.user.organizationId, {
      status,
      type,
      page,
      limit,
    });
  }

  @Get('documents/:id')
  @ApiOperation({ summary: 'Get a specific document by ID' })
  @ApiResponse({ status: 200, description: 'Document found' })
  @ApiResponse({ status: 404, description: 'Document not found' })
  async findOne(@Request() req, @Param('id') id: string) {
    return this.documentService.findDocumentById(id, req.user.organizationId);
  }

  @Get('documents/:id/content')
  @ApiOperation({ summary: 'Get extracted content from a document' })
  @ApiResponse({ status: 200, description: 'Document content retrieved' })
  async getDocumentContent(@Request() req, @Param('id') id: string) {
    return this.documentService.getDocumentContent(id, req.user.organizationId);
  }

  @Delete('documents/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a document' })
  async delete(@Request() req, @Param('id') id: string) {
    await this.documentService.deleteDocument(id, req.user.organizationId);
  }

  @Get('models')
  @ApiOperation({ summary: 'Get all document processing models' })
  @ApiResponse({ status: 200, description: 'List of models' })
  async getModels(@Request() req) {
    return this.documentService.listModels(req.user.organizationId);
  }

  @Post('models')
  @ApiOperation({ summary: 'Create a new document processing model' })
  @ApiResponse({ status: 201, description: 'Model created successfully' })
  async createModel(@Request() req, @Body() createDto: any) {
    return this.documentService.createModel(createDto, req.user.organizationId, req.user.id);
  }

  @Get('extraction-rules')
  @ApiOperation({ summary: 'Get extraction rules for a document type' })
  @ApiResponse({ status: 200, description: 'Extraction rules retrieved' })
  @ApiQuery({ name: 'documentType', required: true })
  async getExtractionRules(@Query('documentType') documentType: string) {
    return this.documentService.getExtractionRules(documentType);
  }

  @Post('validation-rules')
  @ApiOperation({ summary: 'Create validation rules for a document type' })
  @ApiResponse({ status: 201, description: 'Validation rules created' })
  async createValidationRules(@Body() createDto: any) {
    return this.documentService.createValidationRules(createDto);
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Get document processing analytics' })
  @ApiResponse({ status: 200, description: 'Analytics data retrieved' })
  async getAnalytics(@Request() req, @Query('page', { defaultValue: 1 }) page: number = 1) {
    return this.documentService.getAnalytics(req.user.organizationId, page);
  }
}