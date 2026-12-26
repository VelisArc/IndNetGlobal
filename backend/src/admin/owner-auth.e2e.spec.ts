import 'reflect-metadata';
import { createHash } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { APP_GUARD, DiscoveryModule } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SessionService } from '../auth/services/session.service';
import { ApiKey } from '../auth/entities/api-key.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { JwtUtil } from '../utils/jwt.util';
import { appConfig } from '../config/app.config';
import { OwnerCapabilitiesController } from './owner-capabilities.controller';
import { OwnerCapabilitiesService } from './owner-capabilities.service';
import { OwnerActionCenterService } from './owner-action-center.service';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { MetricsService } from '../observability/metrics.service';
import { JobHealthService } from '../observability/job-health.service';
import { PlatformApiKeysController } from '../auth/api-keys.controller';
import { ApiKeyService } from '../auth/services/api-key.service';

describe('owner API authentication', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const users: Record<string, any> = {};
  const org = { id: 'org-test', status: 'active', type: 'company' };
  const hash = (value: string) => createHash('sha256').update(value).digest('hex');
  const keys: Record<string, any> = {
    [hash('owner-read')]: { id: 'key-1', owner_user_id: 'owner', key_scope: 'platform', scopes: ['analytics:read', 'configuration:read'] },
    [hash('support-read')]: { id: 'key-2', owner_user_id: 'platform_support', key_scope: 'platform', scopes: ['analytics:read', 'configuration:read'] },
    [hash('workspace-read')]: { id: 'key-3', owner_user_id: 'org_admin', organization_id: org.id, key_scope: 'workspace', scopes: ['analytics:read'] },
    [hash('revoked')]: { id: 'key-4', owner_user_id: 'owner', key_scope: 'platform', revoked_at: new Date(), scopes: ['analytics:read'] },
  };
  for (const role of ['owner', 'platform_admin', 'platform_support', 'platform_viewer', 'org_admin']) {
    users[role] = { id: role, email: role + '@example.test', role, status: 'active',
      organization_id: org.id, organization: org, credential_version: 2 };
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [DiscoveryModule, JwtModule.register({ secret: appConfig.jwtSecret })],
      controllers: [OwnerCapabilitiesController, AdminController, PlatformApiKeysController],
      providers: [
        JwtAuthGuard, RolesGuard, OrgScopeGuard, JwtUtil, OwnerCapabilitiesService, OwnerActionCenterService,
        { provide: APP_GUARD, useExisting: JwtAuthGuard },
        { provide: AdminService, useValue: { getOverview: async () => ({ stats: { users: { total: 5 } } }) } },
        { provide: MetricsService, useValue: {} },
        { provide: JobHealthService, useValue: {} },
        { provide: ApiKeyService, useValue: { list: async () => [] } },
        { provide: SessionService, useValue: { validateSession: async (id: string) => id === 'session-active' } },
        { provide: getRepositoryToken(User), useValue: { findOne: async ({ where }: any) => users[where.id] || null } },
        { provide: getRepositoryToken(Organization), useValue: { findOne: async () => org } },
        { provide: getRepositoryToken(CompanyProfile), useValue: { findOne: async () => null } },
        { provide: getRepositoryToken(ApiKey), useValue: {
          createQueryBuilder: () => {
            let keyHash = '';
            return { addSelect() { return this; }, where(_sql: string, params: any) { keyHash = params.hash; return this; },
              getOne: async () => keys[keyHash] || null };
          },
          update: async () => undefined,
        } },
        { provide: DataSource, useValue: { getRepository: () => ({
          createQueryBuilder: () => ({ where: () => ({ getCount: async () => 2 }) }),
        }) } },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    jwt = module.get(JwtService);
  });
  afterAll(async () => { if (app) await app.close(); });
  const token = (role: string, version = 2, session = 'session-active') => jwt.sign({
    sub: role, organization_id: org.id, credential_version: version, session_id: session,
  });

  it('requires valid current credentials and rejects workspace roles', async () => {
    const url = '/api/v1/private/admin/action-center';
    await request(app.getHttpServer()).get(url).expect(401);
    await request(app.getHttpServer()).get(url).set('Authorization', 'Bearer ' + token('owner', 1)).expect(401);
    await request(app.getHttpServer()).get(url).set('Authorization', 'Bearer ' + token('owner', 2, 'session-revoked')).expect(401);
    await request(app.getHttpServer()).get(url).set('Authorization', 'Bearer ' + token('org_admin')).expect(403);
  });

  it('enforces role boundaries on actual signed sessions', async () => {
    const server = request(app.getHttpServer());
    const support = await server.get('/api/v1/private/admin/action-center')
      .set('Authorization', 'Bearer ' + token('platform_support')).expect(200);
    expect(support.body.map((q: any) => q.id)).toEqual(['verification', 'chat', 'feedback']);
    expect(support.body.every((q: any) => q.count === 2)).toBe(true);
    await request(app.getHttpServer()).get('/api/v1/private/admin/capabilities')
      .set('Authorization', 'Bearer ' + token('platform_support')).expect(403);
    const viewer = await request(app.getHttpServer()).get('/api/v1/private/admin/action-center')
      .set('Authorization', 'Bearer ' + token('platform_viewer')).expect(200);
    expect(viewer.body).toEqual([]);
    await request(app.getHttpServer()).get('/api/v1/private/admin/capabilities')
      .set('Authorization', 'Bearer ' + token('owner')).expect(200);
  });

  it('returns the overview and role-filtered queues in the same authenticated response', async () => {
    const url = '/api/v1/private/admin/overview';
    const support = await request(app.getHttpServer()).get(url)
      .set('Authorization', 'Bearer ' + token('platform_support')).expect(200);
    expect(support.body.stats.users.total).toBe(5);
    expect(support.body.action_center.map((q: any) => q.id)).toEqual(['verification', 'chat', 'feedback']);
    const viewer = await request(app.getHttpServer()).get(url)
      .set('Authorization', 'Bearer ' + token('platform_viewer')).expect(200);
    expect(viewer.body.action_center).toEqual([]);
    await request(app.getHttpServer()).get(url)
      .set('Authorization', 'Bearer ' + token('org_admin')).expect(403);
  });

  it('enforces key scope, current role, revocation and session-only key management over HTTP', async () => {
    const server = request(app.getHttpServer());
    const url = '/api/v1/private/admin/action-center';
    await server.get(url).set('x-api-key', 'owner-read').expect(200);
    await server.get(url).set('x-api-key', 'support-read').expect(200);
    await server.get('/api/v1/private/admin/capabilities').set('x-api-key', 'support-read').expect(403);
    await server.get(url).set('x-api-key', 'workspace-read').expect(403);
    await server.get(url).set('x-api-key', 'revoked').expect(401);
    await server.get(url).set('x-api-key', 'unknown').expect(401);
    await server.get('/api/v1/private/admin/payments').set('x-api-key', 'owner-read').expect(403);
    const role = users.owner.role;
    try {
      users.owner.role = 'org_admin';
      await server.get(url).set('x-api-key', 'owner-read').expect(403);
    } finally {
      users.owner.role = role;
    }
    await server.get(url).set('x-api-key', 'owner-read').set('Authorization', 'Bearer ' + token('owner')).expect(401);
    await server.get('/api/v1/private/admin/api-keys').set('x-api-key', 'owner-read').expect(403);
    await server.get('/api/v1/private/admin/api-keys').set('Authorization', 'Bearer ' + token('owner')).expect(200);
  });
});
