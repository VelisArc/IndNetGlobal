import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
  UseInterceptors,
  UploadedFile,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery, ApiConsumes } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';

import { IDPService } from '../services/idp.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { User } from '../../iam/entities/user.entity';

const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().user,
);

@ApiTags('Intelligent Document Processing')
@ApiBearerAuth()
@Controller('api/v1/private/intelligent-document-processing')
@UseGuards(JwtAuthGuard, OrgScopeGuard)
export class IDPController {
  constructor(private readonly idpService: IDPService) {}

  // ==================== DOCUMENT UPLOAD & PROCESSING ====================

  @Post('documents/upload')
  @ApiOperation({ summary: 'Upload document for processing' })
  @ApiResponse({ status: 201, description: 'Document uploaded and queued for processing' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  async uploadDocument(
    @CurrentUser() user: User,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: {
      documentType?: string;
      sourceChannel?: string;
      supplierId?: string;
      priority?: 'low' | 'normal' | 'high' | 'urgent';
      tags?: string;
      customFields?: string;
    },
  ): Promise<any> {
    return this.idpService.uploadDocument(user.organization_id, user.id, {
      file,
      documentType: body.documentType as any,
      sourceChannel: body.sourceChannel as any,
      supplierId: body.supplierId,
      priority: body.priority,
      tags: body.tags?.split(',') || [],
      customFields: body.customFields ? JSON.parse(body.customFields) : {},
    });
  }

  @Post('documents/:jobId/process')
  @ApiOperation({ summary: 'Process uploaded document' })
  @ApiResponse({ status: 200, description: 'Document processed' })
  @ApiParam({ name: 'jobId', description: 'Processing job ID' })
  async processDocument(
    @CurrentUser() user: User,
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Body() options: {
      templateId?: string;
      ocrEngineId?: string;
      autoPost?: boolean;
      skipValidation?: boolean;
      priority?: 'low' | 'normal' | 'high' | 'urgent';
    },
  ): Promise<any> {
    return this.idpService.processDocument(jobId, user.organization_id, options);
  }

  @Get('documents/:jobId')
  @ApiOperation({ summary: 'Get document processing job' })
  @ApiResponse({ status: 200, description: 'Processing job details' })
  @ApiParam({ name: 'jobId', description: 'Processing job ID' })
  async getDocumentJob(
    @CurrentUser() user: User,
    @Param('jobId', ParseUUIDPipe) jobId: string,
  ): Promise<any> {
    return this.idpService.getJob(jobId, user.organization_id);
  }

  @Get('documents')
  @ApiOperation({ summary: 'List document processing jobs' })
  @ApiResponse({ status: 200, description: 'Processing jobs' })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'documentType', required: false, type: String })
  @ApiQuery({ name: 'sourceId', required: false, type: String })
  @ApiQuery({ name: 'dateFrom', required: false, type: String })
  @ApiQuery({ name: 'dateTo', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async listDocumentJobs(
    @CurrentUser() user: User,
    @Query() filters: any,
  ): Promise<any> {
    const { page = 1, limit = 20, ...filterOptions } = filters;
    const offset = (page - 1) * limit;
    return this.idpService.listJobs(user.organization_id, filterOptions, limit, offset);
  }

  // ==================== TEMPLATE MANAGEMENT ====================

  @Post('templates')
  @ApiOperation({ summary: 'Create document template' })
  @ApiResponse({ status: 201, description: 'Template created' })
  async createTemplate(
    @CurrentUser() user: User,
    @Body() data: any,
  ): Promise<any> {
    return this.idpService.createTemplate(user.organization_id, user.id, data);
  }

  @Get('templates')
  @ApiOperation({ summary: 'Get document templates' })
  @ApiResponse({ status: 200, description: 'Document templates' })
  @ApiQuery({ name: 'documentType', required: false, type: String })
  async getTemplates(
    @CurrentUser() user: User,
    @Query('documentType') documentType?: string,
  ): Promise<any[]> {
    return this.idpService.getTemplates(user.organization_id, documentType);
  }

  // ==================== OCR ENGINE MANAGEMENT ====================

  @Post('ocr-engines')
  @ApiOperation({ summary: 'Create OCR engine configuration' })
  @ApiResponse({ status: 201, description: 'OCR engine created' })
  async createOCREngine(
    @CurrentUser() user: User,
    @Body() data: any,
  ): Promise<any> {
    return this.idpService.createOCREngine(user.organization_id, user.id, data);
  }

  @Get('ocr-engines')
  @ApiOperation({ summary: 'Get OCR engines' })
  @ApiResponse({ status: 200, description: 'OCR engines' })
  async getOCREngines(
    @CurrentUser() user: User,
  ): Promise<any[]> {
    return this.idpService.getOCREngines(user.organization_id);
  }

  // ==================== VALIDATION RULES ====================

  @Post('validation-rules')
  @ApiOperation({ summary: 'Create validation rule' })
  @ApiResponse({ status: 201, description: 'Validation rule created' })
  async createValidationRule(
    @CurrentUser() user: User,
    @Body() data: any,
  ): Promise<any> {
    return this.idpService.createValidationRule(user.organization_id, user.id, data);
  }

  // ==================== ANALYTICS ====================

  @Get('analytics')
  @ApiOperation({ summary: 'Get IDP analytics' })
  @ApiResponse({ status: 200, description: 'Processing analytics' })
  @ApiQuery({ name: 'days', required: false, type: Number, example: 30 })
  async getAnalytics(
    @CurrentUser() user: User,
    @Query('days') days?: number,
  ): Promise<any[]> {
    return this.idpService.getAnalytics(user.organization_id, days);
  }
}
