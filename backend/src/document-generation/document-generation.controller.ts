import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { DocumentGenerationService } from './document-generation.service';
import {
  CreateTemplateDto,
  GenerateDocumentDto,
  PreviewDto,
  TemplateStatusDto,
  UpdateTemplateDto,
  VoidDocumentDto,
} from './dto';

@ApiTags('document-generation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/document-generation')
export class DocumentGenerationController {
  constructor(private readonly documents: DocumentGenerationService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Template and generated document dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.documents.dashboard(user.organization_id);
  }

  @Get('templates')
  @Roles('admin', 'owner', 'member', 'viewer')
  listTemplates(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('type') type?: string,
  ) {
    return this.documents.listTemplates(user.organization_id, { status, type });
  }

  @Post('templates')
  @Roles('admin', 'owner', 'member')
  createTemplate(@CurrentUser() user: any, @Body() dto: CreateTemplateDto) {
    return this.documents.createTemplate(user.sub, user.organization_id, dto);
  }

  @Get('templates/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getTemplate(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.getTemplate(user.organization_id, id);
  }

  @Patch('templates/:id')
  @Roles('admin', 'owner', 'member')
  updateTemplate(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTemplateDto,
  ) {
    return this.documents.updateTemplate(user.sub, user.organization_id, id, dto);
  }

  @Post('templates/:id/status')
  @Roles('admin', 'owner', 'member')
  setTemplateStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TemplateStatusDto,
  ) {
    return this.documents.setTemplateStatus(
      user.sub,
      user.organization_id,
      id,
      dto.status,
    );
  }

  @Post('preview')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Validate and render template content without saving' })
  preview(@CurrentUser() user: any, @Body() dto: PreviewDto) {
    return this.documents.preview({
      content: dto.content,
      payload: dto.payload,
    });
  }

  @Get('documents')
  @Roles('admin', 'owner', 'member', 'viewer')
  listDocuments(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('templateId') templateId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.documents.listDocuments(user.organization_id, {
      status,
      templateId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('documents')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Generate a document from an active template' })
  generate(@CurrentUser() user: any, @Body() dto: GenerateDocumentDto) {
    return this.documents.generate(user.sub, user.organization_id, dto);
  }

  @Get('documents/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getDocument(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.getDocument(user.organization_id, id);
  }

  @Get('documents/:id/export')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Export a generated document as text' })
  exportDocument(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.exportDocument(user.organization_id, id);
  }

  @Post('documents/:id/finalize')
  @Roles('admin', 'owner', 'member')
  finalize(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.finalize(user.sub, user.organization_id, id);
  }

  @Post('documents/:id/void')
  @Roles('admin', 'owner', 'member')
  voidDocument(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidDocumentDto,
  ) {
    return this.documents.voidDocument(
      user.sub,
      user.organization_id,
      id,
      dto.reason,
    );
  }
}
