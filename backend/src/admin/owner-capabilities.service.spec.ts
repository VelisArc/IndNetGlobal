import 'reflect-metadata';
import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { capabilityPath, collectCapabilityRoutes, OwnerCapabilitiesService } from './owner-capabilities.service';
import { OWNER_CAPABILITIES } from './owner-capabilities.registry';

@Controller('api/v1/private/admin')
@UseGuards(RolesGuard)
@Roles('platform_admin')
class ExampleController {
  @Get('items/:id')
  read() {}

  @Post('items')
  @Roles('owner')
  write() {}
}

@Controller('api/v1/public')
class PublicExampleController {
  @Get('items')
  read() {}
}

describe('owner capability discovery', () => {
  it('normalizes API prefixes and slash boundaries', () => {
    expect(capabilityPath('api/v1/private/admin/', '/items/:id')).toBe('/private/admin/items/:id');
  });
  it('reads method roles, class roles and guard declarations', () => {
    const routes = collectCapabilityRoutes([ExampleController, PublicExampleController]);
    expect(routes).toEqual(expect.arrayContaining([
      { method: 'GET', path: '/private/admin/items/:id', roles: ['platform_admin'], roleGuard: true },
      { method: 'POST', path: '/private/admin/items', roles: ['owner'], roleGuard: true },
      { method: 'GET', path: '/public/items', roles: null, roleGuard: false },
    ]));
  });
  it('marks missing routes instead of treating them as available', () => {
    const discovery = { getControllers: () => [{ metatype: ExampleController }] };
    const auth = { describePlatformKeyAccess: () => ({ mode: 'unavailable', scope: null }) };
    const result = new OwnerCapabilitiesService(discovery as any, auth as any).getRegister();
    expect(result.pages.flatMap(page => page.routes).some(route => !route.registered)).toBe(true);
  });
  it('has unique page paths and nonempty route lists', () => {
    expect(new Set(OWNER_CAPABILITIES.map(page => page.path)).size).toBe(OWNER_CAPABILITIES.length);
    expect(OWNER_CAPABILITIES.every(page => page.routes.length > 0)).toBe(true);
  });
});
