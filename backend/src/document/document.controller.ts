import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Query,
  Body,
  Param,
  Req,
  Res,
  UseGuards,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  NotFoundException,
  ParseUUIDPipe,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { basename, extname, isAbsolute, join } from 'path';
import { v4 as uuidv4 } from 'uuid';
import { createReadStream, existsSync, mkdirSync } from 'fs';
import { createHash } from 'crypto';
import { DocumentService } from './document.service';
import { DocumentSharingService } from './document-sharing.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { appConfig } from '../config/app.config';
import {
  DOCUMENT_EXTENSIONS,
  attachmentContentDisposition,
  decodeUploadFilename,
  removeFileQuietly,
  validateUploadedFile,
} from '../utils/upload-validation.util';
import {
  parseBoundedInt,
  requireDate,
  requireFields,
  requireString,
  requireUuid,
} from '../utils/validation.util';

const UPLOAD_DIR = isAbsolute(appConfig.uploadDir)
  ? join(appConfig.uploadDir, 'documents')
  : join(process.cwd(), appConfig.uploadDir, 'documents');

export const documentUploadOptions = {
      storage: diskStorage({
        destination: (req: any, file: any, cb: any) => {
          if (!existsSync(UPLOAD_DIR)) {
            mkdirSync(UPLOAD_DIR, { recursive: true });
          }
          cb(null, UPLOAD_DIR);
        },
        filename: (req: any, file: any, cb: any) => {
          const uniqueName = `${uuidv4()}${extname(decodeUploadFilename(file.originalname))}`;
          cb(null, uniqueName);
        },
      }),
      limits: {
        fileSize: parseInt(
          appConfig.uploadMaxSize || process.env.MAX_FILE_SIZE || '10485760',
          10,
        ),
      },
      fileFilter: (_req: any, file: any, cb: any) => {
        // Allow-list safe document/media types. SVG/HTML are deliberately
        // excluded because they can execute script on the API origin.
        const allowed = appConfig.uploadAllowedMimeTypes.map((mime) =>
          mime.trim(),
        );
        if (!allowed.includes(file.mimetype)) {
          return cb(
            new BadRequestException(`Unsupported file type: ${file.mimetype}`),
            false,
          );
        }
        cb(null, true);
      },
    };

@Controller('api/v1/private/documents')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DocumentController {
  constructor(private readonly docService: DocumentService, private readonly sharing: DocumentSharingService) {}

  @Post('upload')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @UseInterceptors(FileInterceptor('file', documentUploadOptions))
  async upload(@UploadedFile() file: any, @Body() body: any, @Req() req: any) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    try {
      await validateUploadedFile(file, {
        allowedExtensions: DOCUMENT_EXTENSIONS,
        maxBytes: parseInt(
          appConfig.uploadMaxSize || process.env.MAX_FILE_SIZE || '10485760',
          10,
        ),
      });
    } catch (error) {
      await removeFileQuietly(file.path);
      throw error;
    }
    try {
      return await this.docService.uploadDocument(
        {
          name: body.name || decodeUploadFilename(file.originalname),
          type: body.type || 'other',
          description: body.description,
          url: `/uploads/documents/${file.filename}`,
          file_size_mb: Math.ceil((file.size / 1024 / 1024) * 100) / 100,
          organization_id: req.user.organization_id,
          uploaded_by: req.user.id,
        },
        req.user.id,
      );
    } catch (error) {
      const referenced = await this.docService.isFileReferenced(`/uploads/documents/${file.filename}`).catch(() => true);
      if (!referenced) await removeFileQuietly(file.path);
      throw error;
    }
  }

  @Get()
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getDocuments(@Query('type') type: string, @Req() req: any) {
    return this.docService.getDocuments(req.user.organization_id, type);
  }

  // Static routes MUST be declared before ':id', otherwise Nest matches
  // `expiring` as a document id and ParseUUIDPipe returns 400.
  @Get('expiring')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getExpiring(@Req() req: any, @Query('days') days: string) {
    return this.docService.getExpiringDocuments(
      req.user.organization_id,
      parseBoundedInt(days, 30, 1, 3650),
    );
  }

  @Get(':id')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getDocument(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.docService.getDocumentById(req.user.organization_id, id);
  }

  @Delete(':id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async deleteDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.docService.deleteDocument(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }

  @Get(':id/download')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async downloadDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @Res() res: any,
  ) {
    const doc = await this.docService.getDownloadRecord(
      req.user.organization_id,
      id,
    );
    if (!doc) {
      throw new NotFoundException('Document not found or access denied');
    }

    const filename = basename(doc.url);
    const physicalPath = join(UPLOAD_DIR, filename);

    if (!existsSync(physicalPath)) {
      throw new NotFoundException('Physical file not found');
    }

    res.setHeader(
      'Content-Disposition',
      attachmentContentDisposition(doc.name),
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(physicalPath);
  }

  @Post('share')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async shareDocument(@Body() body: any, @Req() req: any) {
    requireUuid(body?.document_id, 'document id');
    return this.sharing.grant(req.user.organization_id, req.user.id, body.document_id, body.user_ids, body.permission);
  }

  // Compliance Checklists
  @Post('compliance/checklists')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createChecklist(@Body() body: any, @Req() req: any) {
    requireFields(body, ['name', 'items']);
    if (!Array.isArray(body.items)) {
      throw new BadRequestException('items must be an array');
    }
    return this.docService.createComplianceChecklist({
      items: body.items,
      assigned_to: body.assigned_to,
      due_date: body.due_date,
      name: requireString(body.name, 'name', { max: 300 }),
      organization_id: req.user.organization_id,
    }, req.user.id);
  }

  @Get('compliance/checklists')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async getChecklists(@Req() req: any) {
    return this.docService.getComplianceChecklists(req.user.organization_id);
  }

  @Post('compliance/checklists/:id/review')
  @Roles(Role.ORG_ADMIN, Role.APPROVER)
  async reviewChecklist(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.docService.reviewCompliance(
      id,
      {
        ...body,
        reviewed_by: req.user.id,
      },
      req.user.organization_id,
    );
  }

  @Get('compliance/checklists/:id/reviews')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async getChecklistReviews(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.docService.complianceReviews(id, req.user.organization_id);
  }

  @Post('compliance/checklists/:id/reopen')
  @Roles(Role.ORG_ADMIN, Role.APPROVER)
  async reopenChecklist(@Param('id', ParseUUIDPipe) id: string, @Body() body: any, @Req() req: any) {
    return this.docService.reopenCompliance(id, req.user.organization_id, req.user.id, body?.reason);
  }

  // ============================================================
  // Document Versioning
  // ============================================================

  @Post(':id/versions')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @UseInterceptors(FileInterceptor('file', documentUploadOptions))
  async createVersion(
    @Param('id') id: string,
    @Body() body: { url: string; file_size_mb?: number; notes?: string; client_request_id?: string },
    @Req() req: any,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (file) {
      try {
        requireUuid(id, 'document id');
        if (body?.client_request_id) requireUuid(body.client_request_id, 'client_request_id');
        await validateUploadedFile(file, {
          allowedExtensions: DOCUMENT_EXTENSIONS,
          maxBytes: parseInt(appConfig.uploadMaxSize || process.env.MAX_FILE_SIZE || '10485760', 10),
        });
        const hash = createHash('sha256');
        for await (const chunk of createReadStream(file.path)) hash.update(chunk);
        const checksum = hash.digest('hex');
        const version = await this.docService.uploadVersion(id, file, body?.notes, req.user.id, req.user.organization_id,
          body?.client_request_id, checksum);
        if (version.url !== `/uploads/documents/${file.filename}`) await removeFileQuietly(file.path);
        return version;
      } catch (error) {
        const referenced = await this.docService.isFileReferenced(`/uploads/documents/${file.filename}`).catch(() => true);
        if (!referenced) await removeFileQuietly(file.path);
        throw error;
      }
    }
    requireUuid(id, 'document id');
    return this.docService.createNewVersion(
      id,
      { url: body?.url, file_size_mb: body?.file_size_mb, notes: body?.notes, uploaded_by: req.user.id },
      req.user.id,
      req.user.organization_id,
    );
  }

  @Get(':id/versions')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getVersions(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.docService.getVersions(id, req.user.organization_id);
  }

  @Get(':id/versions/:version')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('version', ParseIntPipe) version: number,
    @Req() req: any,
  ) {
    if (version < 1) throw new BadRequestException('version must be a positive integer');
    return this.docService.getVersion(
      id,
      version,
      req.user.organization_id,
    );
  }

  @Get(':id/versions/:version/download')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER)
  async downloadVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('version', ParseIntPipe) version: number,
    @Req() req: any,
    @Res() res: any,
  ) {
    const record = await this.docService.getDownloadRecord(req.user.organization_id, id, version);
    const physicalPath = join(UPLOAD_DIR, basename(record.url));
    if (!existsSync(physicalPath)) throw new NotFoundException('Document file not found');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', attachmentContentDisposition(record.name));
    res.sendFile(physicalPath);
  }

  @Post(':id/versions/:version/restore')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async restoreVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('version', ParseIntPipe) version: number,
    @Req() req: any,
  ) {
    if (version < 1) throw new BadRequestException('version must be a positive integer');
    return this.docService.restoreVersion(
      id,
      version,
      req.user.id,
      req.user.organization_id,
    );
  }

  // ============================================================
  // Virus Scan
  // ============================================================

  @Post(':id/scan')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async scanForVirus(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.docService.scanForVirus(id, req.user.organization_id, req.user.id);
  }

  @Post('scan-all')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.ORG_ADMIN)
  async bulkScan(@Req() req: any, @Query('cursor') cursor?: string, @Query('limit') limit?: string) {
    return this.docService.bulkScan(req.user.organization_id, req.user.id, cursor, parseBoundedInt(limit, 10, 1, 20));
  }

  // ============================================================
  // OCR
  // ============================================================

  @Post(':id/ocr')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async performOCR(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { force?: boolean },
    @Req() req: any,
  ) {
    return this.docService.performOCR(
      id,
      body?.force ?? false,
      req.user.organization_id,
    );
  }

  // ============================================================
  // Watermarking
  // ============================================================

  @Post(':id/watermark')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async setWatermark(
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      text: string;
      opacity?: number;
      position?:
        | 'top-left'
        | 'top-right'
        | 'bottom-left'
        | 'bottom-right'
        | 'center';
    },
    @Req() req: any,
  ) {
    return this.docService.setWatermarkConfig(
      id,
      body,
      req.user.organization_id,
    );
  }

  @Get(':id/watermarked-url')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getWatermarkedUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.docService.getWatermarkedUrl(id, req.user.organization_id);
  }

  // ============================================================
  // Expiration & Retention
  // ============================================================

  @Post(':id/expiration')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async setExpiration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { expires_at: string },
    @Req() req: any,
  ) {
    return this.docService.setExpiration(
      id,
      requireDate(body?.expires_at, 'expires_at'),
      req.user.id,
      req.user.organization_id,
    );
  }

  @Post('retention/apply')
  @Roles(Role.ORG_ADMIN)
  async applyRetention(
    @Body() body: { retention_days: number },
    @Req() req: any,
  ) {
    return this.docService.applyRetentionPolicy(
      req.user.organization_id,
      body.retention_days,
    );
  }

  // ============================================================
  // E-Signature
  // ============================================================

  @Get(':id/signature/requests')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async listSignatureRequests(@Param('id', ParseUUIDPipe) id: string, @Query('page') page: string, @Req() req: any) {
    return this.docService.listSignatureRequests(id, req.user.organization_id, parseBoundedInt(page, 1, 1, 1000000));
  }

  @Post(':id/signature/requests/:requestId/cancel')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async cancelSignature(@Param('id', ParseUUIDPipe) id: string,
    @Param('requestId', ParseUUIDPipe) requestId: string, @Req() req: any) {
    return this.docService.manageSignatureRequest(id, requestId, req.user.organization_id, req.user.id, 'cancel');
  }

  @Post(':id/signature/requests/:requestId/reissue')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async reissueSignature(@Param('id', ParseUUIDPipe) id: string,
    @Param('requestId', ParseUUIDPipe) requestId: string, @Req() req: any) {
    return this.docService.manageSignatureRequest(id, requestId, req.user.organization_id, req.user.id, 'reissue');
  }

  @Post(':id/signature/request')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async requestSignature(
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      signer_email: string;
      signer_name: string;
      expires_in_days?: number;
    },
    @Req() req: any,
  ) {
    return this.docService.requestSignature(
      id,
      body,
      req.user.id,
      req.user.organization_id,
    );
  }

  @Public()
  @Post('signature/sign')
  async signDocument(
    @Body() body: { token: string; signature_data: string },
    @Req() req: any,
  ) {
    requireFields(body, ['token', 'signature_data']);
    // Never trust network metadata supplied by the signer; derive it from the
    // actual request so the signature audit trail is meaningful.
    return this.docService.signDocument(body.token, {
      signature_data: body.signature_data,
      ip_address: req.ip || req.socket?.remoteAddress || '',
      user_agent: req.headers?.['user-agent'] || '',
    });
  }
}
