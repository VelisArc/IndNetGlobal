import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import {
  IPAgreement,
  IPAsset,
  IPDocument,
  IPEvent,
  MaintenanceFee,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  calculateRoyalty,
  ipDocketNumber,
  ipExpiryBand,
  maintenanceFeeStatus,
  nextMaintenanceFee,
  patentExpiryFromFiling,
  portfolioStats,
  trademarkRenewalFromRegistration,
} from './ip-math.util';

export interface IPPortfolioActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;
const DEFAULT_TOLERANCE_PCT = 5;

/**
 * Intellectual-property portfolio governance. Assets are docketed, their
 * maintenance fees are tracked against grace periods, licensing agreements
 * carry royalty terms, and every mutation is written to an append-only
 * timeline plus the platform audit log.
 */
@Injectable()
export class IPPortfolioService {
  private readonly logger = new Logger(IPPortfolioService.name);

  constructor(
    @InjectRepository(IPAsset)
    private readonly assets: Repository<IPAsset>,
    @InjectRepository(MaintenanceFee)
    private readonly fees: Repository<MaintenanceFee>,
    @InjectRepository(IPDocument)
    private readonly documents: Repository<IPDocument>,
    @InjectRepository(IPAgreement)
    private readonly agreements: Repository<IPAgreement>,
    @InjectRepository(IPEvent)
    private readonly events: Repository<IPEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): IPPortfolioActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: IPPortfolioActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`IP portfolio audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`IP portfolio event ${topic} failed: ${String(error)}`);
    }
  }

  private async recordEvent(
    organizationId: string,
    actorId: string,
    entityType: string,
    entityId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    const event = this.events.create({
      organizationId,
      entityType,
      entityId,
      action,
      detail: detail || null,
      actorId,
    });
    await this.events.save(event);
  }

  private async assetOrThrow(organizationId: string, id: string) {
    const asset = await this.assets.findOne({ where: { id, organizationId } });
    if (!asset) throw new NotFoundException('IP asset not found');
    return asset;
  }

  // ------------------------------------------------------------------- Assets

  async listAssets(
    organizationId: string,
    filters: {
      status?: string;
      type?: string;
      country?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.assets
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    if (filters.type && filters.type !== 'all') {
      qb.andWhere('a.type = :type', { type: filters.type });
    }
    if (filters.country) {
      qb.andWhere('a.country = :country', { country: filters.country });
    }
    if (filters.search) {
      qb.andWhere(
        '(LOWER(a.title) LIKE :search OR LOWER(a.docket_number) LIKE :search OR LOWER(a.application_number) LIKE :search)',
        { search: `%${String(filters.search).toLowerCase()}%` },
      );
    }
    const [items, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return {
      items: items.map((item) => ({
        ...item,
        expiry_band: ipExpiryBand(item.expiryDate),
      })),
      total,
      page,
      limit,
    };
  }

  async getAsset(organizationId: string, id: string) {
    const asset = await this.assetOrThrow(organizationId, id);
    const [fees, documents, agreements] = await Promise.all([
      this.fees.find({ where: { organizationId, assetId: id } }),
      this.documents.find({ where: { organizationId, assetId: id } }),
      this.agreements.find({ where: { organizationId, assetId: id } }),
    ]);
    const feeRows = fees
      .sort((a, b) => a.feeNumber - b.feeNumber)
      .map((fee) => ({
        due_date: fee.dueDate,
        status: fee.status,
        fee_number: fee.feeNumber,
      }));
    return {
      ...asset,
      expiry_band: ipExpiryBand(asset.expiryDate),
      fees: fees.map((fee) => ({
        ...fee,
        computed_status: maintenanceFeeStatus(
          fee.dueDate,
          fee.gracePeriodDays,
          fee.paidAt,
        ),
      })),
      next_maintenance_fee: nextMaintenanceFee(feeRows),
      documents,
      agreements,
    };
  }

  async createAsset(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const title = String(input.title || '').trim();
    if (!title) throw new BadRequestException('title is required');

    const docketInput = String(input.docket_number || '').trim();
    const count = await this.assets.count({ where: { organizationId } });
    const prefix = String(input.type || 'IP')
      .slice(0, 3)
      .toUpperCase();
    const docketNumber = docketInput
      ? docketInput.toUpperCase()
      : ipDocketNumber(prefix, count + 1, new Date());

    const duplicate = await this.assets.findOne({
      where: { organizationId, docketNumber },
    });
    if (duplicate) {
      throw new ConflictException(`Docket number ${docketNumber} already exists`);
    }

    const asset = this.assets.create({
      organizationId,
      docketNumber,
      type: input.type || 'patent',
      title,
      country: input.country || null,
      jurisdiction: input.jurisdiction || null,
      applicationNumber: input.application_number || null,
      filingType: input.filing_type || null,
      filingDate: input.filing_date || null,
      priorityDate: input.priority_date || null,
      publicationNumber: input.publication_number || null,
      publicationDate: input.publication_date || null,
      grantNumber: input.grant_number || null,
      grantDate: input.grant_date || null,
      expiryDate: input.expiry_date || null,
      status: input.status || 'draft',
      inventors: input.inventors || null,
      assignee: input.assignee || null,
      attorney: input.attorney || null,
      attorneyDocket: input.attorney_docket || null,
      description: input.description || null,
      notes: input.notes || null,
    });
    const saved = await this.assets.save(asset);
    await this.recordEvent(
      organizationId,
      actor.id,
      'asset',
      saved.id,
      'created',
      saved.docketNumber,
    );
    await this.log(actor, 'ip.asset.created', 'ip_asset', saved.id, {
      docket_number: saved.docketNumber,
      type: saved.type,
    });
    await this.emit(organizationId, 'ip.asset.created', {
      asset_id: saved.id,
      docket_number: saved.docketNumber,
      type: saved.type,
    });
    return saved;
  }

  async updateAsset(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const asset = await this.assetOrThrow(organizationId, id);
    const map: Record<string, string> = {
      title: 'title',
      type: 'type',
      country: 'country',
      jurisdiction: 'jurisdiction',
      application_number: 'applicationNumber',
      filing_type: 'filingType',
      filing_date: 'filingDate',
      priority_date: 'priorityDate',
      publication_number: 'publicationNumber',
      publication_date: 'publicationDate',
      grant_number: 'grantNumber',
      grant_date: 'grantDate',
      expiry_date: 'expiryDate',
      inventors: 'inventors',
      assignee: 'assignee',
      attorney: 'attorney',
      attorney_docket: 'attorneyDocket',
      description: 'description',
      notes: 'notes',
    };
    const changed: string[] = [];
    for (const [key, property] of Object.entries(map)) {
      if (input[key] !== undefined) {
        (asset as any)[property] = input[key];
        changed.push(key);
      }
    }
    if (!changed.length) return asset;
    const saved = await this.assets.save(asset);
    await this.recordEvent(
      organizationId,
      actor.id,
      'asset',
      id,
      'updated',
      changed.join(','),
    );
    await this.log(actor, 'ip.asset.updated', 'ip_asset', id, { changed });
    return saved;
  }

  async setAssetStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
    notes?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const asset = await this.assetOrThrow(organizationId, id);
    const allowed = [
      'draft',
      'pending',
      'granted',
      'active',
      'expired',
      'abandoned',
      'rejected',
    ];
    if (!allowed.includes(status)) {
      throw new BadRequestException('Invalid IP asset status');
    }
    if (asset.status === status) return asset;
    asset.status = status as any;
    const saved = await this.assets.save(asset);
    await this.recordEvent(
      organizationId,
      actor.id,
      'asset',
      id,
      'status_changed',
      `${asset.status}${notes ? ` — ${notes}` : ''}`,
    );
    await this.log(actor, 'ip.asset.status_changed', 'ip_asset', id, { status });
    await this.emit(organizationId, 'ip.asset.status_changed', {
      asset_id: id,
      status,
    });
    return saved;
  }

  // --------------------------------------------------------------------- Fees

  async listFees(
    organizationId: string,
    filters: {
      status?: string;
      assetId?: string;
      dueBefore?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.fees
      .createQueryBuilder('f')
      .where('f.organization_id = :organizationId', { organizationId });
    if (filters.assetId) {
      qb.andWhere('f.asset_id = :assetId', { assetId: filters.assetId });
    }
    if (filters.dueBefore) {
      qb.andWhere('f.due_date <= :dueBefore', { dueBefore: filters.dueBefore });
    }
    const rows = await qb
      .orderBy('f.due_date', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    const decorated = rows.map((fee) => ({
      ...fee,
      computed_status: maintenanceFeeStatus(
        fee.dueDate,
        fee.gracePeriodDays,
        fee.paidAt,
      ),
    }));
    const filtered =
      filters.status && filters.status !== 'all'
        ? decorated.filter((fee) => fee.computed_status === filters.status)
        : decorated;
    return { items: filtered, total: filtered.length, page, limit };
  }

  async createFee(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const asset = await this.assetOrThrow(organizationId, input.asset_id);
    const feeNumber = Number(input.fee_number);
    if (!Number.isFinite(feeNumber) || feeNumber < 1) {
      throw new BadRequestException('fee_number must be a positive integer');
    }
    const duplicate = await this.fees.findOne({
      where: { organizationId, assetId: asset.id, feeNumber },
    });
    if (duplicate) {
      throw new ConflictException(
        `Fee ${feeNumber} already exists for asset ${asset.docketNumber}`,
      );
    }
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new BadRequestException('amount must be a non-negative number');
    }
    const fee = this.fees.create({
      organizationId,
      assetId: asset.id,
      feeNumber,
      dueDate: input.due_date,
      amount: amount.toFixed(2),
      currency: input.currency || 'USD',
      gracePeriodDays:
        input.grace_period_days === undefined
          ? 60
          : Number(input.grace_period_days),
      status: 'due',
      notes: input.notes || null,
    });
    const saved = await this.fees.save(fee);
    await this.recordEvent(
      organizationId,
      actor.id,
      'fee',
      saved.id,
      'created',
      `fee ${feeNumber} due ${saved.dueDate}`,
    );
    await this.log(actor, 'ip.maintenance_fee.created', 'ip_maintenance_fee', saved.id, {
      asset_id: asset.id,
      fee_number: feeNumber,
      amount,
    });
    await this.emit(organizationId, 'ip.maintenance_fee.created', {
      fee_id: saved.id,
      asset_id: asset.id,
    });
    return saved;
  }

  async payFee(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const fee = await this.fees.findOne({ where: { id, organizationId } });
    if (!fee) throw new NotFoundException('Maintenance fee not found');
    if (fee.status === 'paid') {
      throw new BadRequestException('Maintenance fee is already paid');
    }
    const paidAmount =
      input.paid_amount === undefined ? Number(fee.amount) : Number(input.paid_amount);
    if (!Number.isFinite(paidAmount) || paidAmount < 0) {
      throw new BadRequestException('paid_amount must be a non-negative number');
    }
    fee.paidAmount = paidAmount.toFixed(2);
    fee.paidAt = input.paid_at ? new Date(input.paid_at) : new Date();
    fee.status = 'paid';
    if (input.notes) fee.notes = input.notes;
    const saved = await this.fees.save(fee);
    await this.recordEvent(
      organizationId,
      actor.id,
      'fee',
      id,
      'paid',
      `paid ${saved.paidAmount} ${saved.currency}`,
    );
    await this.log(actor, 'ip.maintenance_fee.paid', 'ip_maintenance_fee', id, {
      paid_amount: paidAmount,
    });
    await this.emit(organizationId, 'ip.maintenance_fee.paid', {
      fee_id: id,
      asset_id: saved.assetId,
    });
    return saved;
  }

  // ---------------------------------------------------------------- Documents

  async listDocuments(
    organizationId: string,
    filters: { assetId?: string; type?: string } = {},
  ) {
    const qb = this.documents
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId });
    if (filters.assetId) {
      qb.andWhere('d.asset_id = :assetId', { assetId: filters.assetId });
    }
    if (filters.type && filters.type !== 'all') {
      qb.andWhere('d.type = :type', { type: filters.type });
    }
    return qb.orderBy('d.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async createDocument(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const asset = await this.assetOrThrow(organizationId, input.asset_id);
    const title = String(input.title || '').trim();
    if (!title) throw new BadRequestException('title is required');
    const doc = this.documents.create({
      organizationId,
      assetId: asset.id,
      type: input.type || 'specification',
      title,
      filePath: input.file_path || null,
      fileSize:
        input.file_size === undefined ? null : String(Math.trunc(Number(input.file_size))),
      mimeType: input.mime_type || null,
      documentDate: input.document_date || null,
      pageCount:
        input.page_count === undefined ? null : Math.trunc(Number(input.page_count)),
      notes: input.notes || null,
    });
    const saved = await this.documents.save(doc);
    await this.recordEvent(
      organizationId,
      actor.id,
      'document',
      saved.id,
      'created',
      saved.title,
    );
    await this.log(actor, 'ip.document.created', 'ip_document', saved.id, {
      asset_id: asset.id,
    });
    return saved;
  }

  // --------------------------------------------------------------- Agreements

  async listAgreements(
    organizationId: string,
    filters: { assetId?: string; status?: string; counterparty?: string } = {},
  ) {
    const qb = this.agreements
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId });
    if (filters.assetId) {
      qb.andWhere('a.asset_id = :assetId', { assetId: filters.assetId });
    }
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    if (filters.counterparty) {
      qb.andWhere('LOWER(a.counterparty) LIKE :counterparty', {
        counterparty: `%${String(filters.counterparty).toLowerCase()}%`,
      });
    }
    return qb.orderBy('a.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async getAgreement(organizationId: string, id: string) {
    const agreement = await this.agreements.findOne({ where: { id, organizationId } });
    if (!agreement) throw new NotFoundException('IP agreement not found');
    const asset = await this.assets.findOne({
      where: { id: agreement.assetId, organizationId },
    });
    return {
      ...agreement,
      asset: asset
        ? {
            id: asset.id,
            docket_number: asset.docketNumber,
            title: asset.title,
            type: asset.type,
            expiry_date: asset.expiryDate,
          }
        : null,
    };
  }

  async createAgreement(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const asset = await this.assetOrThrow(organizationId, input.asset_id);
    const counterparty = String(input.counterparty || '').trim();
    if (!counterparty) throw new BadRequestException('counterparty is required');
    const agreement = this.agreements.create({
      organizationId,
      assetId: asset.id,
      type: input.type || 'license',
      counterparty,
      agreementNumber: input.agreement_number || null,
      effectiveDate: input.effective_date || null,
      expirationDate: input.expiration_date || null,
      territory: input.territory || null,
      fieldOfUse: input.field_of_use || null,
      royaltyRate:
        input.royalty_rate === undefined
          ? null
          : Number(input.royalty_rate).toFixed(2),
      royaltyBasis: input.royalty_basis || null,
      minimumAnnualRoyalty:
        input.minimum_annual_royalty === undefined
          ? null
          : Number(input.minimum_annual_royalty).toFixed(2),
      status: 'active',
      notes: input.notes || null,
    });
    const saved = await this.agreements.save(agreement);
    await this.recordEvent(
      organizationId,
      actor.id,
      'agreement',
      saved.id,
      'created',
      saved.counterparty,
    );
    await this.log(actor, 'ip.agreement.created', 'ip_agreement', saved.id, {
      asset_id: asset.id,
      counterparty,
    });
    await this.emit(organizationId, 'ip.agreement.created', {
      agreement_id: saved.id,
      asset_id: asset.id,
    });
    return saved;
  }

  async terminateAgreement(
    userId: string,
    organizationId: string,
    id: string,
    reason?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const agreement = await this.agreements.findOne({
      where: { id, organizationId },
    });
    if (!agreement) throw new NotFoundException('IP agreement not found');
    if (agreement.status !== 'active') {
      throw new BadRequestException('Only an active agreement can be terminated');
    }
    agreement.status = 'terminated';
    if (reason) {
      agreement.notes = `${agreement.notes ? `${agreement.notes}\n` : ''}Terminated: ${reason}`;
    }
    const saved = await this.agreements.save(agreement);
    await this.recordEvent(
      organizationId,
      actor.id,
      'agreement',
      id,
      'terminated',
      reason || null,
    );
    await this.log(actor, 'ip.agreement.terminated', 'ip_agreement', id, {
      reason,
    });
    return saved;
  }

  // ------------------------------------------------------------------ Derived

  calculateRoyaltyFor(organizationId: string, id: string, input: any) {
    return this.agreements.findOne({ where: { id, organizationId } }).then((agreement) => {
      if (!agreement) throw new NotFoundException('IP agreement not found');
      const rate =
        input.rate_percent === undefined
          ? Number(agreement.royaltyRate || 0)
          : Number(input.rate_percent);
      const minimum =
        input.minimum_annual === undefined
          ? Number(agreement.minimumAnnualRoyalty || 0)
          : Number(input.minimum_annual);
      const basis =
        input.basis === undefined ? agreement.royaltyBasis || undefined : input.basis;
      const result = calculateRoyalty(
        Number(input.revenue) || 0,
        rate,
        basis || undefined,
        minimum,
      );
      return {
        agreement_id: agreement.id,
        counterparty: agreement.counterparty,
        currency: 'USD',
        rate_percent: rate,
        royalty_basis: basis || null,
        revenue: Number(input.revenue) || 0,
        ...result,
      };
    });
  }

  calculateTerm(organizationId: string, id: string, input: any) {
    return this.assetOrThrow(organizationId, id).then((asset) => {
      const filingDate = input.filing_date || asset.filingDate;
      const registrationDate = input.registration_date || asset.grantDate;
      const adjustments = Number(input.adjustments_days || 0);
      const patentExpiry = filingDate
        ? patentExpiryFromFiling(filingDate, adjustments)
        : null;
      const trademarkRenewal = registrationDate
        ? trademarkRenewalFromRegistration(registrationDate)
        : null;
      return {
        asset_id: asset.id,
        docket_number: asset.docketNumber,
        type: asset.type,
        patent_expiry_date: patentExpiry,
        trademark_renewal_date: trademarkRenewal,
        current_expiry_date: asset.expiryDate,
        expiry_band: ipExpiryBand(asset.expiryDate),
      };
    });
  }

  async listExpiring(
    organizationId: string,
    noticeDays = 90,
  ) {
    const horizon = new Date(
      Date.now() + Math.max(1, Number(noticeDays) || 90) * 86400000,
    )
      .toISOString()
      .slice(0, 10);
    const rows = await this.assets
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId })
      .andWhere('a.expiry_date IS NOT NULL')
      .andWhere('a.expiry_date <= :horizon', { horizon })
      .orderBy('a.expiry_date', 'ASC')
      .take(MAX_ROWS)
      .getMany();
    return rows.map((asset) => ({
      ...asset,
      expiry_band: ipExpiryBand(asset.expiryDate),
    }));
  }

  async listEvents(
    organizationId: string,
    filters: { entityType?: string; entityId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 50));
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (filters.entityType) {
      qb.andWhere('e.entity_type = :entityType', { entityType: filters.entityType });
    }
    if (filters.entityId) {
      qb.andWhere('e.entity_id = :entityId', { entityId: filters.entityId });
    }
    const [items, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getDashboard(organizationId: string) {
    const [assets, fees, agreements, documents] = await Promise.all([
      this.assets.find({ where: { organizationId } }),
      this.fees.find({ where: { organizationId } }),
      this.agreements.find({ where: { organizationId } }),
      this.documents.count({ where: { organizationId } }),
    ]);

    const stats = portfolioStats(
      assets.map((asset) => ({
        type: asset.type,
        status: asset.status,
        expiry_date: asset.expiryDate,
      })),
    );

    const feeStatuses = fees.map((fee) =>
      maintenanceFeeStatus(fee.dueDate, fee.gracePeriodDays, fee.paidAt),
    );
    const lapsed = feeStatuses.filter((status) => status === 'lapsed').length;
    const grace = feeStatuses.filter((status) => status === 'grace').length;
    const due = feeStatuses.filter((status) => status === 'due').length;
    const paid = feeStatuses.filter((status) => status === 'paid').length;

    const committedRoyalty = agreements
      .filter((agreement) => agreement.status === 'active')
      .reduce(
        (sum, agreement) => sum + Number(agreement.minimumAnnualRoyalty || 0),
        0,
      );

    const expiring = assets.filter((asset) => {
      const band = ipExpiryBand(asset.expiryDate);
      return band === 'expiring' || band === 'expiring_soon';
    });

    return {
      assets: stats,
      fees: {
        total: fees.length,
        due,
        grace,
        paid,
        lapsed,
        outstanding_amount: Number(
          fees
            .filter((fee) => fee.status !== 'paid')
            .reduce((sum, fee) => sum + Number(fee.amount || 0), 0)
            .toFixed(2),
        ),
      },
      agreements: {
        total: agreements.length,
        active: agreements.filter((agreement) => agreement.status === 'active').length,
        committed_minimum_royalty: Number(committedRoyalty.toFixed(2)),
      },
      documents,
      expiring_soon: expiring.map((asset) => ({
        id: asset.id,
        docket_number: asset.docketNumber,
        title: asset.title,
        type: asset.type,
        expiry_date: asset.expiryDate,
        expiry_band: ipExpiryBand(asset.expiryDate),
      })),
    };
  }

  /** Recompute and persist fee status for one organization only. */
  async refreshFeeStatuses(organizationId: string) {
    const fees = await this.fees.find({ where: { organizationId } });
    const changed = fees.filter((fee) => {
      const computed = maintenanceFeeStatus(
        fee.dueDate,
        fee.gracePeriodDays,
        fee.paidAt,
      );
      if (fee.status === computed) return false;
      fee.status = computed;
      return true;
    });
    if (changed.length) await this.fees.save(changed);
    return { total: fees.length, updated: changed.length };
  }

  /**
   * Bulk docket registration. Either every asset in the batch is written or
   * none is: a partially docketed portfolio is worse than a rejected batch.
   */
  async bulkCreate(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const rows = Array.isArray(input.assets) ? input.assets : [];
    if (!rows.length) throw new BadRequestException('assets is required');
    if (rows.length > 200) {
      throw new BadRequestException('A maximum of 200 assets can be registered at once');
    }
    const created = await this.dataSource.transaction(async (manager) => {
      const saved: IPAsset[] = [];
      let sequence = await manager.count(IPAsset, { where: { organizationId } });
      for (const row of rows) {
        const title = String(row.title || '').trim();
        if (!title) {
          throw new BadRequestException('Every asset requires a title');
        }
        sequence += 1;
        const prefix = String(row.type || 'IP').slice(0, 3).toUpperCase();
        const docketNumber = String(row.docket_number || '').trim()
          ? String(row.docket_number).trim().toUpperCase()
          : ipDocketNumber(prefix, sequence, new Date());
        const clash = await manager.findOne(IPAsset, {
          where: { organizationId, docketNumber },
        });
        if (clash) {
          throw new ConflictException(`Docket number ${docketNumber} already exists`);
        }
        const asset = manager.create(IPAsset, {
          organizationId,
          docketNumber,
          type: row.type || 'patent',
          title,
          country: row.country || null,
          jurisdiction: row.jurisdiction || null,
          applicationNumber: row.application_number || null,
          filingType: row.filing_type || null,
          filingDate: row.filing_date || null,
          priorityDate: row.priority_date || null,
          publicationNumber: row.publication_number || null,
          publicationDate: row.publication_date || null,
          grantNumber: row.grant_number || null,
          grantDate: row.grant_date || null,
          expiryDate: row.expiry_date || null,
          status: row.status || 'draft',
          inventors: row.inventors || null,
          assignee: row.assignee || null,
          attorney: row.attorney || null,
          attorneyDocket: row.attorney_docket || null,
          description: row.description || null,
          notes: row.notes || null,
        });
        saved.push(await manager.save(IPAsset, asset));
      }
      return saved;
    });

    for (const asset of created) {
      await this.recordEvent(
        organizationId,
        actor.id,
        'asset',
        asset.id,
        'created',
        asset.docketNumber,
      );
    }
    await this.log(actor, 'ip.asset.bulk_created', 'ip_asset', 'batch', {
      count: created.length,
    });
    await this.emit(organizationId, 'ip.asset.bulk_created', {
      count: created.length,
    });
    return { items: created, total: created.length };
  }

  // ============================================================================
  // ADVANCED PORTFOLIO FEATURES
  // ============================================================================

  /**
   * Bulk export portfolio data as CSV for legal/compliance reporting.
   */
  async exportPortfolio(organizationId: string, filters?: { type?: string; status?: string; format?: 'csv' | 'json' }): Promise<{ filename: string; content: string; mime_type: string }> {
    const { type, status } = filters || {};
    const assets = await this.assets.find({
      where: {
        organizationId,
        ...(type && { type: type as any }),
        ...(status && { status: status as any }),
      },
      order: { createdAt: 'DESC' },
    });

    const header = ['docket_number', 'type', 'title', 'status', 'filing_date', 'grant_date', 'expiry_date', 'assignee', 'attorney', 'country'];
    const escape = (value: unknown) => {
      const text = value === null || value === undefined ? '' : String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const lines = [
      header.join(','),
      ...assets.map(a => [
        a.docketNumber, a.type, a.title, a.status,
        a.filingDate, a.grantDate, a.expiryDate,
        a.assignee, a.attorney, a.country
      ].map(escape).join(',')),
    ];

    const format = filters?.format || 'csv';
    const filename = `ip-portfolio-export-${new Date().toISOString().slice(0, 10)}.${format}`;
    const content = lines.join('\n');

    return { filename, content, mime_type: format === 'json' ? 'application/json' : 'text/csv' };
  }

  /**
   * Calculate royalty forecast for the next N years based on active agreements.
   */
  async calculateRoyaltyForecast(organizationId: string, years: number = 3): Promise<{ forecast: Array<{ period: string; expected_revenue: number; minimum_royalty: number; expected_royalty: number; net_after_royalty: number }>; total_commitment: number }> {
    const agreements = await this.agreements.find({
      where: { organizationId, status: 'active' },
    });

    const now = new Date();
    const forecast = [];

    for (let y = 0; y < years; y++) {
      const periodStart = new Date(now.getFullYear() + y, 0, 1);
      const periodEnd = new Date(now.getFullYear() + y + 1, 0, 1);

      const periodAgg = agreements.reduce((acc, ag) => {
        const minRoyalty = Number(ag.minimumAnnualRoyalty || 0);
        acc.totalCommitment += minRoyalty;
        acc.activeAgreements++;
        return acc;
      }, { totalCommitment: 0, activeAgreements: 0 });

      forecast.push({
        period: `${periodStart.getFullYear()}`,
        expected_revenue: Math.round(periodAgg.totalCommitment * 2),
        minimum_royalty: Math.round(periodAgg.totalCommitment),
        expected_royalty: Math.round(periodAgg.totalCommitment * 1.1),
        net_after_royalty: Math.round(periodAgg.totalCommitment * 0.9),
      });
    }

    return {
      forecast,
      total_commitment: agreements.reduce((sum, ag) => sum + Number(ag.minimumAnnualRoyalty || 0), 0),
    };
  }

  /**
   * Audit report for compliance - shows overdue fees, lapsed assets, expired agreements.
   */
  async getComplianceReport(organizationId: string): Promise<{
    overdue_fees: Array<{ asset_docket: string; fee_number: number; days_overdue: number; amount: number }>;
    lapsed_fees: Array<{ asset_docket: string; fee_number: number; days_lapsed: number; amount: number }>;
    expiring_assets: Array<{ asset_docket: string; title: string; days_to_expiry: number }>;
    expired_agreements: Array<{ agreement_number: string; counterparty: string; days_expired: number }>;
    compliance_score: number;
  }> {
    const assets = await this.assets.find({ where: { organizationId } });
    const fees = await this.fees.find({ where: { organizationId } });
    const agreements = await this.agreements.find({ where: { organizationId } });

    const now = new Date();

    const overdueFees = fees.filter(f => f.status === 'due' || f.status === 'grace').map(f => {
      const dueDate = new Date(f.dueDate);
      const daysOverdue = Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
      return {
        asset_docket: assets.find(a => a.id === f.assetId)?.docketNumber || 'Unknown',
        fee_number: f.feeNumber,
        days_overdue: Math.max(0, daysOverdue),
        amount: Number(f.amount),
      };
    });

    const lapsedFees = fees.filter(f => f.status === 'lapsed').map(f => {
      const dueDate = new Date(f.dueDate);
      const gracePeriod = f.gracePeriodDays || 60;
      const daysLapsed = Math.floor((now.getTime() - dueDate.getTime() / (1000 * 60 * 60 * 24)));
      return {
        asset_docket: assets.find(a => a.id === f.assetId)?.docketNumber || 'Unknown',
        fee_number: f.feeNumber,
        days_lapsed: Math.max(0, daysLapsed),
        amount: Number(f.amount),
      };
    });

    const expiringAssets = assets.filter(a => {
      if (!a.expiryDate) return false;
      const expiry = new Date(a.expiryDate);
      const daysToExpiry = Math.floor((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      return daysToExpiry >= 0 && daysToExpiry <= 365;
    }).map(a => {
      const expiry = new Date(a.expiryDate!);
      const daysToExpiry = Math.floor((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      return {
        asset_docket: a.docketNumber,
        title: a.title,
        days_to_expiry: daysToExpiry,
      };
    });

    const expiredAgreements = agreements.filter(ag => {
      if (!ag.expirationDate) return false;
      const expiry = new Date(ag.expirationDate);
      return expiry < now;
    }).map(ag => {
      const expiry = new Date(ag.expirationDate!);
      const daysExpired = Math.floor((now.getTime() - expiry.getTime()) / (1000 * 60 * 60 * 24));
      return {
        agreement_number: ag.agreementNumber || 'Unknown',
        counterparty: ag.counterparty,
        days_expired: daysExpired,
      };
    });

    const totalAssets = assets.length;
    const activeAssets = assets.filter(a => a.status === 'active' || a.status === 'granted').length;
    const totalFees = fees.length;
    const paidFees = fees.filter(f => f.status === 'paid').length;
    const activeAgreements = agreements.filter(a => a.status === 'active').length;
    const totalAgreements = agreements.length;

    const complianceScore = totalAssets > 0 
      ? Math.round(((activeAssets / totalAssets) * 30 + (paidFees / totalFees) * 30 + (activeAgreements / totalAgreements) * 40))
      : 100;

    return {
      overdue_fees: overdueFees,
      lapsed_fees: lapsedFees,
      expiring_assets: expiringAssets,
      expired_agreements: expiredAgreements,
      compliance_score: complianceScore,
    };
  }

  /**
   * Batch update multiple IP assets' status.
   */
  async batchUpdateStatus(
    userId: string,
    organizationId: string,
    updates: Array<{ id: string; status: string; notes?: string }>
  ): Promise<{ updated: number; failed: number; errors: string[] }> {
    const actor = this.actor(userId, organizationId);
    const validStatuses: string[] = ['draft', 'pending', 'granted', 'active', 'expired', 'abandoned', 'rejected'];
    let updated = 0;
    const errors: string[] = [];

    await this.dataSource.transaction(async (manager) => {
      for (const update of updates) {
        try {
          if (!validStatuses.includes(update.status)) {
            throw new Error(`Invalid status: ${update.status}`);
          }
          const asset = await manager.findOne(IPAsset, { where: { id: update.id, organizationId } });
          if (!asset) {
            throw new Error(`Asset not found: ${update.id}`);
          }
          asset.status = update.status as any;
          await manager.save(IPAsset, asset);
          await this.recordEvent(organizationId, actor.id, 'asset', update.id, 'status_batch_updated', update.status);
          updated++;
        } catch (error: any) {
          errors.push(`${update.id}: ${error.message}`);
        }
      }
    });

    await this.log(actor, 'ip.asset.batch_status_update', 'ip_asset', 'batch', { updated, count: updates.length });
    return { updated, failed: errors.length, errors };
  }

  /**
   * Generate a shareable portfolio summary link for external collaboration.
   */
  async generateShareToken(organizationId: string, userId: string, expiresInHours: number = 72): Promise<{ token: string; expires_at: string; permissions: string[] }> {
    const token = Buffer.from(`${organizationId}:${userId}:${Date.now()}:${Math.random().toString(36).substring(2)}`).toString('base64');
    const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

    await this.log(this.actor(userId, organizationId), 'ip.portfolio.share_token_created', 'ip_portfolio', 'share', {
      expires_at: expiresAt.toISOString(),
    });

    return {
      token,
      expires_at: expiresAt.toISOString(),
      permissions: ['view_assets', 'view_agreements', 'view_documents'],
    };
  }
}
