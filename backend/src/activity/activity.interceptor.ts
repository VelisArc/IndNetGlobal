import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { ActivityService } from './activity.service';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/**
 * Records every authenticated write as an attributable activity event.
 *
 * Guards run before interceptors, so `req.user` is already resolved here. The
 * write is fire-and-forget: a ledger failure must never fail the operation.
 */
@Injectable()
export class ActivityInterceptor implements NestInterceptor {
  constructor(private readonly activity: ActivityService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const http = context.switchToHttp();
    const request = http.getRequest();
    if (!request?.user || !MUTATING.has(String(request.method).toUpperCase())) {
      return next.handle();
    }
    const path = String(request.path || request.url || '').split('?')[0];
    if (
      !path.startsWith('/api/v1') ||
      /\/api\/v1\/(webhooks|internal)\//.test(path)
    ) {
      return next.handle();
    }
    // Typing indicators and read receipts fire on every keystroke / scroll.
    // Writing an activity row for each one saturated the connection pool and
    // made /typing slow without producing an accountability signal.
    if (
      /\/(typing|presence)(?:\/|$)/.test(path) ||
      /\/notifications\/(?:read-all|bulk-read|[^/]+\/read)(?:\/|$)/.test(
        path,
      ) ||
      /\/conversations\/[^/]+\/messages\/read(?:\/|$)/.test(path)
    ) {
      return next.handle();
    }

    const started = Date.now();
    const actor = request.user;
    const base = {
      organization_id: actor.organization_id || null,
      actor_user_id: actor.id || null,
      actor_name:
        [actor.first_name, actor.last_name].filter(Boolean).join(' ').trim() ||
        null,
      actor_email: actor.email || null,
      actor_role: actor.role || null,
      method: String(request.method).toUpperCase(),
      path,
      ip_address: this.clientIp(request),
      user_agent: request.headers?.['user-agent'] || null,
      request_id: request.headers?.['x-request-id'] || null,
    };

    const persist = (payload: any, statusCode: number) => {
      const classified = this.classify(path);
      const resourceId = classified.id || this.responseId(payload) || null;
      void this.activity.record({
        ...base,
        action: this.actionFor(path, base.method),
        resource_type: classified.type,
        resource_id: resourceId,
        status_code: statusCode,
        duration_ms: Date.now() - started,
      });
    };

    return next.handle().pipe(
      tap({
        next: (payload) =>
          persist(payload, http.getResponse()?.statusCode || 200),
        error: (error) =>
          persist(null, error?.status || error?.statusCode || 500),
      }),
    );
  }

  private clientIp(request: any): string | null {
    const forwarded = request.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim().slice(0, 200);
    }
    return request.ip || request.socket?.remoteAddress || null;
  }

  private responseId(payload: any): string | null {
    if (!payload || typeof payload !== 'object') return null;
    const direct = payload.id;
    if (typeof direct === 'string' && UUID_RE.test(direct)) return direct;
    const nested = payload.data?.id;
    if (typeof nested === 'string' && UUID_RE.test(nested)) return nested;
    return null;
  }

  private actionFor(path: string, method: string): string {
    if (/\/upload(?:\/|$)/.test(path)) return 'upload';
    if (/\/review(?:\/|$)/.test(path)) return 'review';
    if (/\/decision(?:\/|$)/.test(path)) return 'review';
    if (/\/accept(?:\/|$)/.test(path)) return 'accept';
    if (/\/reject(?:\/|$)/.test(path)) return 'reject';
    if (/\/verify(?:\/|$)/.test(path)) return 'submit';
    if (/\/pay(?:\/|$)/.test(path)) return 'pay';
    if (/\/confirm(?:\/|$)/.test(path)) return 'approve';
    if (/\/rotate(?:\/|$)/.test(path)) return 'rotate';
    if (/\/enable(?:\/|$)/.test(path)) return 'toggle';
    if (/\/approve(?:\/|$)/.test(path)) return 'approve';
    if (/\/refund(?:\/|$)/.test(path)) return 'refund';
    if (/\/cancel(?:\/|$)/.test(path)) return 'cancel';
    if (/\/assign(?:\/|$)/.test(path)) return 'assign';
    if (/\/delegate(?:\/|$)/.test(path)) return 'delegate';
    if (/\/escalate(?:\/|$)/.test(path)) return 'escalate';
    if (/\/qualify(?:\/|$)/.test(path)) return 'review';
    if (method === 'DELETE') return 'delete';
    if (method === 'POST') return 'create';
    return 'update';
  }

  private classify(path: string): { type: string; id?: string } {
    const clean = path.replace(/^\/api\/v1\//, '');
    const parts = clean.split('/').filter(Boolean);
    const id = [...parts].reverse().find((part) => UUID_RE.test(part));

    if (clean.includes('me/profile/verify')) {
      return { type: 'verification_case', id };
    }
    if (parts.includes('connections')) return { type: 'connection', id };
    if (parts.includes('teams')) return { type: 'team', id };
    if (parts.includes('platform-team')) return { type: 'platform_team', id };
    if (parts.includes('users')) return { type: 'user', id };
    if (parts.includes('organizations')) return { type: 'organization', id };
    if (parts.includes('api-keys')) return { type: 'api_key', id };
    if (clean.includes('marketplace/orders'))
      return { type: 'marketplace_order', id };
    if (parts.includes('purchase-orders'))
      return { type: 'purchase_order', id };
    if (parts.includes('quote-requests')) return { type: 'quote_request', id };
    if (parts.includes('quotes')) return { type: 'quote', id };
    if (parts.includes('inquiries')) return { type: 'inquiry', id };
    if (parts.includes('approvals')) return { type: 'approval', id };
    if (parts.includes('approval-policies'))
      return { type: 'approval_policy', id };
    if (parts.includes('suppliers')) return { type: 'supplier', id };
    if (parts.includes('products')) return { type: 'product', id };
    if (parts.includes('categories')) return { type: 'category', id };
    if (parts.includes('documents')) return { type: 'document', id };
    if (parts.includes('shipments')) return { type: 'shipment', id };
    if (parts.includes('warehouses')) return { type: 'warehouse', id };
    if (parts.includes('inventory')) return { type: 'inventory', id };
    if (parts.includes('payment') || parts.includes('invoices')) {
      return { type: 'payment', id };
    }
    if (parts.includes('chat')) return { type: 'chat', id };
    if (parts.includes('notifications')) return { type: 'notification', id };
    if (parts.includes('feedback')) return { type: 'feedback', id };
    if (parts.includes('geo')) return { type: 'geo', id };
    if (parts.includes('subscription')) return { type: 'subscription', id };
    if (parts.includes('analytics')) return { type: 'analytics', id };
    if (parts.includes('audit')) return { type: 'audit', id };
    if (parts.includes('settings')) return { type: 'settings', id };
    if (parts.includes('plans')) return { type: 'plan', id };
    if (parts.includes('synonyms')) return { type: 'synonym', id };
    if (parts.includes('verifications'))
      return { type: 'verification_case', id };
    if (parts.includes('feature-flags')) return { type: 'feature_flag', id };
    if (parts.includes('broadcasts')) return { type: 'broadcast', id };
    if (parts.includes('profiles') || parts.includes('profile')) {
      return { type: 'company_profile', id };
    }
    return { type: parts[parts.length - 1] || 'api', id };
  }
}
