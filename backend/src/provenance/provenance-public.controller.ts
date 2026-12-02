import { Controller, Get, Param, Req } from '@nestjs/common';

import { ProvenanceService } from './provenance.service';

/**
 * Unauthenticated certificate verification for buyers, customs authorities and
 * other external parties. The token is a one-way hash: it reveals only the
 * attested facts and cannot be used to append events or alter records.
 */
@Controller('api/v1/public/provenance')
export class ProvenancePublicController {
  constructor(private readonly provenance: ProvenanceService) {}

  @Get('verify/:token')
  verify(@Param('token') token: string, @Req() req: any) {
    const ip = String(req?.ip ?? req?.headers?.['x-forwarded-for'] ?? 'unknown');
    return this.provenance.verifyByToken(token, `public:${ip.slice(0, 64)}`);
  }
}
