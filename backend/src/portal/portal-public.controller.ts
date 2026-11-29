import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { getClientIp } from '../utils/request-client.util';
import { PortalService } from './portal.service';

/**
 * Supplier-facing portal. The URL token is the bearer credential, exactly like
 * the email e-signature link. No workspace JWT is involved; every redemption
 * is logged and rate limited by the global throttler.
 */
@Controller('api/v1/public/portal')
export class PortalPublicController {
  constructor(private readonly portalService: PortalService) {}

  @Public()
  @Get(':token')
  overview(
    @Param('token') token: string,
    @Req() req: any,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.portalService.supplierOverview(token, {
      ip: getClientIp(req),
      user_agent: userAgent,
    });
  }

  @Public()
  @Post(':token/purchase-orders/:id/acknowledge')
  acknowledge(
    @Param('token') token: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.portalService.supplierAcknowledgePo(token, id, body || {}, {
      ip: getClientIp(req),
      user_agent: userAgent,
    });
  }

  @Public()
  @Post(':token/asns')
  submitAsn(
    @Param('token') token: string,
    @Body() body: any,
    @Req() req: any,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.portalService.submitAsn(token, body || {}, {
      ip: getClientIp(req),
      user_agent: userAgent,
    });
  }

  @Public()
  @Post(':token/invoice-references')
  submitInvoice(
    @Param('token') token: string,
    @Body() body: any,
    @Req() req: any,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.portalService.submitInvoiceReference(token, body || {}, {
      ip: getClientIp(req),
      user_agent: userAgent,
    });
  }

  @Public()
  @Get(':token/messages')
  messages(
    @Param('token') token: string,
    @Req() req: any,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.portalService.supplierMessages(token, {
      ip: getClientIp(req),
      user_agent: userAgent,
    });
  }

  @Public()
  @Post(':token/messages')
  sendMessage(
    @Param('token') token: string,
    @Body() body: any,
    @Req() req: any,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.portalService.supplierSendMessage(token, body || {}, {
      ip: getClientIp(req),
      user_agent: userAgent,
    });
  }
}