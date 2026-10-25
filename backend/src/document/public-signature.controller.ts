import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { DocumentService } from './document.service';
import { Public } from '../auth/decorators/public.decorator';
import { getClientIp } from '../utils/request-client.util';

/**
 * External e-signature flow. The token is the bearer credential emailed to the
 * signer, so these routes are public by design; they never expose document
 * content, only the signature request metadata.
 */
@Controller('api/v1/public/signatures')
export class PublicSignatureController {
  constructor(private readonly documentService: DocumentService) {}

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
