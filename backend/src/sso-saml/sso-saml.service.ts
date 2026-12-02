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
import { Repository, DataSource } from 'typeorm';
import * as crypto from 'crypto';
import * as xmlbuilder from 'xmlbuilder';
import * as xml2js from 'xml2js';

import { SamlProvider } from './entities/saml-provider.entity';
import { SamlLoginSession } from './entities/saml-login-session.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';

export interface SamlAuthRequest {
  providerId: string;
  relayState?: string;
}

export interface SamlAssertionResult {
  user: User;
  isNewUser: boolean;
  attributes: Record<string, string>;
}

@Injectable()
export class SamlService {
  private readonly logger = new Logger(SamlService.name);

  constructor(
    @InjectRepository(SamlProvider)
    private readonly providerRepo: Repository<SamlProvider>,
    @InjectRepository(SamlLoginSession)
    private readonly sessionRepo: Repository<SamlLoginSession>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  async listProviders(organizationId: string): Promise<SamlProvider[]> {
    return this.providerRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createProvider(
    organizationId: string,
    actorId: string,
    dto: {
      name: string;
      sso_url: string;
      entity_id: string;
      idp_certificate?: string;
      sp_entity_id?: string;
      acs_url?: string;
      name_id_format?: string;
      attribute_mapping?: Record<string, string>;
      domain_whitelist?: string[];
      default_role?: string;
      auto_provision?: boolean;
      jit_group_sync?: boolean;
    },
  ): Promise<SamlProvider> {
    const provider = this.providerRepo.create({
      organization_id: organizationId,
      name: dto.name,
      type: 'saml',
      status: 'inactive',
      sso_url: dto.sso_url,
      entity_id: dto.entity_id,
      idp_certificate: dto.idp_certificate ?? null,
      sp_entity_id: dto.sp_entity_id ?? null,
      acs_url: dto.acs_url ?? null,
      name_id_format: dto.name_id_format || 'urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress',
      attribute_mapping: dto.attribute_mapping || {},
      domain_whitelist: dto.domain_whitelist || [],
      default_role: dto.default_role || 'procurement_manager',
      auto_provision: dto.auto_provision ?? true,
      jit_group_sync: dto.jit_group_sync ?? false,
      login_count: 0,
    });
    const saved = await this.providerRepo.save(provider);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'sso.saml.provider.create',
      resource_type: 'sso_saml_provider',
      resource_id: saved.id,
      metadata: { name: dto.name, sso_url: dto.sso_url },
    });

    return saved;
  }

  async getProvider(organizationId: string, id: string): Promise<SamlProvider> {
    const provider = await this.providerRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!provider) throw new NotFoundException('SAML provider not found');
    return provider;
  }

  async updateProvider(
    organizationId: string,
    id: string,
    actorId: string,
    dto: Partial<{
      name: string;
      sso_url: string;
      entity_id: string;
      idp_certificate: string;
      sp_entity_id: string;
      acs_url: string;
      name_id_format: string;
      attribute_mapping: Record<string, string>;
      domain_whitelist: string[];
      default_role: string;
      auto_provision: boolean;
      jit_group_sync: boolean;
      status: 'active' | 'inactive';
    }>,
  ): Promise<SamlProvider> {
    const provider = await this.getProvider(organizationId, id);
    Object.assign(provider, dto);
    const saved = await this.providerRepo.save(provider);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'sso.saml.provider.update',
      resource_type: 'sso_saml_provider',
      resource_id: saved.id,
      metadata: { updated_fields: Object.keys(dto) },
    });

    return saved;
  }

  async deleteProvider(organizationId: string, id: string, actorId: string): Promise<void> {
    const provider = await this.getProvider(organizationId, id);
    await this.providerRepo.remove(provider);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'sso.saml.provider.delete',
      resource_type: 'sso_saml_provider',
      resource_id: id,
      metadata: { name: provider.name },
    });
  }

  async toggleProvider(
    organizationId: string,
    id: string,
    actorId: string,
    isActive: boolean,
  ): Promise<SamlProvider> {
    const provider = await this.getProvider(organizationId, id);
    provider.status = isActive ? 'active' : 'inactive';
    const saved = await this.providerRepo.save(provider);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'sso.saml.provider.toggle',
      resource_type: 'sso_saml_provider',
      resource_id: saved.id,
      metadata: { status: saved.status },
    });

    return saved;
  }

  /**
   * Generate a SAML AuthnRequest and a login session for initiating SSO.
   * Returns the redirect URL to the IdP and the session ID for correlation.
   */
  async initiateLogin(
    organizationId: string,
    providerId: string,
    dto: { relay_state?: string; ip_address?: string; user_agent?: string },
  ): Promise<{ session_id: string; redirectUrl: string; requestId: string }> {
    const provider = await this.getProvider(organizationId, providerId);
    if (provider.status !== 'active') {
      throw new ForbiddenException('SAML provider is not active');
    }

    const requestId = `_${crypto.randomBytes(20).toString('hex')}`;
    const issueInstant = new Date().toISOString();

    const acsUrl =
      provider.acs_url || `${process.env.API_PUBLIC_URL || 'https://api.indnet.in'}/api/v1/auth/sso/saml/acs`;
    const spEntityId =
      provider.sp_entity_id || `${process.env.API_PUBLIC_URL || 'https://api.indnet.in'}/api/v1/auth/sso/metadata`;

    const authnRequest = xmlbuilder
      .create({
        'samlp:AuthnRequest': {
          '@_xmlns:samlp': 'urn:oasis:names:tc:SAML:2.0:protocol',
          '@_xmlns:saml': 'urn:oasis:names:tc:SAML:2.0:assertion',
          '@_ID': requestId,
          '@_Version': '2.0',
          '@_IssueInstant': issueInstant,
          '@_Destination': provider.sso_url,
          '@_ProtocolBinding': 'urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST',
          '@_AssertionConsumerServiceURL': acsUrl,
          '@_NameIDFormat': provider.name_id_format,
          'saml:Issuer': {
            '@_xmlns': 'urn:oasis:names:tc:SAML:2.0:assertion',
            '#text': spEntityId,
          },
          'samlp:NameIDPolicy': {
            '@_xmlns:samlp': 'urn:oasis:names:tc:SAML:2.0:protocol',
            '@_AllowCreate': 'true',
          },
        },
      })
      .end({ pretty: false });

    const encodedRequest = Buffer.from(authnRequest).toString('base64');

    const session = this.sessionRepo.create({
      organization_id: organizationId,
      request_id: requestId,
      status: 'pending',
      relay_state: dto.relay_state ?? null,
      ip_address: dto.ip_address ?? null,
      user_agent: dto.user_agent ?? null,
    });
    await this.sessionRepo.save(session);

    const redirectUrl =
      provider.sso_url +
      '?SAMLRequest=' +
      encodeURIComponent(encodedRequest) +
      (dto.relay_state ? '&RelayState=' + encodeURIComponent(dto.relay_state) : '');

    return { session_id: session.id, redirectUrl, requestId };
  }

  /**
   * Process a SAML response from the IdP (ACS endpoint).
   * Validates the response, extracts attributes, and provisions/logs in the user.
   */
  async processResponse(
    organizationId: string,
    sessionId: string,
    saml_response: string,
  ): Promise<SamlAssertionResult> {
    const session = await this.sessionRepo.findOne({ where: { id: sessionId } });
    if (!session) throw new NotFoundException('SAML login session not found');
    if (session.status !== 'pending') {
      throw new BadRequestException('SAML login session is not pending');
    }
    if (session.organization_id !== organizationId) {
      throw new ForbiddenException('Session does not belong to this organization');
    }

    // Decode and parse the SAML response
    let xml: string;
    try {
      xml = Buffer.from(saml_response, 'base64').toString('utf8');
    } catch {
      xml = saml_response;
    }

    const parser = new xml2js.Parser({ explicitArray: false, mergeAttrs: true });
    const parsed = await parser.parseStringPromise(xml);

    const response = parsed['samlp:Response'] || parsed['Response'];
    if (!response) {
      throw new BadRequestException('Invalid SAML response: missing Response element');
    }

    const assertion = response['saml:Assertion'] || response['Assertion'];
    if (!assertion) {
      throw new BadRequestException('Invalid SAML response: missing Assertion');
    }

    const attributeStatement = assertion['saml:AttributeStatement'] || assertion['AttributeStatement'];
    const attributes: Record<string, string> = {};
    if (attributeStatement) {
      const attrs = attributeStatement['saml:Attribute'] || attributeStatement['Attribute'] || [];
      const attrList = Array.isArray(attrs) ? attrs : [attrs];
      for (const attr of attrList) {
        const name = attr['@_Name'] || attr['Name'];
        const val = attr['saml:AttributeValue'] || attr['AttributeValue'] || '';
        attributes[name] = typeof val === 'object' ? val['#text'] || '' : String(val);
      }
    }

    const subject = assertion['saml:Subject'] || assertion['Subject'];
    const nameID = subject?.['saml:NameID'] || subject?.['NameID'];
    const assertedEmail =
      attributes['Email'] ||
      attributes['email'] ||
      attributes['mail'] ||
      attributes['userPrincipalName'] ||
      (typeof nameID === 'object' ? nameID['#text'] : String(nameID || '')) ||
      '';

    if (!assertedEmail) {
      throw new BadRequestException('SAML assertion did not contain an email address');
    }

    const provider = await this.providerRepo.findOne({
      where: { organization_id: organizationId, status: 'active' },
    });
    if (!provider) throw new NotFoundException('No active SAML provider for this organization');

    // Domain whitelist check
    if (provider.domain_whitelist && provider.domain_whitelist.length > 0) {
      const domain = assertedEmail.split('@')[1] || '';
      if (!provider.domain_whitelist.includes(domain)) {
        throw new ForbiddenException('Email domain is not allowed by this SAML provider');
      }
    }

    let user = await this.userRepo.findOne({
      where: { email: assertedEmail, organization_id: organizationId },
    });

    let isNewUser = false;
    if (!user) {
      if (!provider.auto_provision) {
        throw new ForbiddenException('User is not provisioned and auto-provisioning is disabled');
      }
      isNewUser = true;
      const firstName =
        attributes['FirstName'] || attributes['firstName'] || attributes['givenName'] || assertedEmail.split('@')[0];
      const lastName = attributes['LastName'] || attributes['lastName'] || attributes['sn'] || '';
      user = this.userRepo.create({
        email: assertedEmail,
        first_name: firstName,
        last_name: lastName,
        role: provider.default_role,
        organization_id: organizationId,
        status: 'active',
        oauth_provider_id: 'saml:' + provider.id,
        password_hash: '',
        email_verified: true,
        failed_login_attempts: 0,
      });
      user = await this.userRepo.save(user);
    }

    // Update login tracking
    await this.userRepo.update(user.id, {
      last_login_at: new Date(),
    });

    session.status = 'completed';
    session.user_id = user.id;
    session.asserted_email = assertedEmail;
    session.asserted_attributes = attributes;
    session.saml_response = saml_response;
    await this.sessionRepo.save(session);

    provider.login_count = (provider.login_count || 0) + 1;
    provider.last_login_at = new Date();
    await this.providerRepo.save(provider);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'sso.saml.login',
      resource_type: 'sso_saml_provider',
      resource_id: provider.id,
      metadata: { email: assertedEmail, is_new_user: isNewUser },
    });

    if (isNewUser) {
      await this.notificationService.sendInApp(user.id, {
        type: 'sso.new_user_provisioned',
        title: 'Your SSO account is ready',
        body: `Your account was provisioned through ${provider.name}.`,
        metadata: {
          organization_id: organizationId,
          user_id: user.id,
          email: assertedEmail,
          provider: provider.name,
        },
      });
    }

    return { user, isNewUser, attributes };
  }

  async getMetadata(organizationId: string, providerId: string): Promise<{ xml: string }> {
    const provider = await this.getProvider(organizationId, providerId);

    const spEntityId = provider.sp_entity_id || `${process.env.API_PUBLIC_URL || 'https://api.indnet.in'}/api/v1/auth/sso/metadata`;
    const acsUrl = provider.acs_url || `${process.env.API_PUBLIC_URL || 'https://api.indnet.in'}/api/v1/auth/saml/acs`;

    const metadata = xmlbuilder
      .create({
        'md:EntityDescriptor': {
          '@_xmlns:md': 'urn:oasis:names:tc:SAML:2.0:metadata',
          '@_entityID': spEntityId,
          'md:SPSSODescriptor': {
            '@_protocolSupportEnumeration': 'urn:oasis:names:tc:SAML:2.0:protocol',
            'md:KeyDescriptor': {
              '@_use': 'signing',
              'ds:KeyInfo': {
                '@_xmlns:ds': 'http://www.w3.org/2000/00/xmldsig#',
                'ds:X509Data': {
                  'ds:X509Certificate': provider.sp_certificate || '',
                },
              },
            },
            'md:NameIDFormat': provider.name_id_format,
            'md:AssertionConsumerService': {
              '@_Binding': 'urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST',
              '@_Location': acsUrl,
              '@_isDefault': 'true',
              '@_index': '0',
            },
          },
        },
      })
      .end({ pretty: true });

    return { xml: metadata };
  }

  async getLoginSessions(
    organizationId: string,
    { status, limit }: { status?: string; limit?: number },
  ): Promise<{ items: SamlLoginSession[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (status) where.status = status;
    const [items, total] = await this.sessionRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      take: Math.min(limit ?? 50, 200),
    });
    return { items, total };
  }
}
