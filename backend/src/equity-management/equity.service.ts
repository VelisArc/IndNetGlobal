import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import {
  DividendAllocation,
  DividendDeclaration,
  HolderType,
  ShareClass,
  Shareholder,
  Shareholding,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  allocateDividend,
  ownershipPct,
  roundedTotals,
  round2,
  totalShares,
} from './equity-math.util';

export interface EquityActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** The closed HolderType union, mirrored for runtime validation of input. */
const HOLDER_TYPES: readonly HolderType[] = ['individual', 'corporate', 'fund', 'trust'];

/** Share capital register, holdings and dividend declarations. */
@Injectable()
export class EquityService {
  private readonly logger = new Logger(EquityService.name);

  constructor(
    @InjectRepository(Shareholder)
    private readonly shareholders: Repository<Shareholder>,
    @InjectRepository(ShareClass)
    private readonly shareClasses: Repository<ShareClass>,
    @InjectRepository(Shareholding)
    private readonly holdings: Repository<Shareholding>,
    @InjectRepository(DividendDeclaration)
    private readonly declarations: Repository<DividendDeclaration>,
    @InjectRepository(DividendAllocation)
    private readonly allocations: Repository<DividendAllocation>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): EquityActor {
    return { id: userId, organization_id: organizationId };
  }

  /** Narrow a free-form holder type to the closed HolderType union. */
  private holderType(value: string): HolderType {
    return (HOLDER_TYPES as readonly string[]).includes(value) ? (value as HolderType) : 'individual';
  }

  private async log(
    actor: EquityActor,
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
      this.logger.warn(`Equity audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Equity event ${topic} failed: ${String(error)}`);
    }
  }

  private async shareholderOrThrow(organizationId: string, id: string) {
    const shareholder = await this.shareholders.findOne({ where: { id, organizationId } });
    if (!shareholder) throw new NotFoundException('Shareholder not found');
    return shareholder;
  }

  private async shareClassOrThrow(organizationId: string, id: string) {
    const shareClass = await this.shareClasses.findOne({ where: { id, organizationId } });
    if (!shareClass) throw new NotFoundException('Share class not found');
    return shareClass;
  }

  // ----- Shareholders -----

  async createShareholder(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const name = String(input.name || '').trim();
    if (!name) throw new BadRequestException('name is required');
    const holderType = this.holderType(String(input.holder_type || 'individual'));
    const shareholder = this.shareholders.create({
      organizationId,
      name,
      holderType,
      country: String(input.country || 'Unknown'),
      taxId: input.tax_id ? String(input.tax_id) : null,
      email: input.email ? String(input.email) : null,
    });
    const saved = await this.shareholders.save(shareholder);
    await this.log(actor, 'eq.shareholder.created', 'eq_shareholder', saved.id, { name });
    await this.emit(organizationId, 'eq.shareholder.created', { shareholder_id: saved.id });
    return saved;
  }

  async listShareholders(organizationId: string) {
    return this.shareholders
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId })
      .orderBy('s.name', 'ASC')
      .take(MAX_ROWS)
      .getMany();
  }

  // ----- Share classes -----

  async createShareClass(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    const name = String(input.name || '').trim();
    if (!code || !name) throw new BadRequestException('code and name are required');
    const duplicate = await this.shareClasses.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Share class ${code} already exists`);
    const shareClass = this.shareClasses.create({
      organizationId,
      code,
      name,
      parValue: round2(Number(input.par_value) || 0),
      currency: String(input.currency || 'INR').toUpperCase(),
      votingRights: input.voting_rights !== undefined ? Boolean(input.voting_rights) : true,
    });
    const saved = await this.shareClasses.save(shareClass);
    await this.log(actor, 'eq.share_class.created', 'eq_share_class', saved.id, { code });
    return saved;
  }

  async listShareClasses(organizationId: string) {
    return this.shareClasses
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId })
      .orderBy('c.code', 'ASC')
      .take(MAX_ROWS)
      .getMany();
  }

  // ----- Holdings -----

  async setShareholding(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const shareholder = await this.shareholderOrThrow(organizationId, String(input.shareholder_id || ''));
    const shareClass = await this.shareClassOrThrow(organizationId, String(input.share_class_id || ''));
    const shares = Math.trunc(Number(input.shares));
    if (!Number.isFinite(shares) || shares < 0) {
      throw new BadRequestException('shares must be a non-negative integer');
    }
    const existing = await this.holdings.findOne({
      where: { organizationId, shareholderId: shareholder.id, shareClassId: shareClass.id },
    });
    if (existing) {
      existing.shares = shares;
      const saved = await this.holdings.save(existing);
      await this.log(actor, 'eq.holding.updated', 'eq_shareholding', saved.id, { shares });
      return saved;
    }
    const holding = this.holdings.create({
      organizationId,
      shareholderId: shareholder.id,
      shareClassId: shareClass.id,
      shares,
    });
    const saved = await this.holdings.save(holding);
    await this.log(actor, 'eq.holding.created', 'eq_shareholding', saved.id, { shares });
    await this.emit(organizationId, 'eq.holding.created', { holding_id: saved.id, shares });
    return saved;
  }

  async listHoldings(organizationId: string, shareClassId?: string) {
    const qb = this.holdings
      .createQueryBuilder('h')
      .where('h.organization_id = :organizationId', { organizationId });
    if (shareClassId) qb.andWhere('h.share_class_id = :shareClassId', { shareClassId });
    return qb.orderBy('h.shares', 'DESC').take(MAX_ROWS).getMany();
  }

  async capTable(organizationId: string, shareClassId: string) {
    await this.shareClassOrThrow(organizationId, shareClassId);
    const holdings = await this.holdings.find({ where: { organizationId, shareClassId } });
    const total = totalShares(holdings.map((row) => Number(row.shares)));
    const rows = holdings
      .map((row) => ({
        holding_id: row.id,
        shareholder_id: row.shareholderId,
        shares: Number(row.shares),
        ownership_pct: ownershipPct(Number(row.shares), total),
      }))
      .sort((a, b) => b.shares - a.shares);
    return { share_class_id: shareClassId, total_shares: total, rows };
  }

  // ----- Dividends -----

  async declareDividend(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const shareClass = await this.shareClassOrThrow(organizationId, String(input.share_class_id || ''));
    const perShare = Number(input.amount_per_share);
    if (!Number.isFinite(perShare) || perShare < 0) {
      throw new BadRequestException('amount_per_share must be a non-negative number');
    }
    const withholdingPct = Number(input.withholding_pct) || 0;
    const holdings = await this.holdings.find({ where: { organizationId, shareClassId: shareClass.id } });
    const populated = holdings.filter((row) => Number(row.shares) > 0);
    if (populated.length === 0) {
      throw new BadRequestException('No holdings exist for this share class');
    }
    const allocations = allocateDividend(
      populated.map((row) => Number(row.shares)),
      perShare,
      withholdingPct,
    );
    const totals = roundedTotals(allocations as any);
    const reference = this.generateReference();

    const saved = await this.dataSource.transaction(async (manager) => {
      const declaration = manager.create(DividendDeclaration, {
        organizationId,
        reference,
        shareClassId: shareClass.id,
        amountPerShare: perShare,
        currency: String(input.currency || shareClass.currency || 'INR').toUpperCase(),
        withholdingPct,
        recordDate: String(input.record_date),
        paymentDate: input.payment_date ? String(input.payment_date) : null,
        totalGross: totals.gross,
        totalWithholding: totals.withholding,
        totalNet: totals.net,
        status: 'declared',
      });
      await manager.save(declaration);
      const rows = populated.map((holding, index) =>
        manager.create(DividendAllocation, {
          organizationId,
          declarationId: declaration.id,
          shareholderId: holding.shareholderId,
          shares: allocations[index].shares,
          gross: allocations[index].gross,
          withholding: allocations[index].withholding,
          net: allocations[index].net,
        }),
      );
      await manager.save(rows);
      return declaration;
    });

    await this.log(actor, 'eq.dividend.declared', 'eq_dividend_declaration', saved.id, {
      reference,
      total_net: totals.net,
    });
    await this.emit(organizationId, 'eq.dividend.declared', {
      declaration_id: saved.id,
      reference,
      total_net: totals.net,
    });
    return this.getDividend(organizationId, saved.id);
  }

  async listDividends(organizationId: string, status?: string) {
    const qb = this.declarations
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId });
    if (status && status !== 'all') qb.andWhere('d.status = :status', { status });
    return qb.orderBy('d.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async getDividend(organizationId: string, id: string) {
    const declaration = await this.declarations.findOne({ where: { id, organizationId } });
    if (!declaration) throw new NotFoundException('Dividend declaration not found');
    const allocations = await this.allocations.find({
      where: { organizationId, declarationId: id },
      order: { net: 'DESC' },
    });
    return { ...declaration, allocations };
  }

  async markDividendPaid(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const declaration = await this.declarations.findOne({ where: { id, organizationId } });
    if (!declaration) throw new NotFoundException('Dividend declaration not found');
    if (declaration.status !== 'declared') {
      throw new BadRequestException('Only a declared dividend can be marked paid');
    }
    declaration.status = 'paid';
    declaration.paidAt = new Date();
    const saved = await this.declarations.save(declaration);
    await this.log(actor, 'eq.dividend.paid', 'eq_dividend_declaration', id, {
      reference: declaration.reference,
      total_net: Number(declaration.totalNet),
    });
    await this.emit(organizationId, 'eq.dividend.paid', {
      declaration_id: id,
      total_net: Number(declaration.totalNet),
    });
    return this.getDividend(organizationId, id);
  }

  async cancelDividend(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const declaration = await this.declarations.findOne({ where: { id, organizationId } });
    if (!declaration) throw new NotFoundException('Dividend declaration not found');
    if (declaration.status !== 'declared') {
      throw new BadRequestException('Only a declared dividend can be cancelled');
    }
    declaration.status = 'cancelled';
    const saved = await this.declarations.save(declaration);
    await this.log(actor, 'eq.dividend.cancelled', 'eq_dividend_declaration', id, {
      reference: declaration.reference,
    });
    await this.emit(organizationId, 'eq.dividend.cancelled', { declaration_id: id });
    return this.getDividend(organizationId, id);
  }

  // ----- Dashboard -----

  async getDashboard(organizationId: string) {
    const [shareholders, shareClasses, holdings, dividends] = await Promise.all([
      this.shareholders.find({ where: { organizationId } }),
      this.shareClasses.find({ where: { organizationId } }),
      this.holdings.find({ where: { organizationId } }),
      this.declarations.find({ where: { organizationId } }),
    ]);
    return {
      shareholders: { total: shareholders.length },
      share_classes: { total: shareClasses.length },
      holdings: {
        total: holdings.length,
        total_shares: totalShares(holdings.map((row) => Number(row.shares))),
      },
      dividends: {
        total: dividends.length,
        declared: dividends.filter((d) => d.status === 'declared').length,
        paid: dividends.filter((d) => d.status === 'paid').length,
        total_net: round2(dividends.reduce((sum, d) => sum + Number(d.totalNet), 0)),
      },
    };
  }

  private generateReference(): string {
    const stamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
    const suffix = Math.floor(Math.random() * 9000 + 1000);
    return `DIV-${stamp}-${suffix}`;
  }
}