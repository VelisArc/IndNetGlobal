import {
  Controller,
  Get,
  Headers,
  NotFoundException,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { MetricsService } from './metrics.service';

@Controller()
@SkipThrottle()
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Public()
  @ApiExcludeEndpoint()
  // Monitoring surface, not part of the partner API contract. It stays
  // disabled (404) unless METRICS_ENABLED=true or METRICS_TOKEN is set, so it
  // must not be advertised in the generated OpenAPI document.
  @Get('metrics')
  metricsEndpoint(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-metrics-token') headerToken: string | undefined,
    @Res() res: any,
  ) {
    const token = process.env.METRICS_TOKEN;
    if (token) {
      const supplied =
        headerToken ||
        (authorization?.startsWith('Bearer ')
          ? authorization.slice('Bearer '.length)
          : undefined);
      if (supplied !== token) {
        throw new UnauthorizedException('Invalid metrics token');
      }
    } else if (
      process.env.NODE_ENV === 'production' &&
      process.env.METRICS_ENABLED !== 'true'
    ) {
      // Do not expose traffic topology by default on a public deployment.
      throw new NotFoundException();
    }

    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(this.metrics.render());
  }
}
