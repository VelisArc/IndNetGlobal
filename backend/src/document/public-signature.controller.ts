import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Res,
  NotFoundException,
  Post,
  Req,
} from '@nestjs/common';
import { basename, isAbsolute, join } from 'path';
import { existsSync } from 'fs';
import { appConfig } from '../config/app.config';
import { attachmentContentDisposition } from '../utils/upload-validation.util';
import { DocumentService } from './document.service';
import { Public } from '../auth/decorators/public.decorator';
import { getClientIp } from '../utils/request-client.util';

/**
 * External e-signature flow. The token is the bearer credential emailed to the
 * signer. The document download is available only while the request is pending.
 */
@Controller('api/v1/public/signatures')
export class PublicSignatureController {
  constructor(private readonly documentService: DocumentService) {}

  @Public()
  @Get(':token/document')
  async downloadDocument(@Param('token') token: string, @Res() res: any) {
    const doc = await this.documentService.getSigningDownload(token);
    const directory = isAbsolute(appConfig.uploadDir)
      ? join(appConfig.uploadDir, 'documents')
      : join(process.cwd(), appConfig.uploadDir, 'documents');
    const file = join(directory, basename(doc.url));
    if (!existsSync(file)) throw new NotFoundException('Signing document is unavailable');
    res.setHeader('Content-Disposition', attachmentContentDisposition(doc.name));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(file);
  }

  @Public()
  @Get(':token')
  async getRequest(@Param('token') token: string) {
    return this.documentService.getSignatureRequest(token);
  }

  @Public()
  @Post(':token')
  async sign(
    @Param('token') token: string,
    @Body() body: { signature_data?: string },
    @Req() req: any,
    @Headers('user-agent') userAgent?: string,
  ) {
    const signature = String(body?.signature_data || '').trim();
    if (signature.length < 2) {
      throw new BadRequestException('A signature is required');
    }
    if (signature.length > 5000) {
      throw new BadRequestException('Signature payload is too large');
    }

    return this.documentService.signDocument(token, {
      signature_data: signature,
      ip_address: getClientIp(req),
      user_agent: userAgent || 'unknown',
    });
  }
}
