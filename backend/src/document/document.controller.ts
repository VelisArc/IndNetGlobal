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
} from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname, join, basename } from 'path';
import { v4 as uuidv4 } from 'uuid';
import { existsSync, mkdirSync } from 'fs';
import { DocumentService } from './document.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const UPLOAD_DIR = join(process.cwd(), 'uploads', 'documents');

@Controller('api/v1/private/documents')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DocumentController {
  constructor(private readonly docService: DocumentService) {}

  @Post('upload')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (req: any, file: any, cb: any) => {
          if (!existsSync(UPLOAD_DIR)) {
            mkdirSync(UPLOAD_DIR, { recursive: true });
          }
          cb(null, UPLOAD_DIR);
        },
        filename: (req: any, file: any, cb: any) => {
          const uniqueName = `${uuidv4()}${extname(file.originalname)}`;
          cb(null, uniqueName);
        },
      }),
      limits: {
        fileSize: parseInt(process.env.MAX_FILE_SIZE || '10485760', 10),
      },
    }),
  )
  async upload(@UploadedFile() file: any, @Body() body: any, @Req() req: any) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.docService.uploadDocument(
      {
        name: body.name || file.originalname,
        type: body.type || 'other',
        description: body.description,
        url: `/uploads/documents/${file.filename}`,
        file_size_mb: Math.round((file.size / 1024 / 1024) * 100) / 100,
        organization_id: req.user.organization_id,
        uploaded_by: req.user.id,
      },
      req.user.id,
    );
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
    const doc = await this.docService.getDocumentById(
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

    res.setHeader('Content-Disposition', `attachment; filename="${doc.name}"`);
    res.sendFile(physicalPath);
  }

  @Post('share')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async shareDocument(@Body() body: any, @Req() req: any) {
    return this.docService.shareDocument({
      ...body,
      shared_by: req.user.id,
    });
  }

  // Compliance Checklists
  @Post('compliance/checklists')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createChecklist(@Body() body: any, @Req() req: any) {
    return this.docService.createComplianceChecklist({
      ...body,
      organization_id: req.user.organization_id,
    });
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
    return this.docService.reviewCompliance(id, {
      ...body,
      reviewed_by: req.user.id,
    });
  }

  // ============================================================
  // Document Versioning
  // ============================================================

  @Post(':id/versions')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { url: string; file_size_mb?: number; notes?: string },
    @Req() req: any,
  ) {
    return this.docService.createNewVersion(
      id,
      { ...body, uploaded_by: req.user.id },
      req.user.id,
    );
  }

  @Get(':id/versions')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getVersions(@Param('id', ParseUUIDPipe) id: string) {
    return this.docService.getVersions(id);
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
    @Param('version') version: string,
  ) {
    return this.docService.getVersion(id, parseInt(version, 10));
  }

  @Post(':id/versions/:version/restore')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async restoreVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('version') version: string,
    @Req() req: any,
  ) {
    return this.docService.restoreVersion(
      id,
      parseInt(version, 10),
      req.user.id,
    );
  }

  // ============================================================
  // Virus Scan
  // ============================================================

  @Post(':id/scan')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async scanForVirus(@Param('id', ParseUUIDPipe) id: string) {
    return this.docService.scanForVirus(id);
  }

  @Post('scan-all')
  @Roles(Role.ORG_ADMIN)
  async bulkScan(@Req() req: any) {
    return this.docService.bulkScan(req.user.organization_id);
  }

  // ============================================================
  // OCR
  // ============================================================

  @Post(':id/ocr')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async performOCR(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { force?: boolean },
  ) {
    return this.docService.performOCR(id, body.force);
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
  ) {
    return this.docService.setWatermarkConfig(id, body);
  }

  @Get(':id/watermarked-url')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getWatermarkedUrl(@Param('id', ParseUUIDPipe) id: string) {
    return this.docService.getWatermarkedUrl(id);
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
      new Date(body.expires_at),
      req.user.id,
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

  @Get('expiring')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getExpiring(@Req() req: any, @Query('days') days: string) {
    return this.docService.getExpiringDocuments(
      req.user.organization_id,
      days ? parseInt(days, 10) : 30,
    );
  }

  // ============================================================
  // E-Signature
  // ============================================================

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
    return this.docService.requestSignature(id, body, req.user.id);
  }

  @Public()
  @Post('signature/sign')
  async signDocument(
    @Body()
    body: {
      token: string;
      signature_data: string;
      ip_address: string;
      user_agent: string;
    },
  ) {
    return this.docService.signDocument(body.token, body);
  }
}
