import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { MetricsService } from './metrics.service';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') return next.handle();
    const start = Date.now();
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();

    return next.handle().pipe(
      tap({
        next: () => this.record(request, response?.statusCode || 200, start),
        error: (error) => {
          const status =
            typeof error?.getStatus === 'function'
              ? error.getStatus()
              : error?.status || 500;
          this.record(request, status, start);
        },
      }),
    );
  }

  private record(request: any, status: number, start: number) {
    const method = request?.method || 'GET';
    // Express exposes the matched route template after routing, which keeps
    // cardinality bounded (no raw UUIDs in metric labels).
    const route =
      request?.route?.path ||
      request?.baseUrl ||
      (request?.url ? String(request.url).split('?')[0] : 'unknown');
    this.metrics.record(method, route, status, Date.now() - start);
  }
}
