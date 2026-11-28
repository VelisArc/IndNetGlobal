import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { TaxRate, TaxType, TaxApplicationType } from '../entities/tax-rate.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
}

@Injectable()
export class TaxRateService {
  private readonly logger = new Logger(TaxRateService.name);

  constructor(private readonly db: DataSource) {}

  private org(actor: Actor): string {
    if (!actor.organization_id) {
      throw new ForbiddenException('A workspace is required');
    }
    return actor.organization_id;
  }

  private base(actor: Actor, manager: EntityManager = this.db.manager): SelectQueryBuilder<TaxRate> {
    return manager
      .getRepository(TaxRate)
      .createQueryBuilder('tr')
      .where('tr.organization_id = :org', { org: this.org(actor) });
  }

  private async getTaxRate(actor: Actor, id: string, manager: EntityManager = this.db.manager): Promise<TaxRate> {
    const taxRate = await this.base(actor, manager)
      .andWhere('tr.id = :id', { id })
      .getOne();

    if (!taxRate) {
      throw new NotFoundException('Tax rate not found');
    }
    return taxRate;
  }

  async list(actor: Actor, query: { is_active?: boolean; tax_type?: TaxType; country?: string; region?: string; search?: string; page?: number; limit?: number }) {
    const qb = this.base(actor);

    if (query.is_active !== undefined) qb.andWhere('tr.is_active = :is_active', { is_active: query.is_active });
    if (query.tax_type) qb.andWhere('tr.tax_type = :tax_type', { tax_type: query.tax_type });
    if (query.country) qb.andWhere('tr.country = :country', { country: query.country });
    if (query.region) qb.andWhere('tr.region = :region', { region: query.region });
    if (query.search?.trim()) {
      qb.andWhere(
        '(LOWER(tr.code) LIKE :search OR LOWER(tr.name) LIKE :search)',
        { search: `%${query.search.trim().toLowerCase()}%` },
      );
    }

    const [items, total] = await qb
      .leftJoinAndSelect('tr.parent_tax_rate', 'parent')
      .orderBy('tr.country', 'ASC')
      .addOrderBy('tr.region', 'ASC')
      .addOrderBy('tr.code', 'ASC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.ceil(total / query.limit),
    };
  }

  async detail(actor: Actor, id: string) {
    const taxRate = await this.getTaxRate(actor, id);

    const children = await this.base(actor)
      .andWhere('tr.parent_tax_rate_id = :id', { id })
      .orderBy('tr.code', 'ASC')
      .getMany();

    return {
      ...taxRate,
      children,
    };
  }

  async create(actor: Actor, dto: {
    code: string;
    name: string;
    description?: string;
    tax_type?: TaxType;
    application_type?: TaxApplicationType;
    rate?: number;
    fixed_amount?: number;
    tiered_rates?: Array<{ min_amount: number; max_amount: number; rate: number }>;
    country?: string;
    region?: string;
    postal_code?: string;
    city?: string;
    is_active?: boolean;
    is_default?: boolean;
    is_compound?: boolean;
    parent_tax_rate_id?: string;
    effective_from?: string;
    effective_to?: string;
    gl_account_code?: string;
    gl_account_id?: string;
    metadata?: Record<string, any>;
  }) {
    return this.db.transaction(async (manager) => {
      // Check for duplicate code
      const existing = await manager.getRepository(TaxRate).findOne({
        where: { organization_id: this.org(actor), code: dto.code },
      });
      if (existing) {
        throw new ConflictException('Tax rate code already exists');
      }

      // If this is set as default, unset other defaults for same country/region
      if (dto.is_default) {
        await manager
          .getRepository(TaxRate)
          .createQueryBuilder()
          .update(TaxRate)
          .set({ is_default: false })
          .where('organization_id = :org AND is_default = true AND country = :country AND (region = :region OR (region IS NULL AND :region IS NULL))', {
            org: this.org(actor),
            country: dto.country || '',
            region: dto.region || '',
          })
          .execute();
      }

      // Validate parent tax rate
      if (dto.parent_tax_rate_id) {
        const parent = await this.getTaxRate(actor, dto.parent_tax_rate_id, manager);
        if (parent.organization_id !== this.org(actor)) {
          throw new BadRequestException('Parent tax rate must belong to the same organization');
        }
      }

      const taxRate = manager.getRepository(TaxRate).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        tax_type: dto.tax_type || TaxType.SALES_TAX,
        application_type: dto.application_type || TaxApplicationType.PERCENTAGE,
        rate: dto.rate || 0,
        fixed_amount: dto.fixed_amount || 0,
        tiered_rates: dto.tiered_rates,
        country: dto.country,
        region: dto.region,
        postal_code: dto.postal_code,
        city: dto.city,
        is_active: dto.is_active !== false,
        is_default: dto.is_default || false,
        is_compound: dto.is_compound || false,
        parent_tax_rate_id: dto.parent_tax_rate_id,
        effective_from: dto.effective_from ? new Date(dto.effective_from) : null,
        effective_to: dto.effective_to ? new Date(dto.effective_to) : null,
        gl_account_code: dto.gl_account_code,
        gl_account_id: dto.gl_account_id,
        metadata: dto.metadata,
      });

      return manager.getRepository(TaxRate).save(taxRate);
    });
  }

  async update(actor: Actor, id: string, dto: {
    name?: string;
    description?: string;
    tax_type?: TaxType;
    application_type?: TaxApplicationType;
    rate?: number;
    fixed_amount?: number;
    tiered_rates?: Array<{ min_amount: number; max_amount: number; rate: number }>;
    country?: string;
    region?: string;
    postal_code?: string;
    city?: string;
    is_active?: boolean;
    is_default?: boolean;
    is_compound?: boolean;
    parent_tax_rate_id?: string;
    effective_from?: string;
    effective_to?: string;
    gl_account_code?: string;
    gl_account_id?: string;
    metadata?: Record<string, any>;
  }) {
    return this.db.transaction(async (manager) => {
      const taxRate = await this.getTaxRate(actor, id, manager);

      // If this is set as default, unset other defaults
      if (dto.is_default && !taxRate.is_default) {
        await manager
          .getRepository(TaxRate)
          .createQueryBuilder()
          .update(TaxRate)
          .set({ is_default: false })
          .where('organization_id = :org AND is_default = true AND id != :id AND country = :country AND (region = :region OR (region IS NULL AND :region IS NULL))', {
            org: this.org(actor),
            id,
            country: dto.country || taxRate.country || '',
            region: dto.region || taxRate.region || '',
          })
          .execute();
      }

      // Validate parent tax rate
      if (dto.parent_tax_rate_id) {
        if (dto.parent_tax_rate_id === id) {
          throw new BadRequestException('Tax rate cannot be its own parent');
        }
        const parent = await this.getTaxRate(actor, dto.parent_tax_rate_id, manager);
        if (parent.organization_id !== this.org(actor)) {
          throw new BadRequestException('Parent tax rate must belong to the same organization');
        }
        // Check for circular reference
        let current = parent;
        while (current.parent_tax_rate_id) {
          if (current.parent_tax_rate_id === id) {
            throw new BadRequestException('Cannot create circular reference');
          }
          current = await this.getTaxRate(actor, current.parent_tax_rate_id, manager);
        }
      }

      if (dto.name) taxRate.name = dto.name;
      if (dto.description !== undefined) taxRate.description = dto.description;
      if (dto.tax_type) taxRate.tax_type = dto.tax_type;
      if (dto.application_type) taxRate.application_type = dto.application_type;
      if (dto.rate !== undefined) taxRate.rate = dto.rate;
      if (dto.fixed_amount !== undefined) taxRate.fixed_amount = dto.fixed_amount;
      if (dto.tiered_rates !== undefined) taxRate.tiered_rates = dto.tiered_rates;
      if (dto.country !== undefined) taxRate.country = dto.country;
      if (dto.region !== undefined) taxRate.region = dto.region;
      if (dto.postal_code !== undefined) taxRate.postal_code = dto.postal_code;
      if (dto.city !== undefined) taxRate.city = dto.city;
      if (dto.is_active !== undefined) taxRate.is_active = dto.is_active;
      if (dto.is_default !== undefined) taxRate.is_default = dto.is_default;
      if (dto.is_compound !== undefined) taxRate.is_compound = dto.is_compound;
      if (dto.parent_tax_rate_id !== undefined) taxRate.parent_tax_rate_id = dto.parent_tax_rate_id;
      if (dto.effective_from !== undefined) taxRate.effective_from = dto.effective_from ? new Date(dto.effective_from) : null;
      if (dto.effective_to !== undefined) taxRate.effective_to = dto.effective_to ? new Date(dto.effective_to) : null;
      if (dto.gl_account_code !== undefined) taxRate.gl_account_code = dto.gl_account_code;
      if (dto.gl_account_id !== undefined) taxRate.gl_account_id = dto.gl_account_id;
      if (dto.metadata !== undefined) taxRate.metadata = dto.metadata;

      return manager.getRepository(TaxRate).save(taxRate);
    });
  }

  async delete(actor: Actor, id: string) {
    return this.db.transaction(async (manager) => {
      const taxRate = await this.getTaxRate(actor, id, manager);

      const childrenCount = await manager.getRepository(TaxRate).count({
        where: { parent_tax_rate_id: id, organization_id: this.org(actor) },
      });
      if (childrenCount > 0) {
        throw new BadRequestException('Cannot delete tax rate with child rates');
      }

      await manager.getRepository(TaxRate).remove(taxRate);
      return { success: true };
    });
  }

  async getApplicableTaxRate(actor: Actor, params: {
    country: string;
    region?: string;
    postal_code?: string;
    city?: string;
    tax_type?: TaxType;
    date?: Date;
  }) {
    const date = params.date || new Date();

    let qb = this.base(actor)
      .andWhere('tr.is_active = :active', { active: true })
      .andWhere('tr.country = :country', { country: params.country })
      .andWhere('(tr.effective_from IS NULL OR tr.effective_from <= :date)', { date })
      .andWhere('(tr.effective_to IS NULL OR tr.effective_to >= :date)', { date });

    if (params.tax_type) {
      qb.andWhere('tr.tax_type = :tax_type', { tax_type: params.tax_type });
    }

    if (params.region) {
      qb.andWhere('(tr.region = :region OR tr.region IS NULL)', { region: params.region });
    }

    if (params.postal_code) {
      qb.andWhere('(tr.postal_code = :postal_code OR tr.postal_code IS NULL)', { postal_code: params.postal_code });
    }

    if (params.city) {
      qb.andWhere('(tr.city = :city OR tr.city IS NULL)', { city: params.city });
    }

    // Order by specificity (most specific first)
    qb.addSelect(
      `CASE
        WHEN tr.postal_code IS NOT NULL THEN 4
        WHEN tr.city IS NOT NULL THEN 3
        WHEN tr.region IS NOT NULL THEN 2
        ELSE 1
      END`,
      'specificity',
    )
      .orderBy('specificity', 'DESC')
      .addOrderBy('tr.is_default', 'DESC')
      .addOrderBy('tr.code', 'ASC');

    const taxRates = await qb.getMany();

    // If compound taxes, return all matching; otherwise return the most specific
    const compoundRates = taxRates.filter((tr) => tr.is_compound);
    if (compoundRates.length > 0) {
      return compoundRates;
    }

    return taxRates[0] || null;
  }

  async calculateTax(actor: Actor, params: {
    amount: number;
    country: string;
    region?: string;
    postal_code?: string;
    city?: string;
    tax_type?: TaxType;
    date?: Date;
  }) {
    const taxRates = await this.getApplicableTaxRate(actor, params);
    const rates = Array.isArray(taxRates) ? taxRates : (taxRates ? [taxRates] : []);

    let totalTax = 0;
    const breakdown = [];

    for (const rate of rates) {
      let taxAmount = 0;

      switch (rate.application_type) {
        case TaxApplicationType.PERCENTAGE:
          taxAmount = params.amount * (rate.rate / 100);
          break;
        case TaxApplicationType.FIXED_AMOUNT:
          taxAmount = rate.fixed_amount;
          break;
        case TaxApplicationType.TIERED:
          if (rate.tiered_rates) {
            for (const tier of rate.tiered_rates) {
              if (params.amount >= tier.min_amount && (tier.max_amount === 0 || params.amount <= tier.max_amount)) {
                taxAmount = params.amount * (tier.rate / 100);
                break;
              }
            }
          }
          break;
      }

      totalTax += taxAmount;
      breakdown.push({
        tax_rate_id: rate.id,
        tax_rate_code: rate.code,
        tax_rate_name: rate.name,
        rate: rate.rate,
        application_type: rate.application_type,
        tax_amount: taxAmount,
      });
    }

    return {
      subtotal: params.amount,
      total_tax: totalTax,
      total: params.amount + totalTax,
      breakdown,
    };
  }
}