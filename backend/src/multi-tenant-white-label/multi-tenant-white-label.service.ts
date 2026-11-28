import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Tenant } from '../multi-tenancy/entities/tenant.entity';
import { TenantTheme, ThemeType } from './entities/tenant-theme.entity';

const DEFAULT_THEME_COLORS: TenantTheme['colors'] = {
  primary: '#4f46e5',
  primary_hover: '#4338ca',
  primary_light: '#eef2ff',
  secondary: '#64748b',
  secondary_hover: '#475569',
  secondary_light: '#f1f5f9',
  success: '#16a34a',
  warning: '#d97706',
  error: '#dc2626',
  info: '#0284c7',
  background: '#ffffff',
  surface: '#f8fafc',
  text_primary: '#0f172a',
  text_secondary: '#475569',
  text_disabled: '#94a3b8',
  border: '#e2e8f0',
  divider: '#e2e8f0',
};

export type ThemeInput = {
  name: string;
  code?: string;
  description?: string;
  type?: ThemeType;
  is_default?: boolean;
  is_active?: boolean;
  colors?: Partial<TenantTheme['colors']>;
  typography?: TenantTheme['typography'];
  spacing?: TenantTheme['spacing'];
  border_radius?: TenantTheme['border_radius'];
  shadows?: TenantTheme['shadows'];
  components?: Record<string, unknown>;
  custom_css?: string;
  dark_mode?: TenantTheme['dark_mode'];
};

@Injectable()
export class MultiTenantWhiteLabelService {
  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepository: Repository<Tenant>,
    @InjectRepository(TenantTheme)
    private readonly themeRepository: Repository<TenantTheme>,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async listTenants(organizationId: string, page = 1, limit = 20) {
    const safePage = this.boundInteger(page, 1, 1_000_000);
    const safeLimit = this.boundInteger(limit, 20, 100);
    const [tenants, total] = await this.tenantRepository.findAndCount({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    });

    return {
      items: tenants.map((tenant) => this.projectTenant(tenant)),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async getTenant(organizationId: string, tenantId: string) {
    const tenant = await this.requireTenant(organizationId, tenantId);
    return this.projectTenant(tenant);
  }

  async updateBranding(
    organizationId: string,
    tenantId: string,
    userId: string,
    input: Partial<NonNullable<Tenant['branding']>>,
  ) {
    const tenant = await this.requireTenant(organizationId, tenantId);
    const changes: Partial<NonNullable<Tenant['branding']>> = {};

    for (const key of ['logo_url', 'favicon_url'] as const) {
      if (input[key] !== undefined) {
        if (!this.isSafeAssetUrl(input[key])) {
          throw new BadRequestException(`${key} must be an HTTPS URL or a same-origin path`);
        }
        changes[key] = input[key];
      }
    }

    for (const key of ['primary_color', 'secondary_color'] as const) {
      if (input[key] !== undefined) {
        if (typeof input[key] !== 'string' || !/^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(input[key])) {
          throw new BadRequestException(`${key} must be a hexadecimal color`);
        }
        changes[key] = input[key];
      }
    }

    if (input.font_family !== undefined) {
      if (typeof input.font_family !== 'string' || input.font_family.length > 120 || /[<>\r\n]/.test(input.font_family)) {
        throw new BadRequestException('font_family is invalid');
      }
      changes.font_family = input.font_family;
    }

    if (input.custom_css !== undefined) {
      this.validateCustomCss(input.custom_css);
      changes.custom_css = input.custom_css;
    }

    tenant.branding = { ...(tenant.branding || {}), ...changes };
    const saved = await this.tenantRepository.save(tenant);
    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'TENANT_BRANDING_UPDATED',
      resourceType: 'tenant',
      resourceId: tenantId,
      metadata: { fields: Object.keys(changes) },
    });
    this.eventEmitter.emit('tenant.branding.updated', { tenantId, organizationId });
    return this.projectTenant(saved);
  }

  async listThemes(organizationId: string, tenantId: string) {
    await this.requireTenant(organizationId, tenantId);
    return this.themeRepository.find({
      where: { organization_id: organizationId, tenant_id: tenantId },
      order: { is_default: 'DESC', created_at: 'DESC' },
    });
  }

  async createTheme(
    organizationId: string,
    tenantId: string,
    userId: string,
    input: ThemeInput,
  ) {
    await this.requireTenant(organizationId, tenantId);
    const values = this.normalizeThemeInput(input, true);
    await this.assertThemeCodeAvailable(organizationId, tenantId, values.code);
    if (values.is_default && !values.is_active) {
      throw new BadRequestException('An inactive theme cannot be the default theme');
    }

    const theme = this.themeRepository.create({
      ...values,
      organization_id: organizationId,
      tenant_id: tenantId,
      created_by_id: userId,
    });
    const saved = await this.themeRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(TenantTheme);
      if (theme.is_default) {
        await repository.update(
          { organization_id: organizationId, tenant_id: tenantId, is_default: true },
          { is_default: false },
        );
      }
      return repository.save(theme);
    });

    await this.auditTheme(organizationId, userId, 'TENANT_THEME_CREATED', saved);
    this.eventEmitter.emit('tenant.theme.created', { organizationId, tenantId, themeId: saved.id });
    return saved;
  }

  async updateTheme(
    organizationId: string,
    tenantId: string,
    themeId: string,
    userId: string,
    input: Partial<ThemeInput>,
  ) {
    await this.requireTenant(organizationId, tenantId);
    const theme = await this.themeRepository.findOneBy({
      id: themeId,
      tenant_id: tenantId,
      organization_id: organizationId,
    });
    if (!theme) throw new NotFoundException('Theme not found');

    const values = this.normalizeThemeInput(input, false, theme);
    await this.assertThemeCodeAvailable(organizationId, tenantId, values.code, themeId);
    if (values.is_default === true && values.is_active === false) {
      throw new BadRequestException('An inactive theme cannot be the default theme');
    }
    const nextIsActive = values.is_active ?? theme.is_active;
    if (values.is_default === true && !nextIsActive) {
      throw new BadRequestException('An inactive theme cannot be the default theme');
    }

    Object.assign(theme, values);
    const saved = await this.themeRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(TenantTheme);
      if (theme.is_default) {
        await repository.update(
          { organization_id: organizationId, tenant_id: tenantId, is_default: true },
          { is_default: false },
        );
      }
      return repository.save(theme);
    });

    await this.auditTheme(organizationId, userId, 'TENANT_THEME_UPDATED', saved);
    this.eventEmitter.emit('tenant.theme.updated', { organizationId, tenantId, themeId: saved.id });
    return saved;
  }

  async setDefaultTheme(organizationId: string, tenantId: string, themeId: string, userId: string) {
    await this.requireTenant(organizationId, tenantId);
    const theme = await this.themeRepository.findOneBy({
      id: themeId,
      tenant_id: tenantId,
      organization_id: organizationId,
    });
    if (!theme) throw new NotFoundException('Theme not found');
    if (!theme.is_active) throw new BadRequestException('An inactive theme cannot be the default theme');

    const saved = await this.themeRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(TenantTheme);
      await repository.update(
        { organization_id: organizationId, tenant_id: tenantId, is_default: true },
        { is_default: false },
      );
      theme.is_default = true;
      return repository.save(theme);
    });

    await this.auditTheme(organizationId, userId, 'TENANT_THEME_DEFAULT_CHANGED', saved);
    this.eventEmitter.emit('tenant.theme.default_changed', { organizationId, tenantId, themeId });
    return saved;
  }

  async deleteTheme(organizationId: string, tenantId: string, themeId: string, userId: string) {
    await this.requireTenant(organizationId, tenantId);
    const theme = await this.themeRepository.findOneBy({
      id: themeId,
      tenant_id: tenantId,
      organization_id: organizationId,
    });
    if (!theme) throw new NotFoundException('Theme not found');
    if (theme.is_default) throw new BadRequestException('Choose another default theme before deleting this one');

    await this.themeRepository.remove(theme);
    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'TENANT_THEME_DELETED',
      resourceType: 'tenant_theme',
      resourceId: themeId,
      metadata: { tenantId, code: theme.code },
    });
    this.eventEmitter.emit('tenant.theme.deleted', { organizationId, tenantId, themeId });
    return { deleted: true };
  }

  private async requireTenant(organizationId: string, tenantId: string) {
    const tenant = await this.tenantRepository.findOneBy({ id: tenantId, organization_id: organizationId });
    if (!tenant) throw new NotFoundException('Tenant not found');
    return tenant;
  }

  private projectTenant(tenant: Tenant) {
    return {
      id: tenant.id,
      name: tenant.name,
      description: tenant.description,
      subdomain: tenant.subdomain,
      custom_domain: tenant.custom_domain,
      status: tenant.status,
      tier: tenant.tier,
      branding: tenant.branding,
      created_at: tenant.created_at,
      updated_at: tenant.updated_at,
    };
  }

  private normalizeThemeInput(
    input: Partial<ThemeInput>,
    create: boolean,
    current?: TenantTheme,
  ): Partial<TenantTheme> {
    const values: Partial<TenantTheme> = {};
    if (input.name !== undefined) {
      if (typeof input.name !== 'string') throw new BadRequestException('Theme name must be text');
      const name = input.name.trim();
      if (!name || name.length > 100) throw new BadRequestException('Theme name must be 1–100 characters');
      values.name = name;
    } else if (create) {
      throw new BadRequestException('Theme name is required');
    }

    if (input.code !== undefined) {
      if (input.code !== null && typeof input.code !== 'string') {
        throw new BadRequestException('Theme code must be text');
      }
      const code = input.code?.trim().toLowerCase() || null;
      if (code && !/^[a-z0-9][a-z0-9_-]{0,49}$/.test(code)) {
        throw new BadRequestException('Theme code may contain lowercase letters, numbers, underscores, and hyphens');
      }
      values.code = code;
    }
    if (input.description !== undefined) {
      if (input.description !== null && typeof input.description !== 'string') {
        throw new BadRequestException('Theme description must be text');
      }
      values.description = input.description?.trim() || null;
    }
    if (input.type !== undefined) {
      if (!Object.values(ThemeType).includes(input.type)) throw new BadRequestException('Invalid theme type');
      values.type = input.type;
    }
    if (input.is_default !== undefined) {
      if (typeof input.is_default !== 'boolean') throw new BadRequestException('is_default must be a boolean');
      values.is_default = input.is_default;
    }
    if (input.is_active !== undefined) {
      if (typeof input.is_active !== 'boolean') throw new BadRequestException('is_active must be a boolean');
      values.is_active = input.is_active;
    } else if (create) {
      values.is_active = true;
    }
    if (input.colors !== undefined || create) {
      const colors = input.colors || {};
      if (typeof colors !== 'object' || Array.isArray(colors)) {
        throw new BadRequestException('Theme colors must be an object of hexadecimal colors');
      }
      const allowedColors = new Set(Object.keys(DEFAULT_THEME_COLORS));
      for (const [name, value] of Object.entries(colors)) {
        if (!allowedColors.has(name) || typeof value !== 'string' || !/^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(value)) {
          throw new BadRequestException(`Theme color "${name}" must be a supported hexadecimal color`);
        }
      }
      values.colors = {
        ...(create ? DEFAULT_THEME_COLORS : current?.colors || DEFAULT_THEME_COLORS),
        ...colors,
      };
    }
    if (input.typography !== undefined) values.typography = input.typography;
    if (input.spacing !== undefined) values.spacing = input.spacing;
    if (input.border_radius !== undefined) values.border_radius = input.border_radius;
    if (input.shadows !== undefined) values.shadows = input.shadows;
    if (input.components !== undefined) values.components = input.components;
    if (input.dark_mode !== undefined) values.dark_mode = input.dark_mode;
    if (input.custom_css !== undefined) {
      this.validateCustomCss(input.custom_css);
      values.custom_css = input.custom_css;
    }
    return values;
  }

  private validateCustomCss(css: string | null) {
    if (css === null) return;
    if (
      typeof css !== 'string' ||
      css.length > 20_000 ||
      /<\s*\/\s*style|@import|expression\s*\(|javascript\s*:|url\s*\(/i.test(css)
    ) {
      throw new BadRequestException('Custom CSS contains unsupported or unsafe content');
    }
  }

  private isSafeAssetUrl(value: string | null): boolean {
    if (value === null) return true;
    if (typeof value !== 'string') return false;
    if (value.startsWith('/') && !value.startsWith('//')) return true;
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }

  private async assertThemeCodeAvailable(
    organizationId: string,
    tenantId: string,
    code: string | null | undefined,
    exceptId?: string,
  ) {
    if (!code) return;
    const existing = await this.themeRepository.findOneBy({
      organization_id: organizationId,
      tenant_id: tenantId,
      code,
    });
    if (existing && existing.id !== exceptId) throw new ConflictException('Theme code is already in use');
  }

  private async auditTheme(organizationId: string, userId: string, action: string, theme: TenantTheme) {
    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action,
      resourceType: 'tenant_theme',
      resourceId: theme.id,
      metadata: { tenantId: theme.tenant_id, name: theme.name, code: theme.code },
    });
  }

  private boundInteger(value: number | string, fallback: number, max: number): number {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
  }
}
