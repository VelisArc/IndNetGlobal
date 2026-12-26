import { Body, Controller, ForbiddenException, Get, NotFoundException, Param, ParseUUIDPipe, Post,
  Query, Req, Res, UploadedFile, UseGuards, UseInterceptors, Delete, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createHash } from 'crypto';
import { createReadStream, existsSync } from 'fs';
import { basename, extname, isAbsolute, join } from 'path';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { appConfig } from '../config/app.config';
import { DOCUMENT_EXTENSIONS, attachmentContentDisposition, removeFileQuietly, validateUploadedFile } from '../utils/upload-validation.util';
import { parseBoundedInt, requireUuid } from '../utils/validation.util';
import { DocumentService } from './document.service';
import { DocumentSharingService } from './document-sharing.service';
import { documentUploadOptions } from './document.controller';

@Controller('api/v1/private/document-sharing')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.PRODUCT_DESIGNER, Role.VIEWER)
export class DocumentSharingController {
  constructor(private readonly sharing: DocumentSharingService, private readonly documents: DocumentService) {}

  @Get('inbox')
  inbox(@Req() req: any, @Query('page') page?: string) {
    return this.sharing.shared(req.user.organization_id, req.user.id, parseBoundedInt(page, 1, 1, 100000));
  }

  @Get('members')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  members(@Req() req: any, @Query('q') q?: string) {
    return this.sharing.members(req.user.organization_id, q);
  }

  @Get(':id/access')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  access(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.sharing.accessList(req.user.organization_id, id);
  }

  @Delete(':id/access/:userId')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  revoke(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.sharing.revoke(req.user.organization_id, req.user.id, id, userId);
  }

  @Get(':id/file')
  async file(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Query('preview') preview: string, @Res() res: any) {
    const permission = await this.sharing.permission(req.user.organization_id, req.user.id, id);
    if (preview !== '1' && permission === 'view') throw new ForbiddenException('Download permission required');
    const record = await this.documents.getDownloadRecord(req.user.organization_id, id);
    const filename = basename(record.url);
    const types: Record<string, string> = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.txt': 'text/plain; charset=utf-8' };
    if (preview === '1' && !types[extname(filename).toLowerCase()]) throw new BadRequestException('Preview unavailable for this file type');
    const root = isAbsolute(appConfig.uploadDir) ? appConfig.uploadDir : join(process.cwd(), appConfig.uploadDir);
    const path = join(root, 'documents', filename);
    if (!existsSync(path)) throw new NotFoundException('Document file not found');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', preview === '1' ? 'inline' : attachmentContentDisposition(record.name));
    if (preview === '1') {
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('Content-Type', types[extname(filename).toLowerCase()]);
    }
    return res.sendFile(path);
  }

  @Post(':id/versions')
  @UseInterceptors(FileInterceptor('file', documentUploadOptions))
  async version(@Req() req: any, @Param('id') id: string, @UploadedFile() file: Express.Multer.File,
    @Body() body: { notes?: string; client_request_id?: string }) {
    if (!file) throw new BadRequestException('No file uploaded');
    const url = '/uploads/documents/' + file.filename;
    try {
      requireUuid(id, 'document id');
      if (body?.client_request_id) requireUuid(body.client_request_id, 'client_request_id');
      await validateUploadedFile(file, { allowedExtensions: DOCUMENT_EXTENSIONS,
        maxBytes: parseInt(appConfig.uploadMaxSize || process.env.MAX_FILE_SIZE || '10485760', 10) });
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(file.path)) hash.update(chunk);
      const version = await this.documents.uploadVersion(id, file, body?.notes, req.user.id,
        req.user.organization_id, body?.client_request_id, hash.digest('hex'), true);
      if (version.url !== url) await removeFileQuietly(file.path);
      return version;
    } catch (error) {
      if (!await this.documents.isFileReferenced(url).catch(() => true)) await removeFileQuietly(file.path);
      throw error;
    }
  }
}
