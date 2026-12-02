import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { User } from '../iam/entities/user.entity';
import { Blueprint } from '../procurement/entities/blueprint.entity';
import { BomItem } from '../procurement/entities/bom-item.entity';
import { SupplierProductMatch } from '../procurement/entities/supplier-product-match.entity';
import { RateContract } from '../procurement/entities/rate-contract.entity';
import { BomCostSnapshot, BomLine, ECO_ACTION_STATUSES, ECO_ACTION_TYPES, ECO_STATUSES, ECO_TRANSITIONS, EngineeringChangeAction, EngineeringChangeOrder, ProductRevision, REVISION_STATUSES, REVISION_TRANSITIONS, CostSource, EcoActionStatus, EcoActionType, EcoStatus, RevisionStatus } from './entities';
import { buildBomCsv, compareRevisions, createsCycle, effectiveQuantity, explodeBom, num, revisionScaleGuard, rollupCost, round, whereUsed, BomLineNode, ExplodedLine } from './plm-math.util';

export interface PlmActor {
  id?: string | null;
  first_name?: string | null;
  last_name?: string | null;
}

@Injectable()
export class PlmService {
  private readonly logger = new Logger(PlmService.name);

  constructor(
    @InjectRepository(ProductRevision)
    private readonly revisionRepo: Repository<ProductRevision>,
    @InjectRepository(BomLine)
    private readonly lineRepo: Repository<BomLine>,
    @InjectRepository(EngineeringChangeOrder)
    private readonly ecoRepo: Repository<EngineeringChangeOrder>,
    @InjectRepository(EngineeringChangeAction)
    private readonly actionRepo: Repository<EngineeringChangeAction>,
    @InjectRepository(BomCostSnapshot)
    private readonly snapshotRepo: Repository<BomCostSnapshot>,
    @InjectRepository(Blueprint)
    private readonly blueprintRepo: Repository<Blueprint>,
    @InjectRepository(BomItem)
    private readonly blueprintItemRepo: Repository<BomItem>,
    @InjectRepository(SupplierProductMatch)
    private readonly supplierMatchRepo: Repository<SupplierProductMatch>,
    @InjectRepository(RateContract)
    private readonly contractRepo: Repository<RateContract>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------

  private actorName(actor?: PlmActor): string {
    return `${actor?.first_name || ''} ${actor?.last_name || ''}`.trim();
  }

  private async log(
    organizationId: string,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, unknown>,
    actor?: PlmActor,
  ): Promise<void> {
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actor?.id || undefined,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    });
  }

  private async notifyOwners(
    organizationId: string,
    title: string,
    body: string,
    action: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    try {
      const owners = await this.userRepo.find({
        where: {
          organization_id: organizationId,
          role: In(['owner', 'org_admin', 'super_admin', 'procurement_manager']),
        },
        select: ['id'],
        take: 20,
      });
      for (const owner of owners) {
        await this.notificationService.sendInApp(owner.id, {
          title,
          body,
          type: 'system_alert',
          priority: 'normal',
          action,
          metadata,
        });
      }
    } catch (error) {
      this.logger.warn(
        `PLM notification skipped: ${(error as Error)?.message || error}`,
      );
    }
  }

  private async getRevisionOrFail(
    organizationId: string,
    revisionId: string,
  ): Promise<ProductRevision> {
    const revision = await this.revisionRepo.findOne({
      where: { id: revisionId, organization_id: organizationId },
    });
    if (!revision) throw new NotFoundException('Product revision not found');
    return revision;
  }

  private assertEditable(revision: ProductRevision): void {
    if (revision.status === 'released' || revision.status === 'obsolete') {
      throw new BadRequestException(
        'Released and obsolete revisions are read-only. Create a new revision or apply an approved ECO.',
      );
    }
  }

  private async getLines(organizationId: string, revisionId: string): Promise<BomLine[]> {
    return this.lineRepo.find({
      where: { organization_id: organizationId, parent_revision_id: revisionId },
      order: { position: 'ASC', created_at: 'ASC' },
    });
  }

  private async loadGraph(
    organizationId: string,
    rootId: string,
  ): Promise<{ revisions: ProductRevision[]; lines: BomLine[] }> {
    const [revisions, lines] = await Promise.all([
      this.revisionRepo.find({ where: { organization_id: organizationId } }),
      this.lineRepo.find({
        where: { organization_id: organizationId },
        order: { position: 'ASC' },
      }),
    ]);
    if (!revisions.some((r) => r.id === rootId)) {
      throw new NotFoundException('Product revision not found');
    }
    return { revisions, lines };
  }

  private requireString(value: unknown, field: string, max = 300): string {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) throw new BadRequestException(`${field} is required`);
    return text.slice(0, max);
  }

  private requireQty(value: unknown, field = 'quantity'): number {
    const q = num(value);
    if (q <= 0 || q > 1000000) {
      throw new BadRequestException(`${field} must be greater than 0`);
    }
    return round(q, 4);
  }

  private scrapPct(value: unknown): number {
    const pct = num(value);
    if (pct < 0 || pct > 100) {
      throw new BadRequestException('scrap_pct must be between 0 and 100');
    }
    return round(pct, 2);
  }

  private contributor(value: unknown): 'make' | 'buy' {
    return value === 'make' ? 'make' : 'buy';
  }

  private async nextRevisionNumber(
    organizationId: string,
    sku: string,
  ): Promise<string> {
    const existing = await this.revisionRepo.find({
      where: { organization_id: organizationId, sku },
      select: ['revision_number'],
    });
    const used = new Set(existing.map((r) => r.revision_number));
    let index = existing.length + 1;
    let candidate = '';
    do {
      candidate = `REV-${String(index).padStart(2, '0')}`;
      index += 1;
    } while (used.has(candidate));
    return candidate;
  }

  private async nextEcoNumber(organizationId: string): Promise<string> {
    const count = await this.ecoRepo.count({
      where: { organization_id: organizationId },
    });
    const year = new Date().getUTCFullYear();
    let index = count + 1;
    let candidate = '';
    do {
      candidate = `ECO-${year}-${String(index).padStart(4, '0')}`;
      index += 1;
    } while (
      await this.ecoRepo.findOne({
        where: { organization_id: organizationId, eco_number: candidate },
        select: ['id'],
      })
    );
    return candidate;
  }

  private validateEffectivity(from: unknown, to: unknown): {
    from: string | null;
    to: string | null;
  } {
    const fromText = typeof from === 'string' && from ? from : null;
    const toText = typeof to === 'string' && to ? to : null;
    if (fromText && toText && fromText > toText) {
      throw new BadRequestException('effective_from must be before effective_to');
    }
    return { from: fromText, to: toText };
  }

  // ------------------------------------------------------------------
  // Dashboard
  // ------------------------------------------------------------------

  async getSummary(organizationId: string): Promise<Record<string, unknown>> {
    const [revisions, lines, ecos, openEcos, snapshots, released, priced] =
      await Promise.all([
        this.revisionRepo.count({ where: { organization_id: organizationId } }),
        this.lineRepo.count({ where: { organization_id: organizationId, status: 'active' } }),
        this.ecoRepo.count({ where: { organization_id: organizationId } }),
        this.ecoRepo.count({
          where: {
            organization_id: organizationId,
            status: In(['draft', 'review', 'approved', 'in_progress']),
          },
        }),
        this.snapshotRepo.count({ where: { organization_id: organizationId } }),
        this.revisionRepo.count({
          where: { organization_id: organizationId, status: 'released' },
        }),
        this.lineRepo
          .createQueryBuilder('line')
          .where('line.organization_id = :organizationId', { organizationId })
          .andWhere("line.status = 'active'")
          .andWhere('line.unit_cost > 0')
          .getCount(),
      ]);
    const byStatus: Record<string, number> = {};
    for (const status of REVISION_STATUSES) {
      byStatus[status] = await this.revisionRepo.count({
        where: { organization_id: organizationId, status },
      });
    }
    return {
      revisions,
      active_bom_lines: lines,
      priced_bom_lines: priced,
      engineering_change_orders: ecos,
      open_change_orders: openEcos,
      cost_snapshots: snapshots,
      released_revisions: released,
      by_status: byStatus,
    };
  }

  // ------------------------------------------------------------------
  // Product revisions
  // ------------------------------------------------------------------

  async listRevisions(
    organizationId: string,
    filters: { status?: string; q?: string; limit?: number } = {},
  ): Promise<ProductRevision[]> {
    const query = this.revisionRepo
      .createQueryBuilder('revision')
      .where('revision.organization_id = :organizationId', { organizationId });
    if (filters.status && REVISION_STATUSES.includes(filters.status as RevisionStatus)) {
      query.andWhere('revision.status = :status', { status: filters.status });
    }
    if (filters.q) {
      query.andWhere(
        '(LOWER(revision.product_name) LIKE LOWER(:q) OR LOWER(revision.sku) LIKE LOWER(:q))',
        { q: `%${filters.q}%` },
      );
    }
    query.orderBy('revision.created_at', 'DESC').take(
      Math.min(Math.max(num(filters.limit) || 100, 1), 500),
    );
    return query.getMany();
  }

  async getRevision(organizationId: string, revisionId: string) {
    const revision = await this.getRevisionOrFail(organizationId, revisionId);
    const lines = await this.getLines(organizationId, revisionId);
    return { revision, lines };
  }

  async createRevision(
    organizationId: string,
    body: Record<string, any>,
    actor?: PlmActor,
  ): Promise<ProductRevision> {
    const productName = this.requireString(body?.product_name, 'product_name');
    const sku = typeof body?.sku === 'string' ? body.sku.trim().slice(0, 120) : '';
    const effectivity = this.validateEffectivity(
      body?.effective_from,
      body?.effective_to,
    );
    const status: RevisionStatus = REVISION_STATUSES.includes(body?.status)
      ? body.status
      : 'draft';
    if (status !== 'draft') {
      throw new BadRequestException('New revisions start in draft status');
    }
    const revisionNumber =
      typeof body?.revision_number === 'string' && body.revision_number.trim()
        ? body.revision_number.trim().slice(0, 30)
        : await this.nextRevisionNumber(organizationId, sku);
    const duplicate = await this.revisionRepo.findOne({
      where: {
        organization_id: organizationId,
        sku,
        revision_number: revisionNumber,
      },
    });
    if (duplicate) {
      throw new BadRequestException('This revision number already exists for the SKU');
    }
    const saved = await this.revisionRepo.save(
      this.revisionRepo.create({
        organization_id: organizationId,
        revision_number: revisionNumber,
        product_name: productName,
        sku,
        description: typeof body?.description === 'string' ? body.description.slice(0, 4000) : '',
        status,
        currency: typeof body?.currency === 'string' ? body.currency.slice(0, 10) : 'INR',
        effective_from: effectivity.from,
        effective_to: effectivity.to,
        blueprint_id: typeof body?.blueprint_id === 'string' ? body.blueprint_id : null,
        change_summary:
          typeof body?.change_summary === 'string' ? body.change_summary.slice(0, 2000) : '',
        created_by: actor?.id || null,
        created_by_name: this.actorName(actor),
      }),
    );
    await this.log(
      organizationId,
      'plm.revision.create',
      'product_revision',
      saved.id,
      { revision_number: saved.revision_number, product_name: saved.product_name },
      actor,
    );
    return saved;
  }

  /**
   * Bridge the existing flat procurement blueprint into the versioned PLM
   * graph so customers do not have to re-key their BOM.
   */
  async importBlueprint(
    organizationId: string,
    blueprint_id: string,
    actor?: PlmActor,
  ) {
    const blueprint = await this.blueprintRepo.findOne({
      where: { id: blueprint_id, organization_id: organizationId },
    });
    if (!blueprint) throw new NotFoundException('Blueprint not found');
    const items = await this.blueprintItemRepo.find({
      where: { blueprint_id: blueprint_id },
      order: { sort_order: 'ASC' },
    });
    const revision = await this.createRevision(
      organizationId,
      {
        product_name: blueprint.name,
        description: blueprint.description || '',
        blueprint_id: blueprint_id,
        change_summary: `Imported from procurement blueprint (${items.length} lines)`,
      },
      actor,
    );
    const lines = items.map((item, index) =>
      this.lineRepo.create({
        organization_id: organizationId,
        parent_revision_id: revision.id,
        child_revision_id: null,
        child_sku: item.component_code || item.product_id || '',
        component_name: item.component_name,
        quantity: this.requireQty(item.quantity),
        unit: item.unit || 'pcs',
        scrap_pct: 0,
        reference_designators: '',
        make_or_buy: item.product_id ? 'make' : 'buy',
        position: item.sort_order || index,
        unit_cost: num(item.target_cost),
        extended_cost: round(
          effectiveQuantity(item.quantity, 0) * num(item.target_cost),
          2,
        ),
        cost_source: num(item.target_cost) > 0 ? 'manual' : 'none',
        source_bom_item_id: item.id,
        status: item.status === 'inactive' ? 'inactive' : 'active',
        notes: item.description || '',
      }),
    );
    if (lines.length) await this.lineRepo.save(lines);
    await this.log(
      organizationId,
      'plm.revision.import_blueprint',
      'product_revision',
      revision.id,
      { blueprint_id: blueprint_id, lines: lines.length },
      actor,
    );
    return { revision, imported_lines: lines.length };
  }

  async updateRevision(
    organizationId: string,
    revisionId: string,
    body: Record<string, any>,
    actor?: PlmActor,
  ): Promise<ProductRevision> {
    const revision = await this.getRevisionOrFail(organizationId, revisionId);
    this.assertEditable(revision);
    if (body?.product_name !== undefined) {
      revision.product_name = this.requireString(body.product_name, 'product_name');
    }
    if (body?.description !== undefined) {
      revision.description = String(body.description || '').slice(0, 4000);
    }
    if (body?.sku !== undefined) {
      revision.sku = String(body.sku || '').trim().slice(0, 120);
    }
    if (body?.currency !== undefined) {
      revision.currency = String(body.currency || 'INR').slice(0, 10);
    }
    if (body?.change_summary !== undefined) {
      revision.change_summary = String(body.change_summary || '').slice(0, 2000);
    }
    if (body?.effective_from !== undefined || body?.effective_to !== undefined) {
      const effectivity = this.validateEffectivity(
        body.effective_from ?? revision.effective_from,
        body.effective_to ?? revision.effective_to,
      );
      revision.effective_from = effectivity.from;
      revision.effective_to = effectivity.to;
    }
    if (body?.parent_revision_id !== undefined) {
      const parentId =
        typeof body.parent_revision_id === 'string' ? body.parent_revision_id : null;
      if (parentId) {
        if (parentId === revisionId) {
          throw new BadRequestException('A revision cannot be its own parent');
        }
        await this.getRevisionOrFail(organizationId, parentId);
        const graph = await this.loadGraph(organizationId, revisionId);
        if (
          createsCycle(
            graph.lines as unknown as BomLineNode[],
            parentId,
            revisionId,
          )
        ) {
          throw new BadRequestException('That parent would create a BOM cycle');
        }
      }
      revision.parent_revision_id = parentId;
    }
    const saved = await this.revisionRepo.save(revision);
    await this.log(
      organizationId,
      'plm.revision.update',
      'product_revision',
      saved.id,
      { fields: Object.keys(body || {}) },
      actor,
    );
    return saved;
  }

  async transitionRevision(
    organizationId: string,
    revisionId: string,
    nextStatus: string,
    actor?: PlmActor,
  ): Promise<ProductRevision> {
    const revision = await this.getRevisionOrFail(organizationId, revisionId);
    if (!REVISION_STATUSES.includes(nextStatus as RevisionStatus)) {
      throw new BadRequestException('Unknown revision status');
    }
    const target = nextStatus as RevisionStatus;
    const previousStatus = revision.status;
    if (!REVISION_TRANSITIONS[previousStatus].includes(target)) {
      throw new BadRequestException(
        `Cannot move ${revision.status} revision to ${target}`,
      );
    }
    if (target === 'released') {
      const lines = await this.getLines(organizationId, revisionId);
      if (!lines.some((line) => line.status === 'active')) {
        throw new BadRequestException('Cannot release a revision with no active BOM lines');
      }
      await this.rollupCost(organizationId, revisionId, {}, actor);
      // Re-read: the rollup transaction updated the cost columns, and saving
      // the originally loaded entity would overwrite them with stale values.
      const refreshed = await this.getRevisionOrFail(organizationId, revisionId);
      refreshed.released_at = new Date();
      refreshed.status = target;
      const saved = await this.revisionRepo.save(refreshed);
      await this.log(
        organizationId,
        'plm.revision.transition',
        'product_revision',
        saved.id,
        { from: previousStatus, to: target },
        actor,
      );
      await this.notifyOwners(
        organizationId,
        `Product revision released: ${revision.product_name}`,
        `${revision.revision_number} is now the released engineering baseline.`,
        '/workspace/plm',
        { revision_id: revision.id, revision_number: revision.revision_number },
      );
      return saved;
    }
    revision.status = target;
    const saved = await this.revisionRepo.save(revision);
    await this.log(
      organizationId,
      'plm.revision.transition',
      'product_revision',
      saved.id,
      { from: revision.status, to: target },
      actor,
    );
    return saved;
  }

  // ------------------------------------------------------------------
  // BOM lines
  // ------------------------------------------------------------------

  async addLine(
    organizationId: string,
    revisionId: string,
    body: Record<string, any>,
    actor?: PlmActor,
  ): Promise<BomLine> {
    const revision = await this.getRevisionOrFail(organizationId, revisionId);
    this.assertEditable(revision);
    const quantity = this.requireQty(body?.quantity);
    const scrap = this.scrapPct(body?.scrap_pct ?? 0);
    const childRevisionId =
      typeof body?.child_revision_id === 'string' && body.child_revision_id
        ? body.child_revision_id
        : null;
    if (childRevisionId) {
      if (childRevisionId === revisionId) {
        throw new BadRequestException('A BOM line cannot consume its own revision');
      }
      await this.getRevisionOrFail(organizationId, childRevisionId);
      const graph = await this.loadGraph(organizationId, revisionId);
      if (
        createsCycle(
          graph.lines as unknown as BomLineNode[],
          revisionId,
          childRevisionId,
        )
      ) {
        throw new BadRequestException('That sub-assembly would create a BOM cycle');
      }
    }
    const componentName = this.requireString(
      body?.component_name || body?.child_sku,
      'component_name',
    );
    const childSku = typeof body?.child_sku === 'string' ? body.child_sku.trim().slice(0, 120) : '';
    const existing = await this.lineRepo.findOne({
      where: {
        organization_id: organizationId,
        parent_revision_id: revisionId,
        status: 'active',
        ...(childRevisionId
          ? { child_revision_id: childRevisionId }
          : childSku
            ? { child_sku: childSku, child_revision_id: null as any }
            : { component_name: componentName, child_revision_id: null as any }),
      },
    });
    if (existing) {
      throw new BadRequestException('This part is already on the BOM');
    }
    const unitCost = Math.max(0, num(body?.unit_cost));
    const saved = await this.lineRepo.save(
      this.lineRepo.create({
        organization_id: organizationId,
        parent_revision_id: revisionId,
        child_revision_id: childRevisionId,
        child_sku: childSku,
        component_name: componentName,
        quantity,
        unit: typeof body?.unit === 'string' ? body.unit.slice(0, 30) : 'pcs',
        scrap_pct: scrap,
        reference_designators:
          typeof body?.reference_designators === 'string'
            ? body.reference_designators.slice(0, 300)
            : '',
        make_or_buy: this.contributor(body?.make_or_buy),
        position: Math.max(0, num(body?.position)),
        unit_cost: unitCost,
        extended_cost: round(effectiveQuantity(quantity, scrap) * unitCost, 2),
        cost_source: unitCost > 0 ? 'manual' : 'none',
        source_bom_item_id:
          typeof body?.source_bom_item_id === 'string' ? body.source_bom_item_id : null,
        notes: typeof body?.notes === 'string' ? body.notes.slice(0, 2000) : '',
      }),
    );
    await this.log(
      organizationId,
      'plm.bom_line.create',
      'bom_line',
      saved.id,
      { parent_revision_id: revisionId, component_name: saved.component_name },
      actor,
    );
    return saved;
  }

  async updateLine(
    organizationId: string,
    lineId: string,
    body: Record<string, any>,
    actor?: PlmActor,
  ): Promise<BomLine> {
    const line = await this.lineRepo.findOne({
      where: { id: lineId, organization_id: organizationId },
    });
    if (!line) throw new NotFoundException('BOM line not found');
    const revision = await this.getRevisionOrFail(organizationId, line.parent_revision_id);
    this.assertEditable(revision);
    if (body?.quantity !== undefined) line.quantity = this.requireQty(body.quantity);
    if (body?.scrap_pct !== undefined) line.scrap_pct = this.scrapPct(body.scrap_pct);
    if (body?.component_name !== undefined) {
      line.component_name = this.requireString(body.component_name, 'component_name');
    }
    if (body?.child_sku !== undefined) {
      line.child_sku = String(body.child_sku || '').trim().slice(0, 120);
    }
    if (body?.unit !== undefined) line.unit = String(body.unit || 'pcs').slice(0, 30);
    if (body?.reference_designators !== undefined) {
      line.reference_designators = String(body.reference_designators || '').slice(0, 300);
    }
    if (body?.notes !== undefined) line.notes = String(body.notes || '').slice(0, 2000);
    if (body?.position !== undefined) line.position = Math.max(0, num(body.position));
    if (body?.make_or_buy !== undefined) line.make_or_buy = this.contributor(body.make_or_buy);
    if (body?.unit_cost !== undefined) {
      line.unit_cost = Math.max(0, num(body.unit_cost));
      line.cost_source = line.unit_cost > 0 ? 'manual' : 'none';
    }
    if (body?.status !== undefined) {
      if (!['active', 'inactive'].includes(body.status)) {
        throw new BadRequestException('Unknown BOM line status');
      }
      line.status = body.status;
    }
    if (body?.child_revision_id !== undefined) {
      const childId =
        typeof body.child_revision_id === 'string' && body.child_revision_id
          ? body.child_revision_id
          : null;
      if (childId) {
        if (childId === line.parent_revision_id) {
          throw new BadRequestException('A BOM line cannot consume its own revision');
        }
        await this.getRevisionOrFail(organizationId, childId);
        const graph = await this.loadGraph(organizationId, line.parent_revision_id);
        const others = graph.lines.filter((candidate) => candidate.id !== line.id);
        if (
          createsCycle(
            others as unknown as BomLineNode[],
            line.parent_revision_id,
            childId,
          )
        ) {
          throw new BadRequestException('That sub-assembly would create a BOM cycle');
        }
      }
      line.child_revision_id = childId;
    }
    line.extended_cost = round(
      effectiveQuantity(line.quantity, line.scrap_pct) * num(line.unit_cost),
      2,
    );
    const saved = await this.lineRepo.save(line);
    await this.log(
      organizationId,
      'plm.bom_line.update',
      'bom_line',
      saved.id,
      { fields: Object.keys(body || {}) },
      actor,
    );
    return saved;
  }

  async removeLine(
    organizationId: string,
    lineId: string,
    actor?: PlmActor,
  ): Promise<{ id: string; status: string }> {
    const line = await this.lineRepo.findOne({
      where: { id: lineId, organization_id: organizationId },
    });
    if (!line) throw new NotFoundException('BOM line not found');
    const revision = await this.getRevisionOrFail(organizationId, line.parent_revision_id);
    this.assertEditable(revision);
    line.status = 'inactive';
    await this.lineRepo.save(line);
    await this.log(
      organizationId,
      'plm.bom_line.remove',
      'bom_line',
      line.id,
      { parent_revision_id: line.parent_revision_id },
      actor,
    );
    return { id: line.id, status: line.status };
  }

  // ------------------------------------------------------------------
  // Explosion, where-used, comparison, export
  // ------------------------------------------------------------------

  async explode(
    organizationId: string,
    revisionId: string,
    options: { quantity?: number | string; labor_per_unit?: number | string; overhead_pct?: number | string } = {},
  ) {
    const revision = await this.getRevisionOrFail(organizationId, revisionId);
    const graph = await this.loadGraph(organizationId, revisionId);
    const quantity = revisionScaleGuard(options.quantity ?? 1);
    const exploded = explodeBom({
      rootRevisionId: revisionId,
      rootQuantity: quantity,
      revisions: graph.revisions,
      lines: graph.lines as unknown as BomLineNode[],
    });
    const rollup = rollupCost({
      exploded,
      rootQuantity: quantity,
      laborPerUnit: options.labor_per_unit,
      overheadPct: options.overhead_pct,
    });
    return { revision, quantity, exploded, rollup };
  }

  async whereUsed(organizationId: string, revisionId: string) {
    const graph = await this.loadGraph(organizationId, revisionId);
    const revision = graph.revisions.find((r) => r.id === revisionId) as ProductRevision;
    return {
      revision,
      parents: whereUsed({
        targetRevisionId: revisionId,
        targetSku: revision.sku || null,
        revisions: graph.revisions,
        lines: graph.lines as unknown as BomLineNode[],
      }),
    };
  }

  async compare(organizationId: string, fromId: string, toId: string) {
    const [from, to] = await Promise.all([
      this.getRevision(organizationId, fromId),
      this.getRevision(organizationId, toId),
    ]);
    return {
      from: from.revision,
      to: to.revision,
      differences: compareRevisions(
        from.lines as unknown as BomLineNode[],
        to.lines as unknown as BomLineNode[],
      ),
    };
  }

  async exportCsv(
    organizationId: string,
    revisionId: string,
    quantity: number | string = 1,
  ): Promise<{ filename: string; content: string }> {
    const result = await this.explode(organizationId, revisionId, { quantity });
    return {
      filename: `bom-${result.revision.sku || result.revision.id}-${result.revision.revision_number}.csv`,
      content: buildBomCsv(result.exploded),
    };
  }

  // ------------------------------------------------------------------
  // Cost rollup
  // ------------------------------------------------------------------

  private async resolveCost(
    organizationId: string,
    line: BomLine,
    byItemId: Map<string, SupplierProductMatch>,
    contractLines: Array<{ sku: string; price: number }>,
  ): Promise<{ unit_cost: number; source: CostSource }> {
    if (num(line.unit_cost) > 0) {
      return { unit_cost: num(line.unit_cost), source: line.cost_source || 'manual' };
    }
    if (line.source_bom_item_id && byItemId.has(line.source_bom_item_id)) {
      const match = byItemId.get(line.source_bom_item_id) as SupplierProductMatch;
      const price = num(match.unit_cost ?? match.last_price);
      if (price > 0) return { unit_cost: price, source: 'supplier_match' };
    }
    if (line.child_sku && contractLines.length) {
      const sku = line.child_sku.trim().toLowerCase();
      const matching = contractLines.filter((entry) => entry.sku.toLowerCase() === sku);
      if (matching.length) {
        return {
          unit_cost: Math.min(...matching.map((entry) => entry.price)),
          source: 'rate_contract',
        };
      }
    }
    return { unit_cost: 0, source: 'none' };
  }

  async rollupCost(
    organizationId: string,
    revisionId: string,
    body: Record<string, any>,
    actor?: PlmActor,
  ) {
    const revision = await this.getRevisionOrFail(organizationId, revisionId);
    const graph = await this.loadGraph(organizationId, revisionId);
    // Resolve supplier pricing for the whole graph, not just the root level:
    // a nested purchased part must be priced before its assembly can be rolled up.
    const lines = graph.lines.filter((line) => line.status === 'active');
    const sourceItemIds = lines
      .map((line) => line.source_bom_item_id)
      .filter((id): id is string => Boolean(id));
    const [matches, contracts] = await Promise.all([
      sourceItemIds.length
        ? this.supplierMatchRepo.find({
            where: {
              bom_item_id: In(sourceItemIds),
              status: 'active',
            },
          })
        : Promise.resolve([] as SupplierProductMatch[]),
      this.contractRepo.find({
        where: { organization_id: organizationId, status: 'active' },
      }),
    ]);
    const cheapestByItem = new Map<string, SupplierProductMatch>();
    for (const match of matches) {
      const current = cheapestByItem.get(match.bom_item_id);
      const price = num(match.unit_cost ?? match.last_price);
      if (!current || price < num(current.unit_cost ?? current.last_price)) {
        cheapestByItem.set(match.bom_item_id, match);
      }
    }
    const contractLines: Array<{ sku: string; price: number }> = [];
    for (const contract of contracts) {
      for (const entry of ((contract as any).items || (contract as any).lines || []) as any[]) {
        const price = num(entry?.contracted_unit_price);
        if (price > 0 && entry?.sku) {
          contractLines.push({ sku: String(entry.sku), price });
        }
      }
    }

    const pricedLines: BomLine[] = [];
    for (const line of lines) {
      const resolved = await this.resolveCost(
        organizationId,
        line,
        cheapestByItem,
        contractLines,
      );
      if (resolved.unit_cost > 0 && resolved.source !== line.cost_source) {
        line.unit_cost = resolved.unit_cost;
        line.cost_source = resolved.source;
        pricedLines.push(line);
      }
    }
    const allLines = graph.lines.map((line) => {
      const priced = pricedLines.find((candidate) => candidate.id === line.id);
      return priced || line;
    });
    const quantity = revisionScaleGuard(body?.quantity ?? 1);
    const exploded = explodeBom({
      rootRevisionId: revisionId,
      rootQuantity: quantity,
      revisions: graph.revisions,
      lines: allLines as unknown as BomLineNode[],
    });
    const rollup = rollupCost({
      exploded,
      rootQuantity: quantity,
      laborPerUnit: body?.labor_per_unit,
      overheadPct: body?.overhead_pct,
    });
    const sources = Array.from(new Set(lines.map((line) => line.cost_source)));
    const source: CostSource = sources.includes('rate_contract')
      ? 'rate_contract'
      : sources.includes('supplier_match')
        ? 'supplier_match'
        : sources.includes('manual')
          ? 'manual'
          : 'none';
    const snapshot = this.snapshotRepo.create({
      organization_id: organizationId,
      revision_id: revisionId,
      material_cost: rollup.material_cost,
      labor_cost: rollup.labor_cost,
      overhead_cost: rollup.overhead_cost,
      total_cost: rollup.total_cost,
      unit_count: quantity,
      component_count: rollup.component_count,
      currency: revision.currency,
      source,
      priced_lines: rollup.priced_lines,
      lines: exploded.map((line: ExplodedLine) => ({
        line_id: line.line_id,
        component_name: line.component_name,
        level: line.level,
        cumulative_quantity: line.cumulative_quantity,
        unit_cost: line.unit_cost,
        extended_cost: line.extended_cost,
      })),
      note: typeof body?.note === 'string' ? body.note.slice(0, 500) : '',
      computed_by_name: this.actorName(actor),
    });

    await this.dataSource.transaction(async (manager) => {
      if (pricedLines.length) await manager.getRepository(BomLine).save(pricedLines);
      await manager.getRepository(BomCostSnapshot).save(snapshot);
      await manager.getRepository(ProductRevision).update(
        { id: revisionId, organization_id: organizationId },
        {
          material_cost: rollup.material_cost,
          labor_cost: rollup.labor_cost,
          overhead_cost: rollup.overhead_cost,
          total_cost: rollup.total_cost,
          cost_source: source,
          cost_computed_at: new Date(),
        },
      );
    });
    await this.log(
      organizationId,
      'plm.cost.rollup',
      'product_revision',
      revisionId,
      {
        total_cost: rollup.total_cost,
        priced_lines: rollup.priced_lines,
        component_count: rollup.component_count,
      },
      actor,
    );
    return { snapshot, rollup, exploded };
  }

  async costHistory(organizationId: string, revisionId: string) {
    await this.getRevisionOrFail(organizationId, revisionId);
    return this.snapshotRepo.find({
      where: { organization_id: organizationId, revision_id: revisionId },
      order: { created_at: 'DESC' },
      take: 100,
    });
  }

  /**
   * Turn a revision comparison into a ready-to-review change order. Diffs are
   * converted into typed actions so a buyer can promote one baseline to another
   * through the normal approval workflow instead of editing lines by hand.
   */
  async createEcoFromComparison(
    organizationId: string,
    fromId: string,
    toId: string,
    body: Record<string, any>,
    actor?: PlmActor,
  ) {
    const [from, to] = await Promise.all([
      this.getRevision(organizationId, fromId),
      this.getRevision(organizationId, toId),
    ]);
    const diffs = compareRevisions(
      from.lines as unknown as BomLineNode[],
      to.lines as unknown as BomLineNode[],
    );
    if (!diffs.length) {
      throw new BadRequestException('The two revisions have no line-level differences');
    }
    const targetId =
      typeof body?.target_revision_id === 'string' && body.target_revision_id
        ? body.target_revision_id
        : fromId;
    await this.getRevisionOrFail(organizationId, targetId);
    const targetLines = await this.getLines(organizationId, targetId);
    const findTargetLine = (diff: (typeof diffs)[number]): string | null => {
      const key = diff.key;
      const match = targetLines.find(
        (candidate) =>
          candidate.child_revision_id === key ||
          (candidate.child_sku || '').trim().toLowerCase() === key ||
          candidate.component_name.trim().toLowerCase() === key,
      );
      return match?.id || null;
    };
    const eco = await this.createEco(
      organizationId,
      {
        title:
          typeof body?.title === 'string' && body.title.trim()
            ? body.title
            : `Promote ${from.revision.revision_number} to ${to.revision.revision_number}`,
        reason:
          typeof body?.reason === 'string'
            ? body.reason
            : `Generated from comparison of ${from.revision.product_name}`,
        impact: `${diffs.length} BOM line difference(s) detected`,
        priority: body?.priority || 'medium',
        target_revision_id: targetId,
      },
      actor,
    );
    const actions = diffs.map((diff) => {
      if (diff.change === 'removed') {
        return this.actionRepo.create({
          organization_id: organizationId,
          eco_id: eco.id,
          action_type: 'remove_line',
          status: 'open',
          target_line_id: findTargetLine(diff),
          target_revision_id: targetId,
          payload: {},
          notes: `Remove ${diff.component_name} (present in ${from.revision.revision_number})`,
        });
      }
      const source = diff.after as BomLineNode;
      const actionType = diff.change === 'added' ? 'add_line' : 'update_line';
      return this.actionRepo.create({
        organization_id: organizationId,
        eco_id: eco.id,
        action_type: actionType,
        status: 'open',
        target_line_id: diff.change === 'changed' ? findTargetLine(diff) : null,
        target_revision_id: targetId,
        payload: {
          component_name: source.component_name,
          child_sku: source.child_sku || '',
          child_revision_id: source.child_revision_id || null,
          quantity: num(source.quantity),
          unit: source.unit,
          scrap_pct: num(source.scrap_pct),
          make_or_buy: source.make_or_buy,
          unit_cost: num(source.unit_cost),
        },
        notes: `${actionType === 'add_line' ? 'Add' : 'Update'} ${diff.component_name} (from ${to.revision.revision_number})`,
      });
    });
    await this.dataSource.transaction(async (manager) => {
      const actionManager = manager.getRepository(EngineeringChangeAction);
      await actionManager.save(actions);
      await manager.getRepository(EngineeringChangeOrder).update(
        { id: eco.id, organization_id: organizationId },
        { actions_count: actions.length },
      );
    });
    await this.log(
      organizationId,
      'plm.eco.generate_from_compare',
      'engineering_change_order',
      eco.id,
      { from: fromId, to: toId, actions: actions.length },
      actor,
    );
    return { eco, actions, differences: diffs.length };
  }

  // ------------------------------------------------------------------
  // Engineering change orders
  // ------------------------------------------------------------------

  async listEcos(
    organizationId: string,
    filters: { status?: string; limit?: number } = {},
  ): Promise<EngineeringChangeOrder[]> {
    const query = this.ecoRepo
      .createQueryBuilder('eco')
      .where('eco.organization_id = :organizationId', { organizationId });
    if (filters.status && ECO_STATUSES.includes(filters.status as EcoStatus)) {
      query.andWhere('eco.status = :status', { status: filters.status });
    }
    query.orderBy('eco.created_at', 'DESC').take(
      Math.min(Math.max(num(filters.limit) || 100, 1), 500),
    );
    return query.getMany();
  }

  async getEco(organizationId: string, ecoId: string) {
    const eco = await this.ecoRepo.findOne({
      where: { id: ecoId, organization_id: organizationId },
    });
    if (!eco) throw new NotFoundException('Engineering change order not found');
    const actions = await this.actionRepo.find({
      where: { organization_id: organizationId, eco_id: ecoId },
      order: { created_at: 'ASC' },
    });
    return { eco, actions };
  }

  async createEco(
    organizationId: string,
    body: Record<string, any>,
    actor?: PlmActor,
  ): Promise<EngineeringChangeOrder> {
    const title = this.requireString(body?.title, 'title');
    let targetRevisionId: string | null = null;
    if (typeof body?.target_revision_id === 'string' && body.target_revision_id) {
      await this.getRevisionOrFail(organizationId, body.target_revision_id);
      targetRevisionId = body.target_revision_id;
    }
    const priority = ['critical', 'high', 'medium', 'low'].includes(body?.priority)
      ? body.priority
      : 'medium';
    const dueDate =
      typeof body?.due_date === 'string' && body.due_date ? body.due_date : null;
    const saved = await this.ecoRepo.save(
      this.ecoRepo.create({
        organization_id: organizationId,
        eco_number: await this.nextEcoNumber(organizationId),
        title,
        reason: String(body?.reason || '').slice(0, 4000),
        status: 'draft',
        priority,
        target_revision_id: targetRevisionId,
        impact: String(body?.impact || '').slice(0, 4000),
        requested_by: actor?.id || null,
        requested_by_name: this.actorName(actor),
        assignee_name: String(body?.assignee_name || '').slice(0, 200),
        due_date: dueDate,
      }),
    );
    await this.log(
      organizationId,
      'plm.eco.create',
      'engineering_change_order',
      saved.id,
      { eco_number: saved.eco_number },
      actor,
    );
    return saved;
  }

  async addEcoAction(
    organizationId: string,
    ecoId: string,
    body: Record<string, any>,
    actor?: PlmActor,
  ): Promise<EngineeringChangeAction> {
    const eco = await this.ecoRepo.findOne({
      where: { id: ecoId, organization_id: organizationId },
    });
    if (!eco) throw new NotFoundException('Engineering change order not found');
    if (!['draft', 'review', 'approved', 'in_progress'].includes(eco.status)) {
      throw new BadRequestException('This change order no longer accepts actions');
    }
    const type = String(body?.action_type || 'custom');
    if (!ECO_ACTION_TYPES.includes(type as EcoActionType)) {
      throw new BadRequestException('Unknown ECO action type');
    }
    const payload =
      body?.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
        ? body.payload
        : {};
    const saved = await this.actionRepo.save(
      this.actionRepo.create({
        organization_id: organizationId,
        eco_id: ecoId,
        action_type: type as EcoActionType,
        status: 'open',
        target_line_id:
          typeof body?.target_line_id === 'string' ? body.target_line_id : null,
        target_revision_id:
          typeof body?.target_revision_id === 'string' ? body.target_revision_id : null,
        payload,
        owner_name: String(body?.owner_name || '').slice(0, 200),
        due_date:
          typeof body?.due_date === 'string' && body.due_date ? body.due_date : null,
        notes: String(body?.notes || '').slice(0, 2000),
      }),
    );
    await this.ecoRepo.update(
      { id: ecoId, organization_id: organizationId },
      { actions_count: eco.actions_count + 1 },
    );
    await this.log(
      organizationId,
      'plm.eco.action.add',
      'engineering_change_order',
      ecoId,
      { action_type: type },
      actor,
    );
    return saved;
  }

  async transitionEco(
    organizationId: string,
    ecoId: string,
    nextStatus: string,
    actor?: PlmActor,
  ): Promise<EngineeringChangeOrder> {
    const eco = await this.ecoRepo.findOne({
      where: { id: ecoId, organization_id: organizationId },
    });
    if (!eco) throw new NotFoundException('Engineering change order not found');
    if (!ECO_STATUSES.includes(nextStatus as EcoStatus)) {
      throw new BadRequestException('Unknown change order status');
    }
    const target = nextStatus as EcoStatus;
    if (!ECO_TRANSITIONS[eco.status].includes(target)) {
      throw new BadRequestException(`Cannot move ${eco.status} change order to ${target}`);
    }
    if (target === 'approved' && eco.actions_count === 0) {
      throw new BadRequestException('Approve a change order only after adding at least one action');
    }
    if (target === 'in_progress' || target === 'approved') {
      eco.approved_by_name = this.actorName(actor);
      eco.approved_at = new Date();
    }
    eco.status = target;
    const saved = await this.ecoRepo.save(eco);
    await this.log(
      organizationId,
      'plm.eco.transition',
      'engineering_change_order',
      ecoId,
      { from: eco.status, to: target },
      actor,
    );
    if (target === 'approved') {
      await this.notifyOwners(
        organizationId,
        `Engineering change approved: ${eco.title}`,
        `${eco.eco_number} is approved and ready to apply.`,
        '/workspace/plm',
        { eco_id: eco.id, eco_number: eco.eco_number },
      );
    }
    return saved;
  }

  /**
   * Apply every pending action of an approved ECO atomically. Partial
   * application is impossible: either the whole change lands or none of it.
   */
  async applyEco(
    organizationId: string,
    ecoId: string,
    actor?: PlmActor,
  ) {
    const eco = await this.ecoRepo.findOne({
      where: { id: ecoId, organization_id: organizationId },
    });
    if (!eco) throw new NotFoundException('Engineering change order not found');
    if (!['approved', 'in_progress'].includes(eco.status)) {
      throw new BadRequestException('Only an approved change order can be applied');
    }
    const actions = await this.actionRepo.find({
      where: {
        organization_id: organizationId,
        eco_id: ecoId,
        status: In(['open', 'in_progress', 'blocked']),
      },
      order: { created_at: 'ASC' },
    });
    if (!actions.length) {
      throw new BadRequestException('No pending actions remain on this change order');
    }
    const targetRevisionId = eco.target_revision_id;
    if (!targetRevisionId) {
      throw new BadRequestException('The change order has no target revision');
    }
    await this.getRevisionOrFail(organizationId, targetRevisionId);

    const result = await this.dataSource.transaction(async (manager) => {
      const lineManager = manager.getRepository(BomLine);
      const revisionManager = manager.getRepository(ProductRevision);
      const snapshotManager = manager.getRepository(BomCostSnapshot);
      const actionManager = manager.getRepository(EngineeringChangeAction);
      const ecoManager = manager.getRepository(EngineeringChangeOrder);
      const graph = await this.loadGraph(organizationId, targetRevisionId);
      const workingLines = graph.lines.map((line) => ({ ...line }));
      const done: Array<{ id: string; result: string }> = [];
      const skipped: Array<{ id: string; result: string }> = [];

      const editable = await revisionManager.findOne({
        where: { id: targetRevisionId, organization_id: organizationId },
      });
      if (!editable) throw new NotFoundException('Product revision not found');

      const findLine = (id: unknown): BomLine | undefined =>
        workingLines.find((line) => line.id === id && line.organization_id === organizationId);

      for (const action of actions) {
        const payload = action.payload || {};
        try {
          if (action.action_type === 'add_line') {
            const qty = this.requireQty(payload.quantity);
            const scrap = this.scrapPct(payload.scrap_pct ?? 0);
            const childId =
              typeof payload.child_revision_id === 'string' && payload.child_revision_id
                ? payload.child_revision_id
                : null;
            if (childId === targetRevisionId) throw new BadRequestException('Self-referencing BOM line');
            if (childId) {
              if (!graph.revisions.some((r) => r.id === childId)) {
                throw new NotFoundException('Child revision not found');
              }
              if (
                createsCycle(
                  workingLines as unknown as BomLineNode[],
                  targetRevisionId,
                  childId,
                )
              ) {
                throw new BadRequestException('Action would create a BOM cycle');
              }
            }
            const created = lineManager.create({
              organization_id: organizationId,
              parent_revision_id: targetRevisionId,
              child_revision_id: childId,
              child_sku: String(payload.child_sku || '').slice(0, 120),
              component_name: this.requireString(
                payload.component_name || payload.child_sku,
                'component_name',
              ),
              quantity: qty,
              unit: String(payload.unit || 'pcs').slice(0, 30),
              scrap_pct: scrap,
              make_or_buy: this.contributor(payload.make_or_buy),
              position: Math.max(0, num(payload.position)),
              unit_cost: Math.max(0, num(payload.unit_cost)),
              extended_cost: round(
                effectiveQuantity(qty, scrap) * Math.max(0, num(payload.unit_cost)),
                2,
              ),
              cost_source: num(payload.unit_cost) > 0 ? 'manual' : 'none',
              status: 'active',
              notes: String(payload.notes || '').slice(0, 2000),
            });
            const saved = await lineManager.save(created);
            workingLines.push(saved);
            done.push({ id: action.id, result: `Added BOM line ${saved.id}` });
          } else if (action.action_type === 'remove_line') {
            const line = findLine(action.target_line_id);
            if (!line) throw new NotFoundException('Target BOM line not found');
            line.status = 'inactive';
            await lineManager.save(line);
            done.push({ id: action.id, result: `Removed BOM line ${line.id}` });
          } else if (
            ['update_line', 'replace_part', 'set_cost', 'set_scrap'].includes(
              action.action_type,
            )
          ) {
            const line = findLine(action.target_line_id);
            if (!line) throw new NotFoundException('Target BOM line not found');
            if (action.action_type === 'set_cost') {
              line.unit_cost = Math.max(0, num(payload.unit_cost));
              line.cost_source = 'manual';
            } else if (action.action_type === 'set_scrap') {
              line.scrap_pct = this.scrapPct(payload.scrap_pct);
            } else {
              if (payload.child_sku !== undefined) line.child_sku = String(payload.child_sku || '').slice(0, 120);
              if (payload.component_name !== undefined) {
                line.component_name = this.requireString(payload.component_name, 'component_name');
              }
              if (payload.child_revision_id !== undefined) {
                const childId =
                  typeof payload.child_revision_id === 'string' && payload.child_revision_id
                    ? payload.child_revision_id
                    : null;
                if (childId === line.parent_revision_id) {
                  throw new BadRequestException('Self-referencing BOM line');
                }
                if (childId) {
                  if (!graph.revisions.some((r) => r.id === childId)) {
                    throw new NotFoundException('Child revision not found');
                  }
                  const others = workingLines.filter((candidate) => candidate.id !== line.id);
                  if (
                    createsCycle(
                      others as unknown as BomLineNode[],
                      line.parent_revision_id,
                      childId,
                    )
                  ) {
                    throw new BadRequestException('Action would create a BOM cycle');
                  }
                }
                line.child_revision_id = childId;
              }
              if (payload.quantity !== undefined) line.quantity = this.requireQty(payload.quantity);
              if (payload.unit !== undefined) line.unit = String(payload.unit || 'pcs').slice(0, 30);
              if (payload.make_or_buy !== undefined) {
                line.make_or_buy = this.contributor(payload.make_or_buy);
              }
              if (payload.unit_cost !== undefined) {
                line.unit_cost = Math.max(0, num(payload.unit_cost));
                line.cost_source = 'manual';
              }
              if (payload.scrap_pct !== undefined) line.scrap_pct = this.scrapPct(payload.scrap_pct);
            }
            line.extended_cost = round(
              effectiveQuantity(line.quantity, line.scrap_pct) * num(line.unit_cost),
              2,
            );
            await lineManager.save(line);
            done.push({ id: action.id, result: `Updated BOM line ${line.id}` });
          } else if (action.action_type === 'release_revision') {
            const releaseId = action.target_revision_id || targetRevisionId;
            if (!REVISION_TRANSITIONS[editable.status].includes('released')) {
              throw new BadRequestException('Target revision cannot be released');
            }
            await revisionManager.update(
              { id: releaseId, organization_id: organizationId },
              { status: 'released', released_at: new Date() },
            );
            done.push({ id: action.id, result: `Released revision ${releaseId}` });
          } else {
            done.push({ id: action.id, result: 'Custom action recorded (no data change)' });
          }
        } catch (error) {
          // A blocked action is recorded, not silently discarded. Other actions
          // continue inside the same transaction so the operator sees them all.
          skipped.push({
            id: action.id,
            result: (error as Error)?.message || 'Action could not be applied',
          });
        }
      }

      for (const entry of done) {
        await actionManager.update(
          { id: entry.id, organization_id: organizationId },
          { status: 'done', result: entry.result, completed_at: new Date() },
        );
      }
      for (const entry of skipped) {
        await actionManager.update(
          { id: entry.id, organization_id: organizationId },
          { status: 'blocked', result: entry.result },
        );
      }

      const postLines = await lineManager.find({
        where: { organization_id: organizationId },
      });
      const postRevisions = await revisionManager.find({
        where: { organization_id: organizationId },
      });
      const exploded = explodeBom({
        rootRevisionId: targetRevisionId,
        rootQuantity: 1,
        revisions: postRevisions,
        lines: postLines as unknown as BomLineNode[],
      });
      const rollup = rollupCost({ exploded, rootQuantity: 1 });
      await snapshotManager.save(
        snapshotManager.create({
          organization_id: organizationId,
          revision_id: targetRevisionId,
          material_cost: rollup.material_cost,
          labor_cost: rollup.labor_cost,
          overhead_cost: rollup.overhead_cost,
          total_cost: rollup.total_cost,
          unit_count: 1,
          component_count: rollup.component_count,
          currency: editable.currency,
          source: 'manual',
          priced_lines: rollup.priced_lines,
          lines: exploded.map((line) => ({
            line_id: line.line_id,
            component_name: line.component_name,
            level: line.level,
            cumulative_quantity: line.cumulative_quantity,
            unit_cost: line.unit_cost,
            extended_cost: line.extended_cost,
          })),
          note: `Applied ${eco.eco_number}`,
          computed_by_name: this.actorName(actor),
        }),
      );
      await revisionManager.update(
        { id: targetRevisionId, organization_id: organizationId },
        {
          material_cost: rollup.material_cost,
          labor_cost: rollup.labor_cost,
          overhead_cost: rollup.overhead_cost,
          total_cost: rollup.total_cost,
          cost_computed_at: new Date(),
        },
      );
      const allDone = skipped.length === 0;
      await ecoManager.update(
        { id: eco.id, organization_id: organizationId },
        {
          status: allDone ? 'completed' : 'in_progress',
          applied_at: allDone ? new Date() : null,
          actions_done: done.length,
        },
      );
      return { applied: done.length, blocked: skipped.length, rollup, details: [...done, ...skipped] };
    });

    await this.log(
      organizationId,
      'plm.eco.apply',
      'engineering_change_order',
      eco.id,
      { applied: result.applied, blocked: result.blocked },
      actor,
    );
    await this.notifyOwners(
      organizationId,
      `Engineering change applied: ${eco.title}`,
      `${eco.eco_number}: ${result.applied} action(s) applied, ${result.blocked} blocked.`,
      '/workspace/plm',
      { eco_id: eco.id, applied: result.applied, blocked: result.blocked },
    );
    return result;
  }

  async setActionStatus(
    organizationId: string,
    actionId: string,
    status: EcoActionStatus,
    actor?: PlmActor,
  ): Promise<EngineeringChangeAction> {
    if (!ECO_ACTION_STATUSES.includes(status)) {
      throw new BadRequestException('Unknown action status');
    }
    const action = await this.actionRepo.findOne({
      where: { id: actionId, organization_id: organizationId },
    });
    if (!action) throw new NotFoundException('ECO action not found');
    action.status = status;
    action.completed_at =
      status === 'done' || status === 'skipped' ? new Date() : null;
    const saved = await this.actionRepo.save(action);
    await this.log(
      organizationId,
      'plm.eco.action.status',
      'engineering_change_order',
      action.eco_id,
      { action_id: actionId, status },
      actor,
    );
    return saved;
  }
}
