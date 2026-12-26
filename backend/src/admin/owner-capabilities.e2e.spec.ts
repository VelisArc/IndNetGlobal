import 'reflect-metadata';
import { Controller, Get, INestApplication, UseGuards } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { OwnerCapabilitiesController } from './owner-capabilities.controller';
import { OwnerCapabilitiesService } from './owner-capabilities.service';
import { OwnerActionCenterService } from './owner-action-center.service';

@Controller('api/v1/private/admin')
@UseGuards(RolesGuard)
@Roles('platform_admin')
class RegisteredExampleController {
  @Get('overview')
  overview() { return { ok: true }; }
}

describe('owner capability endpoint', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [DiscoveryModule],
      controllers: [OwnerCapabilitiesController, RegisteredExampleController],
      providers: [OwnerCapabilitiesService, { provide: JwtAuthGuard, useValue: Object.create(JwtAuthGuard.prototype) }, { provide: OwnerActionCenterService, useValue: { getQueues: async () => [] } }],
    }).overrideGuard(JwtAuthGuard).useValue({
      describePlatformKeyAccess: (path: string, method: string) =>
        Object.create(JwtAuthGuard.prototype).describePlatformKeyAccess(path, method),
      canActivate(context: any) {
        const req = context.switchToHttp().getRequest();
        if (!req.headers['x-test-role']) return false;
        req.user = { role: req.headers['x-test-role'] };
        return true;
      },
    }).overrideGuard(OrgScopeGuard).useValue({ canActivate: () => true }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => { if (app) await app.close(); });
  it('rejects unauthenticated and viewer access', async () => {
    await request(app.getHttpServer()).get('/api/v1/private/admin/capabilities').expect(403);
    await request(app.getHttpServer()).get('/api/v1/private/admin/capabilities').set('x-test-role', 'platform_viewer').expect(403);
  });
  it('returns discovered handlers to an authorized administrator', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/private/admin/capabilities')
      .set('x-test-role', 'platform_admin').expect(200);
    expect(response.body.pages[0].routes[0]).toMatchObject({
      method: 'GET', path: '/private/admin/overview', registered: true, roles: ['platform_admin'], role_guard: true,
    });
  });
  it('restricts action center access to platform roles', async () => {
    await request(app.getHttpServer()).get('/api/v1/private/admin/action-center').expect(403);
    await request(app.getHttpServer()).get('/api/v1/private/admin/action-center').set('x-test-role', 'user').expect(403);
    await request(app.getHttpServer()).get('/api/v1/private/admin/action-center').set('x-test-role', 'platform_support').expect(200, []);
  });
});
