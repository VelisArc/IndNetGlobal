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
  AmlCustomer,
  SarReport,
  ScreeningCase,
  ScreeningHit,
  SanctionsEntry,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  customerRiskScore,
  matchStatus,
  nameSimilarity,
  riskRatingFromScore,
  round2,
} from './aml-math.util';

export interface AmlActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;
const MATCH_THRESHOLD = 0.85;

/** Customer due diligence, watchlist screening and suspicious activity reports. */
@Injectable()
export class AmlService {
  private readonly logger = new Logger(AmlService.name);

  constructor(
    @InjectRepository(AmlCustomer)
    private readonly customers: Repository<AmlCustomer>,
    @InjectRepository(SanctionsEntry)
    private readonly entries: Repository<SanctionsEntry>,
    @InjectRepository(ScreeningCase)
    private readonly cases: Repository<ScreeningCase>,
    @InjectRepository(ScreeningHit)
    private readonly hits: Repository<ScreeningHit>,
    @InjectRepository(SarReport)
    private readonly sars: Repository<SarReport>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): AmlActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: AmlActor,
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
      this.logger.warn(`AML audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`AML event ${topic} failed: ${String(error)}`);
    }
  }

  private async customerOrThrow(organizationId: string, id: string) {
    const customer = await this.customers.findOne({ where: { id, organizationId } });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  // ----- Customer due diligence -----

  async upsertCustomer(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const ref = String(input.customer_ref || '').trim();
    const legalName = String(input.legal_name || '').trim();
    if (!ref || !legalName) {
      throw new BadRequestException('customer_ref and legal_name are required');
    }
    const score = customerRiskScore({
      country_risk: Number(input.country_risk) || 0,
      product_risk: Number(input.product_risk) || 0,
      volume_risk: Number(input.volume_risk) || 0,
      pep: Boolean(input.pep),
      adverse_media: Boolean(input.adverse_media),
    });
    const rating = riskRatingFromScore(score);
    const existing = await this.customers.findOne({ where: { organizationId, customerRef: ref } });
    if (existing) {
      existing.legalName = legalName;
      existing.country = String(input.country || existing.country || 'Unknown');
      existing.customerType = String(input.customer_type || existing.customerType || 'business');
      existing.countryRisk = Number(input.country_risk) || 0;
      existing.productRisk = Number(input.product_risk) || 0;
      existing.volumeRisk = Number(input.volume_risk) || 0;
      existing.pep = Boolean(input.pep);
      existing.adverseMedia = Boolean(input.adverse_media);
      existing.riskScore = score;
      existing.riskRating = rating as any;
      if (input.notes !== undefined) existing.notes = input.notes || null;
      const saved = await this.customers.save(existing);
      await this.log(actor, 'aml.customer.updated', 'aml_customer', saved.id, { ref, rating });
      await this.emit(organizationId, 'aml.customer.updated', { customer_id: saved.id, rating });
      return saved;
    }
    const customer = this.customers.create({
      organizationId,
      customerRef: ref,
      legalName,
      country: String(input.country || 'Unknown'),
      customerType: String(input.customer_type || 'business'),
      countryRisk: Number(input.country_risk) || 0,
      productRisk: Number(input.product_risk) || 0,
      volumeRisk: Number(input.volume_risk) || 0,
      pep: Boolean(input.pep),
      adverseMedia: Boolean(input.adverse_media),
      riskScore: score,
      riskRating: rating as any,
      notes: input.notes || null,
    });
    const saved = await this.customers.save(customer);
    await this.log(actor, 'aml.customer.created', 'aml_customer', saved.id, { ref, rating });
    await this.emit(organizationId, 'aml.customer.created', { customer_id: saved.id, rating });
    return saved;
  }

  async listCustomers(
    organizationId: string,
    filters: { riskRating?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.customers
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (filters.riskRating && filters.riskRating !== 'all') {
      qb.andWhere('c.risk_rating = :riskRating', { riskRating: filters.riskRating });
    }
    const [items, total] = await qb
      .orderBy('c.risk_score', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  // ----- Watchlist management -----

  async addSanctionsEntry(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const listName = String(input.list_name || '').trim();
    const entityName = String(input.entity_name || '').trim();
    if (!listName || !entityName) {
      throw new BadRequestException('list_name and entity_name are required');
    }
    const entry = this.entries.create({
      organizationId,
      listName,
      entityName,
      entityType: String(input.entity_type || 'entity'),
      country: String(input.country || 'Unknown'),
      active: true,
    });
    const saved = await this.entries.save(entry);
    await this.log(actor, 'aml.watchlist.added', 'aml_sanctions_entry', saved.id, { listName });
    return saved;
  }

  async listSanctionsEntries(organizationId: string, activeOnly = false) {
    const qb = this.entries
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (activeOnly) qb.andWhere('e.active = :active', { active: true });
    return qb.orderBy('e.entity_name', 'ASC').take(MAX_ROWS).getMany();
  }

  async toggleSanctionsEntry(userId: string, organizationId: string, id: string, active: boolean) {
    const actor = this.actor(userId, organizationId);
    const entry = await this.entries.findOne({ where: { id, organizationId } });
    if (!entry) throw new NotFoundException('Sanctions entry not found');
    entry.active = Boolean(active);
    const saved = await this.entries.save(entry);
    await this.log(actor, 'aml.watchlist.toggled', 'aml_sanctions_entry', id, { active });
    return saved;
  }

  // ----- Screening -----

  async screen(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const subjectName = String(input.subject_name || '').trim();
    if (!subjectName) throw new BadRequestException('subject_name is required');
    const country = String(input.country || 'Unknown');
    let customerId: string | null = null;
    if (input.customer_id) {
      const customer = await this.customerOrThrow(organizationId, String(input.customer_id));
      customerId = customer.id;
    }
    const entries = await this.entries.find({ where: { organizationId, active: true } });
    const scored = entries
      .map((entry) => ({ entry, score: nameSimilarity(subjectName, entry.entityName) }))
      .sort((a, b) => b.score - a.score);
    const matched = scored.filter((row) => row.score >= MATCH_THRESHOLD * 0.7);
    const topScore = scored.length > 0 ? scored[0].score : 0;
    const status = matched.length > 0 ? matchStatus(topScore, MATCH_THRESHOLD) : 'clear';

    const saved = await this.dataSource.transaction(async (manager) => {
      const screeningCase = manager.create(ScreeningCase, {
        organizationId,
        customerId,
        subjectName,
        country,
        status,
        topScore,
        hitsCount: matched.length,
        screenedBy: actor.id,
      });
      await manager.save(screeningCase);
      if (matched.length > 0) {
        const hitRows = matched.map((row) =>
          manager.create(ScreeningHit, {
            organizationId,
            caseId: screeningCase.id,
            listEntryId: row.entry.id,
            matchedName: row.entry.entityName,
            matchScore: row.score,
            status: matchStatus(row.score, MATCH_THRESHOLD),
            disposition: 'open',
          }),
        );
        await manager.save(hitRows);
      }
      return screeningCase;
    });

    await this.log(actor, 'aml.screening.run', 'aml_screening_case', saved.id, {
      subject_name: subjectName,
      status,
      hits: matched.length,
    });
    await this.emit(organizationId, 'aml.screening.completed', {
      case_id: saved.id,
      status,
      hits: matched.length,
    });
    return this.getCase(organizationId, saved.id);
  }

  async listCases(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.cases
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getCase(organizationId: string, id: string) {
    const screeningCase = await this.cases.findOne({ where: { id, organizationId } });
    if (!screeningCase) throw new NotFoundException('Screening case not found');
    const hits = await this.hits.find({
      where: { organizationId, caseId: id },
      order: { matchScore: 'DESC' },
    });
    return { ...screeningCase, hits };
  }

  async setHitDisposition(
    userId: string,
    organizationId: string,
    hitId: string,
    disposition: string,
    note?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const hit = await this.hits.findOne({ where: { id: hitId, organizationId } });
    if (!hit) throw new NotFoundException('Screening hit not found');
    hit.disposition = disposition as any;
    hit.note = note || null;
    const saved = await this.hits.save(hit);
    await this.log(actor, 'aml.hit.disposition', 'aml_screening_hit', hitId, {
      case_id: hit.caseId,
      disposition,
    });
    await this.emit(organizationId, 'aml.hit.dispositioned', {
      hit_id: hitId,
      disposition,
    });
    return saved;
  }

  // ----- Suspicious activity reports -----

  async createSar(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const reason = String(input.reason || '').trim();
    if (!reason) throw new BadRequestException('reason is required');
    const reference = this.generateReference();
    const sar = this.sars.create({
      organizationId,
      reference,
      customerId: input.customer_id ? String(input.customer_id) : null,
      caseId: input.case_id ? String(input.case_id) : null,
      amount: round2(Number(input.amount) || 0),
      currency: String(input.currency || 'INR').toUpperCase(),
      reason,
      status: 'draft',
    });
    const saved = await this.sars.save(sar);
    await this.log(actor, 'aml.sar.created', 'aml_sar_report', saved.id, { reference });
    await this.emit(organizationId, 'aml.sar.created', { sar_id: saved.id, reference });
    return saved;
  }

  async listSars(organizationId: string, status?: string) {
    const qb = this.sars
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });
    if (status && status !== 'all') qb.andWhere('s.status = :status', { status });
    return qb.orderBy('s.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async fileSar(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const sar = await this.sars.findOne({ where: { id, organizationId } });
    if (!sar) throw new NotFoundException('SAR not found');
    if (sar.status !== 'draft') {
      throw new BadRequestException('Only a draft SAR can be filed');
    }
    sar.status = 'filed';
    sar.filedAt = new Date();
    sar.filedBy = actor.id;
    const saved = await this.sars.save(sar);
    await this.log(actor, 'aml.sar.filed', 'aml_sar_report', id, { reference: sar.reference });
    await this.emit(organizationId, 'aml.sar.filed', { sar_id: id, reference: sar.reference });
    return saved;
  }

  async dismissSar(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const sar = await this.sars.findOne({ where: { id, organizationId } });
    if (!sar) throw new NotFoundException('SAR not found');
    if (sar.status !== 'draft') {
      throw new BadRequestException('Only a draft SAR can be dismissed');
    }
    sar.status = 'dismissed';
    const saved = await this.sars.save(sar);
    await this.log(actor, 'aml.sar.dismissed', 'aml_sar_report', id, { reference: sar.reference });
    return saved;
  }

  // ----- Dashboard -----

  async getDashboard(organizationId: string) {
    const [customers, cases, openHits, sars] = await Promise.all([
      this.customers.find({ where: { organizationId } }),
      this.cases.find({ where: { organizationId } }),
      this.hits.find({ where: { organizationId, disposition: 'open' } }),
      this.sars.find({ where: { organizationId } }),
    ]);
    return {
      customers: {
        total: customers.length,
        high: customers.filter((c) => c.riskRating === 'high').length,
        prohibited: customers.filter((c) => c.riskRating === 'prohibited').length,
      },
      screenings: {
        total: cases.length,
        confirmed: cases.filter((c) => c.status === 'confirmed').length,
        potential: cases.filter((c) => c.status === 'potential').length,
      },
      open_hits: openHits.length,
      sars: {
        total: sars.length,
        draft: sars.filter((s) => s.status === 'draft').length,
        filed: sars.filter((s) => s.status === 'filed').length,
      },
      high_risk_customers: customers
        .filter((c) => ['high', 'prohibited'].includes(c.riskRating))
        .sort((a, b) => Number(b.riskScore) - Number(a.riskScore))
        .slice(0, 10)
        .map((c) => ({
          id: c.id,
          customer_ref: c.customerRef,
          legal_name: c.legalName,
          risk_score: Number(c.riskScore),
          risk_rating: c.riskRating,
        })),
    };
  }

  private generateReference(): string {
    const stamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
    const suffix = Math.floor(Math.random() * 9000 + 1000);
    return `SAR-${stamp}-${suffix}`;
  }
}