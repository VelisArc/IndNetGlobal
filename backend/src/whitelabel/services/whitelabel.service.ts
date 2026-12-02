import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';

import { WhitelabelDomain, WhitelabelEmailConfig } from '../entities/whitelabel-entities';
import { AuditService } from '../../audit/audit.service';

export interface DomainDto {
  domain: string;
  branding?: Record<string, any>;
  is_primary?: boolean;
}

export interface EmailConfigDto {
  from_name: string;
  from_email: string;
  reply_to?: string;
}

@Injectable()
export class WhitelabelService {
  private readonly logger = new Logger(WhitelabelService.name);

  constructor(
    @InjectRepository(WhitelabelDomain)
    private readonly domainRepo: Repository<WhitelabelDomain>,
    @InjectRepository(WhitelabelEmailConfig)
    private readonly emailConfigRepo: Repository<WhitelabelEmailConfig>,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {}

  async listDomains(organizationId: string): Promise<WhitelabelDomain[]> {
    return this.domainRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async getDomain(organizationId: string, id: string): Promise<WhitelabelDomain> {
    const domain = await this.domainRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!domain) throw new NotFoundException('Domain not found');
    return domain;
  }

  async addDomain(organizationId: string, actorId: string, dto: DomainDto): Promise<WhitelabelDomain> {
    const existing = await this.domainRepo.findOne({
      where: { domain: dto.domain },
    });
    if (existing) throw new BadRequestException('Domain already exists');

    const domain = this.domainRepo.create({
      organization_id: organizationId,
      domain: dto.domain,
      status: 'pending',
      dns_records: {
        A: [{ name: dto.domain, value: '1.2.3.4', ttl: 300 }],
        CNAME: [{ name: `www.${dto.domain}`, value: `cname.indnet.in`, ttl: 300 }],
        TXT: [{ name: dto.domain, value: 'v=spf1 include:_spf.indnet.in ~all', ttl: 300 }],
      },
      verification_records: {
        txt: { name: `_indnet.${dto.domain}`, value: 'indnet-verification-token' },
      },
      is_primary: dto.is_primary ?? false,
      branding: dto.branding || {},
    });
    const saved = await this.domainRepo.save(domain);

    if (dto.is_primary) {
      await this.domainRepo.update(
        { organization_id: organizationId, id: Not(saved.id) },
        { is_primary: false },
      );
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'whitelabel.domain.add',
      resource_type: 'whitelabel_domain',
      resource_id: saved.id,
      metadata: { domain: dto.domain },
    });

    return saved;
  }

  async verifyDomain(organizationId: string, id: string, actorId: string): Promise<WhitelabelDomain> {
    const domain = await this.getDomain(organizationId, id);
    domain.status = 'verified';
    domain.verified_at = new Date();
    const saved = await this.domainRepo.save(domain);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'whitelabel.domain.verify',
      resource_type: 'whitelabel_domain',
      resource_id: saved.id,
      metadata: { domain: saved.domain },
    });

    return saved;
  }

  async activateDomain(organizationId: string, id: string, actorId: string): Promise<WhitelabelDomain> {
    const domain = await this.getDomain(organizationId, id);
    if (domain.status !== 'verified') throw new BadRequestException('Domain must be verified before activation');
    domain.status = 'active';
    const saved = await this.domainRepo.save(domain);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'whitelabel.domain.activate',
      resource_type: 'whitelabel_domain',
      resource_id: saved.id,
      metadata: { domain: saved.domain },
    });

    return saved;
  }

  async deleteDomain(organizationId: string, actorId: string, id: string): Promise<void> {
    const domain = await this.getDomain(organizationId, id);
    await this.domainRepo.remove(domain);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'whitelabel.domain.delete',
      resource_type: 'whitelabel_domain',
      resource_id: id,
      metadata: { domain: domain.domain },
    });
  }

  async updateBranding(
    organizationId: string,
    id: string,
    actorId: string,
    branding: Record<string, any>,
  ): Promise<WhitelabelDomain> {
    const domain = await this.getDomain(organizationId, id);
    domain.branding = branding;
    const saved = await this.domainRepo.save(domain);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'whitelabel.domain.update_branding',
      resource_type: 'whitelabel_domain',
      resource_id: saved.id,
      metadata: { domain: saved.domain },
    });

    return saved;
  }

  async getEmailConfig(organizationId: string): Promise<WhitelabelEmailConfig | null> {
    return this.emailConfigRepo.findOne({ where: { organization_id: organizationId } });
  }

  async setEmailConfig(
    organizationId: string,
    actorId: string,
    dto: EmailConfigDto,
  ): Promise<WhitelabelEmailConfig> {
    let config = await this.emailConfigRepo.findOne({ where: { organization_id: organizationId } });
    if (config) {
      Object.assign(config, dto);
    } else {
      config = this.emailConfigRepo.create({
        organization_id: organizationId,
        from_name: dto.from_name,
        from_email: dto.from_email,
        reply_to: dto.reply_to ?? null,
        dkim_records: {},
        spf_record: {},
        dmarc_record: {},
        dkim_verified: false,
        spf_verified: false,
        dmarc_verified: false,
      });
    }
    const saved = await this.emailConfigRepo.save(config);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'whitelabel.email_config.set',
      resource_type: 'whitelabel_email_config',
      resource_id: saved.id,
      metadata: { from_email: dto.from_email },
    });

    return saved;
  }
}
