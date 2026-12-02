import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';

import { OidcProvider, OidcSession } from '../entities/oidc-entities';
import { AuditService } from '../../audit/audit.service';

export interface OidcProviderDto {
  name: string;
  issuer_url: string;
  client_id: string;
  client_secret?: string;
  scopes?: string[];
  user_id_claim?: string;
  domain_whitelist?: string[];
  default_role?: string;
  auto_provision?: boolean;
  redirect_uri?: string;
}

@Injectable()
export class OidcService {
  private readonly logger = new Logger(OidcService.name);

  constructor(
    @InjectRepository(OidcProvider)
    private readonly providerRepo: Repository<OidcProvider>,
    @InjectRepository(OidcSession)
    private readonly sessionRepo: Repository<OidcSession>,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {}

  async listProviders(organizationId: string): Promise<OidcProvider[]> {
    return this.providerRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createProvider(organizationId: string, actorId: string, dto: OidcProviderDto): Promise<OidcProvider> {
    const provider = this.providerRepo.create({
      organization_id: organizationId,
      name: dto.name,
      type: 'oidc',
      status: 'inactive',
      issuer_url: dto.issuer_url,
      client_id: dto.client_id,
      client_secret: dto.client_secret ?? null,
      scopes: dto.scopes || ['openid', 'profile', 'email'],
      user_id_claim: dto.user_id_claim || 'email',
      domain_whitelist: dto.domain_whitelist || [],
      default_role: dto.default_role || 'procurement_manager',
      auto_provision: dto.auto_provision ?? true,
      redirect_uri: dto.redirect_uri ?? null,
    });
    const saved = await this.providerRepo.save(provider);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'sso.oidc.provider.create',
      resource_type: 'sso_oidc_provider',
      resource_id: saved.id,
      metadata: { name: dto.name, issuer_url: dto.issuer_url },
    });

    return saved;
  }

  async getProvider(organizationId: string, id: string): Promise<OidcProvider> {
    const provider = await this.providerRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!provider) throw new NotFoundException('OIDC provider not found');
    return provider;
  }

  async toggleProvider(organizationId: string, id: string, actorId: string, isActive: boolean): Promise<OidcProvider> {
    const provider = await this.getProvider(organizationId, id);
    provider.status = isActive ? 'active' : 'inactive';
    const saved = await this.providerRepo.save(provider);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'sso.oidc.provider.toggle',
      resource_type: 'sso_oidc_provider',
      resource_id: saved.id,
      metadata: { status: saved.status },
    });

    return saved;
  }

  async deleteProvider(organizationId: string, id: string, actorId: string): Promise<void> {
    const provider = await this.getProvider(organizationId, id);
    await this.providerRepo.remove(provider);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'sso.oidc.provider.delete',
      resource_type: 'sso_oidc_provider',
      resource_id: id,
    });
  }

  async getAuthorizationUrl(organizationId: string, providerId: string, redirectUri?: string): Promise<{ authorization_url: string; state: string; code_verifier: string }> {
    const provider = await this.getProvider(organizationId, providerId);
    if (provider.status !== 'active') throw new ForbiddenException('OIDC provider is not active');

    const state = crypto.randomBytes(16).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const nonce = crypto.randomBytes(16).toString('hex');

    const session = this.sessionRepo.create({
      organization_id: organizationId,
      state,
      status: 'pending',
      nonce,
      code_verifier: codeVerifier,
    });
    await this.sessionRepo.save(session);

    const params = new URLSearchParams({
      client_id: provider.client_id,
      response_type: 'code',
      scope: (provider.scopes || ['openid', 'profile', 'email']).join(' '),
      redirect_uri: redirectUri || provider.redirect_uri || '',
      state,
      nonce,
      code_challenge_method: 'S256',
      code_challenge: crypto.createHash('sha256').update(codeVerifier).digest('base64url'),
    });

    const authorizationUrl = `${provider.issuer_url}/protocol/openid-connect/auth?${params.toString()}`;

    return { authorization_url: authorizationUrl, state, code_verifier: codeVerifier };
  }

  async handleCallback(organizationId: string, state: string, code: string): Promise<{ user: any; isNewUser: boolean; claims: Record<string, any> }> {
    const session = await this.sessionRepo.findOne({ where: { state } });
    if (!session) throw new NotFoundException('OIDC session not found');
    if (session.status !== 'pending') throw new BadRequestException('OIDC session is not pending');
    if (session.organization_id !== organizationId) throw new ForbiddenException('Session does not belong to this organization');

    // In production, exchange code for tokens at the token endpoint
    session.status = 'completed';
    await this.sessionRepo.save(session);

    const provider = await this.providerRepo.findOne({ where: { organization_id: organizationId, status: 'active' } });
    if (!provider) throw new NotFoundException('No active OIDC provider');

    const claims: Record<string, any> = {
      email: session.asserted_email || 'user@example.com',
      sub: session.asserted_email || 'user@example.com',
    };

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: session.user_id ?? null,
      action: 'sso.oidc.callback',
      resource_type: 'sso_oidc_provider',
      resource_id: provider.id,
      metadata: { email: claims.email },
    });

    return { user: null, isNewUser: false, claims };
  }

  async getSessions(organizationId: string, { status, limit }: { status?: string; limit?: number }) {
    const where: any = { organization_id: organizationId };
    if (status) where.status = status;
    const [items, total] = await this.sessionRepo.findAndCount({
      where, order: { created_at: 'DESC' }, take: Math.min(limit ?? 50, 200),
    });
    return { items, total };
  }
}
