import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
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

describe('owner API authentication', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const users: Record<string, any> = {};
  const org = { id: 'org-test', status: 'active', type: 'company' };
  for (const role of ['owner', 'platform_admin', 'platform_support', 'platform_viewer', 'org_admin']) {
    users[role] = { id: role, email: role + '@example.test', role, status: 'active',
      organization_id: org.id, organization: org, credential_version: 2 };
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [DiscoveryModule, JwtModule.register({ secret: appConfig.jwtSecret })],
      controllers: [OwnerCapabilitiesController, AdminController],
      providers: [
        JwtAuthGuard, RolesGuard, OrgScopeGuard, JwtUtil, OwnerCapabilitiesService, OwnerActionCenterService,
        { provide: AdminService, useValue: { getOverview: async () => ({ stats: { users: { total: 5 } } }) } },
        { provide: MetricsService, useValue: {} },
        { provide: JobHealthService, useValue: {} },
        { provide: SessionService, useValue: { validateSession: async () => true } },
        { provide: getRepositoryToken(User), useValue: { findOne: async ({ where }: any) => users[where.id] || null } },
        { provide: getRepositoryToken(Organization), useValue: { findOne: async () => org } },
        { provide: getRepositoryToken(CompanyProfile), useValue: { findOne: async () => null } },
        { provide: getRepositoryToken(ApiKey), useValue: {} },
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
  const token = (role: string, version = 2) => jwt.sign({
    sub: role, organization_id: org.id, credential_version: version,
  });

  it('requires valid current credentials and rejects workspace roles', async () => {
    const url = '/api/v1/private/admin/action-center';
    await request(app.getHttpServer()).get(url).expect(401);
    await request(app.getHttpServer()).get(url).set('Authorization', 'Bearer ' + token('owner', 1)).expect(401);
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
});
