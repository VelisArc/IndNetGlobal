import { Controller, Get, Post, Put, Delete, Param, Body, UseGuards, ForbiddenException } from '@nestjs/common';
import { DocumentService } from './document.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/auth/current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.interface.js';
import { CreateDocumentDto, UpdateDocumentDto } from './dto/document.dto.js';

@Controller('api/v1/documents')
@UseGuards(JwtAuthGuard)
export class DocumentController {
  constructor(private readonly documentService: DocumentService) {}

  @Get()
  async getAll(@CurrentUser() user: AuthUser) {
    return this.documentService.findByOrg(user.organizationId || '');
  }

  @Get(':id')
  async getById(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const document = await this.documentService.findById(id);
    if (!document || document.org_id !== user.organizationId) {
      throw new ForbiddenException('You cannot access this document');
    }
    return document;
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() body: CreateDocumentDto) {
    return this.documentService.create({ ...body, org_id: user.organizationId, uploaded_by: user.id });
  }

  @Put(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: UpdateDocumentDto) {
    const document = await this.documentService.findById(id);
    if (!document || document.org_id !== user.organizationId) {
      throw new ForbiddenException('You cannot update this document');
    }
    return this.documentService.update(id, body);
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const document = await this.documentService.findById(id);
    if (!document || document.org_id !== user.organizationId) {
      throw new ForbiddenException('You cannot delete this document');
    }
    return this.documentService.remove(id);
  }
}
