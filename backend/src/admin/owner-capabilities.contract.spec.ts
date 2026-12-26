import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as ts from 'typescript';
import { AdminController } from './admin.controller';
import { OwnerCapabilitiesController } from './owner-capabilities.controller';
import { OwnerCapabilitiesService } from './owner-capabilities.service';
import { ActivityAdminController } from '../activity/activity-admin.controller';
import { PlatformApiKeysController } from '../auth/api-keys.controller';
import { SubscriptionController } from '../subscription/subscription.controller';
import { DisputeController } from '../dispute/dispute.controller';
import { FeedbackController } from '../feedback/feedback.controller';
import { GeoController } from '../geo/geo.controller';
import { PublicProfileController } from '../public-profile/public-profile.controller';
import { PaymentGatewayController } from '../payment/payment-gateway.controller';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ApiKeyService } from '../auth/services/api-key.service';

describe('registered owner workflows', () => {
  const controllers = [AdminController, OwnerCapabilitiesController, ActivityAdminController,
    PlatformApiKeysController, SubscriptionController, DisputeController, FeedbackController,
    GeoController, PublicProfileController, PaymentGatewayController];
  const discovery = { getControllers: () => controllers.map(metatype => ({ metatype })) };
  const pages = new OwnerCapabilitiesService(discovery as any, Object.create(JwtAuthGuard.prototype)).getRegister().pages;

  it('resolves every declared workflow to a registered Nest handler', () => {
    const missing = pages.flatMap(page => page.routes.filter(route => !route.registered)
      .map(route => page.path + ': ' + route.method + ' ' + route.path));
    expect(missing).toEqual([]);
  });

  it('requires role guards for role-restricted routes and all mutations', () => {
    const unguarded = pages.flatMap(page => page.routes.filter(route => route.registered &&
      ((route.roles?.length && !route.role_guard) || (route.method !== 'GET' && (!route.roles?.length || !route.role_guard))))
      .map(route => page.path + ': ' + route.method + ' ' + route.path));
    expect(unguarded).toEqual([]);
  });

  it('allows each visible panel role to read its registered endpoints', () => {
    const source = readFileSync(resolve(__dirname, '../../../frontend/src/lib/admin-access.ts'), 'utf8');
    const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
    const access: any = {};
    new Function('exports', compiled)(access);
    const mismatches: string[] = [];
    for (const role of Object.keys(access.ADMIN_ROLE_PATHS)) {
      const canonical = (value: string) => value === 'super_admin' ? 'owner' : value;
      for (const page of pages) {
        if (!access.canAccessAdminPath(role, page.path)) continue;
        for (const route of page.routes) {
          if (route.method !== 'GET' || !route.roles?.length) continue;
          if (route.conditional) continue;
          if (canonical(role) !== 'owner' && !route.roles.some(allowed => canonical(allowed) === canonical(role))) {
            mismatches.push(role + ' can open ' + page.path + ' but cannot read ' + route.path);
          }
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('routes platform key permissions to a scope available to each authorized role', () => {
    const guard = Object.create(JwtAuthGuard.prototype) as any;
    const mismatches: string[] = [];
    for (const page of pages) for (const route of page.routes) {
      const path = '/api/v1' + route.path;
      if (!guard.isPlatformOnlyPath(path) || !route.roles?.length) continue;
      // Credential management is deliberately restricted to human sessions.
      if (route.path.startsWith('/private/admin/api-keys')) {
        expect(guard.requiredApiScope(path, route.method, 'platform')).toBeNull();
        continue;
      }
      const scope = guard.requiredApiScope(path, route.method, 'platform');
      for (const role of route.roles) {
        if (!scope || !ApiKeyService.roleCanUseScope('platform', role, scope))
          mismatches.push(role + ' ' + route.method + ' ' + route.path + ' -> ' + scope);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('reports platform key restrictions using the authentication policy', () => {
    const routes = pages.flatMap(page => page.routes);
    expect(routes.find(route => route.path === '/private/admin/capabilities')?.platform_key)
      .toMatchObject({ mode: 'scoped', scope: 'configuration:read' });
    expect(routes.find(route => route.path === '/private/admin/api-keys')?.platform_key)
      .toMatchObject({ mode: 'session_only', scope: null, roles: [] });
    expect(routes.find(route => route.path === '/private/admin/action-center')?.platform_key.roles)
      .toContain('platform_support');
  });
});
