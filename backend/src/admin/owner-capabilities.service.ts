import { Injectable, RequestMethod } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService } from '@nestjs/core';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ApiKeyService } from '../auth/services/api-key.service';
import { OWNER_CAPABILITIES } from './owner-capabilities.registry';

export interface RegisteredCapabilityRoute {
  method: string;
  path: string;
  roles: string[] | null;
  roleGuard: boolean;
}

export function capabilityPath(...parts: string[]): string {
  return ('/' + parts.join('/')).replace(/\/+/g, '/')
    .replace(/^\/api\/v1(?=\/|$)/, '').replace(/\/$/, '') || '/';
}

export function collectCapabilityRoutes(controllers: Function[]): RegisteredCapabilityRoute[] {
  const routes: RegisteredCapabilityRoute[] = [];
  for (const controller of controllers) {
    const bases = Reflect.getMetadata(PATH_METADATA, controller);
    if (bases === undefined || !controller.prototype) continue;
    const classRoles = Reflect.getMetadata(ROLES_KEY, controller);
    const classGuards = Reflect.getMetadata(GUARDS_METADATA, controller) || [];
    for (const name of Object.getOwnPropertyNames(controller.prototype)) {
      if (name === 'constructor') continue;
      const handler = Object.getOwnPropertyDescriptor(controller.prototype, name)?.value;
      if (typeof handler !== 'function') continue;
      const method = Reflect.getMetadata(METHOD_METADATA, handler);
      const paths = Reflect.getMetadata(PATH_METADATA, handler);
      if (method === undefined || paths === undefined) continue;
      const roles = Reflect.getMetadata(ROLES_KEY, handler) ?? classRoles ?? null;
      const guards = [...classGuards, ...(Reflect.getMetadata(GUARDS_METADATA, handler) || [])];
      for (const base of [bases].flat()) for (const path of [paths].flat()) {
        if (typeof base !== 'string' || typeof path !== 'string') continue;
        routes.push({
          method: RequestMethod[method], path: capabilityPath(base, path),
          roles: Array.isArray(roles) ? roles : null,
          roleGuard: guards.some((guard) => guard === RolesGuard || guard?.name === 'RolesGuard'),
        });
      }
    }
  }
  return routes;
}

const routeKey = (method: string, path: string) =>
  method + ' ' + capabilityPath(path).replace(/:[A-Za-z0-9_]+/g, ':param');

@Injectable()
export class OwnerCapabilitiesService {
  constructor(private readonly discovery: DiscoveryService, private readonly auth: JwtAuthGuard) {}

  getRegister() {
    const registered = collectCapabilityRoutes(this.discovery.getControllers()
      .map((wrapper) => wrapper.metatype).filter((type): type is Function => !!type));
    const index = new Map(registered.map((route) => [routeKey(route.method, route.path), route]));
    return {
      generated_at: new Date().toISOString(),
      pages: OWNER_CAPABILITIES.map((page) => ({
        path: page.path, label: page.label, area: page.area,
        routes: page.routes.map(([method, path, access]) => {
          const route = index.get(routeKey(method, path));
          const keyAccess = this.auth.describePlatformKeyAccess('/api/v1' + path, method);
          return { method, path, conditional: access === 'conditional', registered: !!route, roles: route?.roles ?? null, role_guard: route?.roleGuard ?? false,
            platform_key: { ...keyAccess, roles: keyAccess.scope ? (route?.roles || []).filter(role => ApiKeyService.roleCanUseScope('platform', role, keyAccess.scope!)) : [] } };
        }),
      })),
    };
  }
}
