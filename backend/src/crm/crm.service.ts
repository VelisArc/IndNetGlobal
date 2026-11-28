import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { ObjectLiteral, Repository } from 'typeorm';
import { User } from '../iam/entities/user.entity';
import { Account } from './entities/account.entity';
import { Contact } from './entities/contact.entity';
import { Lead } from './entities/lead.entity';
import {
  Opportunity,
  OpportunityStage,
} from './entities/opportunity.entity';
import {
  AccountListQueryDto,
  ContactListQueryDto,
  CreateAccountDto,
  CreateContactDto,
  CreateLeadDto,
  CreateOpportunityDto,
  LeadListQueryDto,
  OpportunityListQueryDto,
  UpdateAccountDto,
  UpdateContactDto,
  UpdateLeadDto,
  UpdateOpportunityDto,
} from './dto/crm.dto';

@Injectable()
export class CrmService {
  constructor(
    @InjectRepository(Lead) private readonly leads: Repository<Lead>,
    @InjectRepository(Account) private readonly accounts: Repository<Account>,
    @InjectRepository(Contact) private readonly contacts: Repository<Contact>,
    @InjectRepository(Opportunity)
    private readonly opportunities: Repository<Opportunity>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  listLeads(organizationId: string, query: LeadListQueryDto) {
    return this.paginate(this.leads, 'lead', organizationId, query, {
      searchColumns: ['first_name', 'last_name', 'company', 'email', 'phone'],
      filters: {
        status: query.status,
        source: query.source,
        assigned_to_id: query.assigned_to_id,
      },
    });
  }

  async getLead(organizationId: string, id: string): Promise<Lead> {
    return this.findScoped(this.leads, organizationId, id, 'Lead');
  }

  async createLead(
    organizationId: string,
    userId: string,
    dto: CreateLeadDto,
  ): Promise<Lead> {
    this.assertNotNullValues(dto, ['first_name', 'last_name', 'source', 'status', 'score', 'estimated_value', 'currency']);
    await this.assertUser(organizationId, dto.assigned_to_id);
    const lead = this.leads.create({
      ...dto,
      lead_number: `LEAD-${this.referenceSuffix()}`,
      currency: dto.currency?.toUpperCase() || 'USD',
      organization_id: organizationId,
      created_by_id: userId,
    });
    return this.leads.save(lead);
  }

  async updateLead(
    organizationId: string,
    id: string,
    dto: UpdateLeadDto,
  ): Promise<Lead> {
    const lead = await this.findScoped(this.leads, organizationId, id, 'Lead');
    this.assertRequiredValues(dto, ['first_name', 'last_name']);
    this.assertNotNullValues(dto, ['first_name', 'last_name', 'source', 'status', 'score', 'estimated_value', 'currency']);
    if (dto.assigned_to_id) {
      await this.assertUser(organizationId, dto.assigned_to_id);
    }
    Object.assign(lead, dto);
    if (dto.currency) lead.currency = dto.currency.toUpperCase();
    return this.leads.save(lead);
  }

  listAccounts(organizationId: string, query: AccountListQueryDto) {
    return this.paginate(this.accounts, 'account', organizationId, query, {
      searchColumns: ['name', 'legal_name', 'email', 'phone', 'website'],
      filters: {
        status: query.status,
        type: query.type,
        industry: query.industry,
      },
    });
  }

  async getAccount(organizationId: string, id: string): Promise<Account> {
    return this.findScoped(this.accounts, organizationId, id, 'Account');
  }

  async createAccount(
    organizationId: string,
    userId: string,
    dto: CreateAccountDto,
  ): Promise<Account> {
    this.assertNotNullValues(dto, ['name', 'type', 'status', 'currency']);
    await this.assertAccountRelations(organizationId, dto);
    const account = this.accounts.create({
      ...dto,
      currency: dto.currency?.toUpperCase() || 'USD',
      organization_id: organizationId,
      created_by_id: userId,
    });
    return this.accounts.save(account);
  }

  async updateAccount(
    organizationId: string,
    id: string,
    dto: UpdateAccountDto,
  ): Promise<Account> {
    const account = await this.findScoped(
      this.accounts,
      organizationId,
      id,
      'Account',
    );
    this.assertRequiredValues(dto, ['name']);
    this.assertNotNullValues(dto, ['name', 'type', 'status', 'currency']);
    await this.assertAccountRelations(organizationId, dto, id);
    Object.assign(account, dto);
    if (dto.currency) account.currency = dto.currency.toUpperCase();
    return this.accounts.save(account);
  }

  listContacts(organizationId: string, query: ContactListQueryDto) {
    return this.paginate(this.contacts, 'contact', organizationId, query, {
      searchColumns: ['first_name', 'middle_name', 'last_name', 'email', 'phone'],
      filters: {
        account_id: query.account_id,
        type: query.type,
        is_active: query.is_active,
      },
    });
  }

  async getContact(organizationId: string, id: string): Promise<Contact> {
    return this.findScoped(this.contacts, organizationId, id, 'Contact');
  }

  async createContact(
    organizationId: string,
    userId: string,
    dto: CreateContactDto,
  ): Promise<Contact> {
    this.assertNotNullValues(dto, ['first_name', 'last_name', 'type', 'is_primary', 'is_active', 'do_not_call', 'do_not_email']);
    await this.assertContactRelations(organizationId, dto);
    const contact = this.contacts.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
    });
    return this.contacts.save(contact);
  }

  async updateContact(
    organizationId: string,
    id: string,
    dto: UpdateContactDto,
  ): Promise<Contact> {
    const contact = await this.findScoped(
      this.contacts,
      organizationId,
      id,
      'Contact',
    );
    this.assertRequiredValues(dto, ['first_name', 'last_name']);
    this.assertNotNullValues(dto, ['first_name', 'last_name', 'type', 'is_primary', 'is_active', 'do_not_call', 'do_not_email']);
    await this.assertContactRelations(organizationId, dto, id);
    Object.assign(contact, dto);
    return this.contacts.save(contact);
  }

  listOpportunities(
    organizationId: string,
    query: OpportunityListQueryDto,
  ) {
    return this.paginate(
      this.opportunities,
      'opportunity',
      organizationId,
      query,
      {
        searchColumns: ['name', 'account_name', 'contact_name', 'opportunity_number'],
        filters: {
          stage: query.stage,
          type: query.type,
          account_id: query.account_id,
          assigned_to_id: query.assigned_to_id,
        },
      },
    );
  }

  async getOpportunity(
    organizationId: string,
    id: string,
  ): Promise<Opportunity> {
    return this.findScoped(this.opportunities, organizationId, id, 'Opportunity');
  }

  async createOpportunity(
    organizationId: string,
    userId: string,
    dto: CreateOpportunityDto,
  ): Promise<Opportunity> {
    this.assertNotNullValues(dto, ['name', 'type', 'stage', 'amount', 'currency', 'probability']);
    await this.assertOpportunityRelations(organizationId, dto);
    const opportunity = this.opportunities.create({
      ...dto,
      opportunity_number: `OPP-${this.referenceSuffix()}`,
      currency: dto.currency?.toUpperCase() || 'USD',
      amount: dto.amount ?? 0,
      probability: dto.probability ?? 0,
      weighted_amount: this.weightedAmount(dto.amount, dto.probability),
      close_date: dto.close_date ? new Date(dto.close_date) : null,
      organization_id: organizationId,
      created_by_id: userId,
    });
    this.setCloseDate(opportunity, undefined);
    return this.opportunities.save(opportunity);
  }

  async updateOpportunity(
    organizationId: string,
    id: string,
    dto: UpdateOpportunityDto,
  ): Promise<Opportunity> {
    const opportunity = await this.findScoped(
      this.opportunities,
      organizationId,
      id,
      'Opportunity',
    );
    this.assertRequiredValues(dto, ['name']);
    this.assertNotNullValues(dto, ['name', 'type', 'stage', 'amount', 'currency', 'probability']);
    await this.assertOpportunityRelations(organizationId, {
      lead_id: dto.lead_id !== undefined ? dto.lead_id : opportunity.lead_id,
      account_id: dto.account_id !== undefined ? dto.account_id : opportunity.account_id,
      contact_id: dto.contact_id !== undefined ? dto.contact_id : opportunity.contact_id,
      assigned_to_id: dto.assigned_to_id !== undefined ? dto.assigned_to_id : opportunity.assigned_to_id,
    });
    const previousStage = opportunity.stage;
    Object.assign(opportunity, dto);
    if (dto.currency) opportunity.currency = dto.currency.toUpperCase();
    if (dto.close_date !== undefined) {
      opportunity.close_date = dto.close_date ? new Date(dto.close_date) : null;
    }
    opportunity.weighted_amount = this.weightedAmount(
      opportunity.amount,
      opportunity.probability,
    );
    this.setCloseDate(opportunity, previousStage);
    return this.opportunities.save(opportunity);
  }

  private async paginate<T extends ObjectLiteral>(
    repository: Repository<T>,
    alias: string,
    organizationId: string,
    query: { page?: number; limit?: number; search?: string },
    options: {
      searchColumns: string[];
      filters: Record<string, string | boolean | undefined>;
    },
  ): Promise<{ items: T[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, Math.floor(Number(query.page) || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(Number(query.limit) || 25)));
    const builder = repository
      .createQueryBuilder(alias)
      .where(`${alias}.organization_id = :organizationId`, { organizationId });

    for (const [field, value] of Object.entries(options.filters)) {
      if (value !== undefined) {
        builder.andWhere(`${alias}.${field} = :${field}`, { [field]: value });
      }
    }

    const search = query.search?.trim().toLowerCase();
    if (search) {
      const searchExpression = options.searchColumns
        .map((field) => `LOWER(${alias}.${field}) LIKE :search`)
        .join(' OR ');
      builder.andWhere(`(${searchExpression})`, { search: `%${search}%` });
    }

    const [items, total] = await builder
      .orderBy(`${alias}.created_at`, 'DESC')
      .addOrderBy(`${alias}.id`, 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  private async findScoped<T extends ObjectLiteral>(
    repository: Repository<T>,
    organizationId: string,
    id: string,
    resource: string,
  ): Promise<T> {
    const record = await repository.findOne({
      where: { id, organization_id: organizationId } as any,
    });
    if (!record) throw new NotFoundException(`${resource} not found`);
    return record;
  }

  private async assertUser(
    organizationId: string,
    userId?: string | null,
  ): Promise<void> {
    if (!userId) return;
    const user = await this.users.findOne({
      where: { id: userId, organization_id: organizationId },
      select: ['id'],
    });
    if (!user) throw new BadRequestException('User must belong to this organization');
  }

  private async assertAccountRelations(
    organizationId: string,
    dto: Partial<CreateAccountDto>,
    currentAccountId?: string,
  ): Promise<void> {
    await this.assertUser(organizationId, dto.owner_id);
    if (!dto.parent_account_id) return;

    let parentId = dto.parent_account_id;
    const visited = new Set<string>();
    for (let depth = 0; parentId && depth < 100; depth += 1) {
      if (parentId === currentAccountId || visited.has(parentId)) {
        throw new BadRequestException('Account hierarchy cannot contain a cycle');
      }
      visited.add(parentId);
      const parent = await this.accounts.findOne({
        where: { id: parentId, organization_id: organizationId },
        select: ['id', 'parent_account_id'],
      });
      if (!parent) {
        throw new BadRequestException('Parent account must belong to this organization');
      }
      parentId = parent.parent_account_id;
    }
    if (parentId) throw new BadRequestException('Account hierarchy is too deep');
  }

  private async assertContactRelations(
    organizationId: string,
    dto: Partial<CreateContactDto>,
    currentContactId?: string,
  ): Promise<void> {
    if (dto.account_id) {
      await this.findScoped(this.accounts, organizationId, dto.account_id, 'Account');
    }
    if (dto.reports_to_id) {
      let managerId = dto.reports_to_id;
      const visited = new Set<string>();
      for (let depth = 0; managerId && depth < 100; depth += 1) {
        if (managerId === currentContactId || visited.has(managerId)) {
          throw new BadRequestException('Contact reporting hierarchy cannot contain a cycle');
        }
        visited.add(managerId);
        const manager = await this.contacts.findOne({
          where: { id: managerId, organization_id: organizationId },
          select: ['id', 'reports_to_id'],
        });
        if (!manager) {
          throw new BadRequestException('Reporting contact must belong to this organization');
        }
        managerId = manager.reports_to_id;
      }
      if (managerId) throw new BadRequestException('Contact reporting hierarchy is too deep');
    }
    await this.assertUser(organizationId, dto.owner_id);
  }

  private async assertOpportunityRelations(
    organizationId: string,
    dto: Partial<CreateOpportunityDto>,
  ): Promise<void> {
    if (dto.lead_id) {
      await this.findScoped(this.leads, organizationId, dto.lead_id, 'Lead');
    }
    if (dto.account_id) {
      await this.findScoped(this.accounts, organizationId, dto.account_id, 'Account');
    }
    if (dto.contact_id) {
      const contact = await this.findScoped(
        this.contacts,
        organizationId,
        dto.contact_id,
        'Contact',
      );
      if (dto.account_id && contact.account_id && contact.account_id !== dto.account_id) {
        throw new BadRequestException('Contact must belong to the selected account');
      }
    }
    await this.assertUser(organizationId, dto.assigned_to_id);
  }

  private assertRequiredValues(dto: object, fields: string[]): void {
    const values = dto as Record<string, unknown>;
    for (const field of fields) {
      if (Object.prototype.hasOwnProperty.call(values, field) &&
          (typeof values[field] !== 'string' || !values[field].trim())) {
        throw new BadRequestException(`${field} cannot be empty`);
      }
    }
  }

  private assertNotNullValues(dto: object, fields: string[]): void {
    const values = dto as Record<string, unknown>;
    for (const field of fields) {
      if (Object.prototype.hasOwnProperty.call(values, field) && values[field] === null) {
        throw new BadRequestException(`${field} cannot be null`);
      }
    }
  }

  private weightedAmount(amount?: number | string, probability?: number | string): number {
    const raw = Number(amount || 0) * (Number(probability || 0) / 100);
    return Number.isFinite(raw) ? Math.round(raw * 10000) / 10000 : 0;
  }

  private setCloseDate(opportunity: Opportunity, previousStage?: OpportunityStage): void {
    const wasClosed = previousStage === OpportunityStage.CLOSED_WON ||
      previousStage === OpportunityStage.CLOSED_LOST;
    const isClosed = opportunity.stage === OpportunityStage.CLOSED_WON ||
      opportunity.stage === OpportunityStage.CLOSED_LOST;
    if (isClosed && !wasClosed) opportunity.actual_close_date = new Date();
    else if (!isClosed && wasClosed) opportunity.actual_close_date = null;
  }

  private referenceSuffix(): string {
    return randomBytes(5).toString('hex').toUpperCase();
  }
}
