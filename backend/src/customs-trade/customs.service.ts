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
import { AuditService } from '../audit/audit.service';
import { Role } from '../auth/dto/login.dto';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  parseBoundedInt,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import {
  CERTIFICATE_STATUSES,
  DECLARATION_STATUSES,
  DIRECTIONS,
} from './dto';

/** Narrowed copies so runtime validation is exhaustive over the entity unions. */
const DIRECTIONS_TYPED = DIRECTIONS as readonly DeclarationDirection[];
const STATUSES_TYPED = DECLARATION_STATUSES as readonly DeclarationStatus[];
const CERTIFICATES_TYPED =
  CERTIFICATE_STATUSES as readonly OriginCertificateStatus[];
import {
  CertificateOfOrigin,
  CustomsDeclaration,
  CustomsEvent,
  DutyAssessment,
  HsClassification,
  RestrictedPartyScreening,
  DeclarationDirection,
  DeclarationStatus,
  OriginCertificateStatus,
  ScreeningDisposition,
} from './entities';
import {
  assessableValue,
  canonicalHsCode,
  computeDuty,
  declarationRisk,
  isDeMinimis,
  isValidHsCode,
  originValidity,
  screenParty,
  WatchEntry,
} from './customs-math.util';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/**
 * Consignments at or below this invoice value attract no duty. The threshold
 * is a server-side constant, not a request field, so a caller cannot suppress
 * duty by shrinking the invoice value it reports.
 */
const DE_MINIMIS_THRESHOLD = 1000;

/** Forward-only declaration lifecycle; `cleared` and `rejected` are terminal. */
export const DECLARATION_TRANSITIONS: Record<
  DeclarationStatus,
  DeclarationStatus[]
> = {
  draft: ['classified', 'rejected'],
  classified: ['assessed', 'rejected'],
  assessed: ['screening', 'rejected'],
  screening: ['held', 'cleared', 'rejected'],
  held: ['cleared', 'rejected'],
  cleared: [],
  rejected: [],
};

export interface CustomsActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Customs & global trade engine: HS classification master, declaration
 * lifecycle, valuation/duty arithmetic, restricted-party screening, origin
 * certificates and an append-only customs event log. Every query and write is
 * scoped to the caller's organisation.
 */
@Injectable()
export class CustomsService {
  private readonly logger = new Logger(CustomsService.name);

  constructor(
    @InjectRepository(CustomsDeclaration)
    private readonly declarations: Repository<CustomsDeclaration>,
    @InjectRepository(DutyAssessment)
    private readonly assessments: Repository<DutyAssessment>,
    @InjectRepository(HsClassification)
    private readonly classifications: Repository<HsClassification>,
    @InjectRepository(RestrictedPartyScreening)
    private readonly screenings: Repository<RestrictedPartyScreening>,
    @InjectRepository(CertificateOfOrigin)
    private readonly certificates: Repository<CertificateOfOrigin>,
    @InjectRepository(CustomsEvent)
    private readonly events: Repository<CustomsEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------------- internals

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private async nextNumber(
    prefix: string,
    organizationId: string,
  ): Promise<string> {
    const stamp = this.today().replace(/-/g, '');
    const count = await this.declarations
      .createQueryBuilder('d')
      .where('d.organizationId = :organizationId', { organizationId })
      .andWhere('d.declarationNumber LIKE :pattern', {
        pattern: `IMP-${stamp}-%`,
      })
      .select('COUNT(*)', 'count')
      .getRawOne<{ count: string }>();
    return `${prefix}-${stamp}-${String(Number(count?.count || 0) + 1).padStart(4, '0')}`;
  }

  private async emit(
    org: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(
        `Customs event ${topic} could not be dispatched: ${String(error)}`,
      );
    }
  }

  private async log(
    actor: CustomsActor,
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
      this.logger.warn(`Customs audit ${action} failed: ${String(error)}`);
    }
  }

  private async event(
    org: string,
    declarationId: string,
    eventType: string,
    description: string,
    actorId: string | null,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId: org,
        declarationId,
        eventType,
        description,
        actorId,
        metadata: metadata ?? null,
      }),
    );
  }

  private requireDateString(value: unknown, field: string): string {
    if (typeof value !== 'string' || !DATE_RE.test(value.trim())) {
      throw new BadRequestException(`${field} must be YYYY-MM-DD`);
    }
    const time = new Date(`${value.trim()}T00:00:00Z`).getTime();
    if (!Number.isFinite(time)) {
      throw new BadRequestException(`${field} must be a valid date`);
    }
    return value.trim();
  }

  private async declarationOrFail(
    org: string,
    id: string,
  ): Promise<CustomsDeclaration> {
    if (typeof id !== 'string' || id.length !== 36) {
      throw new BadRequestException('declaration_id must be a valid UUID');
    }
    const row = await this.declarations.findOne({
      where: { id, organizationId: org },
    });
    if (!row) throw new NotFoundException('Customs declaration not found');
    return row;
  }

  private async classificationOrFail(
    org: string,
    id: string,
  ): Promise<HsClassification> {
    if (typeof id !== 'string' || id.length !== 36) {
      throw new BadRequestException('classification_id must be a valid UUID');
    }
    const row = await this.classifications.findOne({
      where: { id, organizationId: org },
    });
    if (!row) throw new NotFoundException('HS classification not found');
    return row;
  }

  private async assertTransition(
    row: CustomsDeclaration,
    next: DeclarationStatus,
  ): Promise<void> {
    const allowed = DECLARATION_TRANSITIONS[row.status] || [];
    if (!allowed.includes(next)) {
      throw new ConflictException(
        `Cannot move a ${row.status} declaration to ${next}; allowed: ${allowed.join(', ') || 'none'}`,
      );
    }
  }

  private latestScreening(
    rows: RestrictedPartyScreening[],
    declarationId: string,
  ): RestrictedPartyScreening | null {
    const scoped = rows
      .filter((row) => row.declarationId === declarationId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return scoped[0] || null;
  }

  private latestCertificate(
    rows: CertificateOfOrigin[],
    declarationId: string,
  ): CertificateOfOrigin | null {
    const scoped = rows
      .filter((row) => row.declarationId === declarationId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return scoped[0] || null;
  }

  // ------------------------------------------------------------- read APIs

  async summary(actor: CustomsActor) {
    const org = actor.organization_id;
    const statusRows = await this.declarations
      .createQueryBuilder('d')
      .select('d.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('d.organizationId = :org', { org })
      .groupBy('d.status')
      .getRawMany<{ status: DeclarationStatus; count: string }>();
    const byStatus: Record<string, number> = {};
    for (const status of STATUSES_TYPED) byStatus[status] = 0;
    for (const row of statusRows) byStatus[row.status] = Number(row.count) || 0;

    const directionRows = await this.declarations
      .createQueryBuilder('d')
      .select('d.direction', 'direction')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(d.invoiceValue), 0)', 'value')
      .where('d.organizationId = :org', { org })
      .groupBy('d.direction')
      .getRawMany<{
        direction: DeclarationDirection;
        count: string;
        value: string;
      }>();
    const directions = ['import', 'export'].map((direction) => {
      const row = directionRows.find((entry) => entry.direction === direction);
      return {
        direction,
        count: Number(row?.count) || 0,
        value: Math.round((Number(row?.value) || 0) * 100) / 100,
      };
    });

    const [blocked, review] = await Promise.all([
      this.screenings.count({
        where: { organizationId: org, disposition: 'blocked' },
      }),
      this.screenings.count({
        where: { organizationId: org, disposition: 'review' },
      }),
    ]);

    const issuedCertificates = await this.certificates
      .createQueryBuilder('c')
      .where('c.organizationId = :org', { org })
      .andWhere("c.status IN ('issued','verified')")
      .getMany();
    const expiring = issuedCertificates.filter(
      (row) =>
        originValidity(row.issueDate, row.expiryDate) === 'expiring',
    ).length;

    const dutyTotals = await this.assessments
      .createQueryBuilder('a')
      .select('COALESCE(SUM(a.totalPayable), 0)', 'total')
      .where('a.organizationId = :org', { org })
      .getRawOne<{ total: string }>();

    const cleared = byStatus.cleared || 0;
    const total = DECLARATION_STATUSES.reduce(
      (sum, status) => sum + byStatus[status],
      0,
    );

    return {
      totals: {
        declarations: total,
        held: byStatus.held || 0,
        cleared,
        rejected: byStatus.rejected || 0,
        clearance_rate_pct:
          total > 0 ? Math.round((cleared / total) * 10000) / 100 : 0,
      },
      by_status: byStatus,
      by_direction: directions,
      screening: {
        blocked,
        review,
        expiring_origin_certificates: expiring,
      },
      duty_payable: Math.round((Number(dutyTotals?.total) || 0) * 100) / 100,
    };
  }

  async listClassifications(actor: CustomsActor, query: LooseBody = {}) {
    const org = actor.organization_id;
    const qb = this.classifications
      .createQueryBuilder('h')
      .where('h.organizationId = :org', { org });
    const search = requireString(query.q, 'q', { max: 120 });
    if (search) {
      qb.andWhere('(h.hsCode ILIKE :q OR h.description ILIKE :q)', {
        q: `%${search}%`,
      });
    }
    if (query.active !== undefined) {
      qb.andWhere('h.active = :active', {
        active: query.active === true || query.active === 'true',
      });
    }
    const limit = parseBoundedInt(query.limit, 100, 1, 500);
    qb.orderBy('h.hsCode', 'ASC').take(limit);
    return qb.getMany();
  }

  async listDeclarations(actor: CustomsActor, query: LooseBody = {}) {
    const org = actor.organization_id;
    const qb = this.declarations
      .createQueryBuilder('d')
      .where('d.organizationId = :org', { org });
    if (query.status !== undefined) {
      qb.andWhere('d.status = :status', {
        status: requireEnum(query.status, 'status', STATUSES_TYPED),
      });
    }
    if (query.direction !== undefined) {
      qb.andWhere('d.direction = :direction', {
        direction: requireEnum(query.direction, 'direction', DIRECTIONS_TYPED),
      });
    }
    if (query.risk_band !== undefined) {
      qb.andWhere('d.riskBand = :riskBand', { riskBand: query.risk_band });
    }
    const search = requireString(query.q, 'q', { max: 120 });
    if (search) {
      qb.andWhere(
        '(d.declarationNumber ILIKE :q OR d.counterpartyName ILIKE :q OR d.hsCode ILIKE :q)',
        { q: `%${search}%` },
      );
    }
    const limit = parseBoundedInt(query.limit, 100, 1, 500);
    qb.orderBy('d.createdAt', 'DESC').take(limit);
    const rows = await qb.getMany();
    return this.decorate(org, rows);
  }

  /** Attach the newest assessment, screening and origin certificate per row. */
  private async decorate(
    org: string,
    rows: CustomsDeclaration[],
  ): Promise<CustomsDeclaration[]> {
    if (rows.length === 0) return rows;
    const ids = rows.map((row) => row.id);
    const [assessments, screenings, certificates] = await Promise.all([
      this.assessments
        .createQueryBuilder('a')
        .where('a.organizationId = :org', { org })
        .andWhere('a.declarationId IN (:...ids)', { ids })
        .getMany(),
      this.screenings
        .createQueryBuilder('s')
        .where('s.organizationId = :org', { org })
        .andWhere('s.declarationId IN (:...ids)', { ids })
        .getMany(),
      this.certificates
        .createQueryBuilder('c')
        .where('c.organizationId = :org', { org })
        .andWhere('c.declarationId IN (:...ids)', { ids })
        .getMany(),
    ]);

    for (const row of rows) {
      const scopedAssessments = assessments.filter(
        (entry) => entry.declarationId === row.id,
      );
      scopedAssessments.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const screening = this.latestScreening(screenings, row.id);
      const certificate = this.latestCertificate(certificates, row.id);
      const enriched = row as CustomsDeclaration & {
        assessment?: unknown;
        screening?: unknown;
        origin_certificate?: unknown;
      };
      enriched.assessment = scopedAssessments[0] ?? null;
      enriched.screening = screening;
      enriched.origin_certificate = certificate;
    }
    return rows;
  }

  async getDeclaration(actor: CustomsActor, id: string) {
    const org = actor.organization_id;
    const row = await this.declarationOrFail(org, id);
    const [assessments, screenings, certificates, events] = await Promise.all([
      this.assessments.find({
        where: { organizationId: org, declarationId: id },
        order: { createdAt: 'DESC' },
      }),
      this.screenings.find({
        where: { organizationId: org, declarationId: id },
        order: { createdAt: 'DESC' },
      }),
      this.certificates.find({
        where: { organizationId: org, declarationId: id },
        order: { createdAt: 'DESC' },
      }),
      this.events.find({
        where: { organizationId: org, declarationId: id },
        order: { createdAt: 'DESC' },
      }),
    ]);
    return { ...row, assessments, screenings, certificates, events };
  }

  // ----------------------------------------------------------- write paths

  async createClassification(actor: CustomsActor, body: LooseBody) {
    requireFields(body, ['hs_code', 'description']);
    const org = actor.organization_id;
    const hsCode = canonicalHsCode(
      requireString(body.hs_code, 'hs_code', { required: true, max: 20 })!,
    );
    if (!isValidHsCode(hsCode)) {
      throw new BadRequestException('hs_code must be 6-10 digits');
    }
    const duplicate = await this.classifications.findOne({
      where: { organizationId: org, hsCode },
    });
    if (duplicate) {
      throw new ConflictException('That HS code is already registered');
    }

    const row = this.classifications.create({
      organizationId: org,
      hsCode,
      description: requireString(body.description, 'description', {
        required: true,
        max: 500,
      })!,
      category: requireString(body.category, 'category', { max: 100 }) ?? null,
      dutyRatePct:
        requireNumber(body.duty_rate_pct, 'duty_rate_pct', {
          min: 0,
          max: 100,
        }) ?? 0,
      taxRatePct:
        requireNumber(body.tax_rate_pct, 'tax_rate_pct', {
          min: 0,
          max: 100,
        }) ?? 0,
      cessRatePct:
        requireNumber(body.cess_rate_pct, 'cess_rate_pct', {
          min: 0,
          max: 100,
        }) ?? 0,
      antiDumpingRatePct:
        requireNumber(body.anti_dumping_rate_pct, 'anti_dumping_rate_pct', {
          min: 0,
          max: 100,
        }) ?? 0,
      restricted: body.restricted === true,
      licenseRequired: body.license_required === true,
      active: body.active !== false,
    });
    const saved = await this.classifications.save(row);
    await this.log(
      actor,
      'hs_classification_created',
      'customs_classification',
      saved.id,
      { hs_code: saved.hsCode },
    );
    await this.emit(org, 'customs.classification.created', {
      classification_id: saved.id,
      hs_code: saved.hsCode,
    });
    return saved;
  }

  async setClassificationStatus(
    actor: CustomsActor,
    id: string,
    body: LooseBody,
  ) {
    const org = actor.organization_id;
    const row = await this.classificationOrFail(org, id);
    const active =
      body.active === undefined ? true : body.active === true;
    row.active = active;
    const saved = await this.classifications.save(row);
    await this.log(
      actor,
      'hs_classification_status',
      'customs_classification',
      saved.id,
      { active },
    );
    return saved;
  }

  async createDeclaration(actor: CustomsActor, body: LooseBody) {
    requireFields(body, [
      'direction',
      'port_code',
      'counterparty_name',
      'counterparty_country',
      'invoice_value',
      'hs_code',
      'goods_description',
      'origin_country',
    ]);
    const org = actor.organization_id;
    const direction = requireEnum<DeclarationDirection>(
      body.direction,
      'direction',
      DIRECTIONS_TYPED,
    );
    const hsCode = canonicalHsCode(
      requireString(body.hs_code, 'hs_code', { required: true, max: 20 })!,
    );
    if (!isValidHsCode(hsCode)) {
      throw new BadRequestException('hs_code must be 6-10 digits');
    }
    const incoterm =
      requireString(body.incoterm, 'incoterm', { max: 12 }) ?? 'FOB';
    const invoiceValue = requireNumber(body.invoice_value, 'invoice_value', {
      required: true,
      min: 0,
    })!;
    const freight = requireNumber(body.freight, 'freight', { min: 0 }) ?? 0;
    const insurance =
      requireNumber(body.insurance, 'insurance', { min: 0 }) ?? 0;
    const currencyRate =
      requireNumber(body.currency_rate, 'currency_rate', { min: 0 }) ?? 1;
    if (currencyRate <= 0) {
      throw new BadRequestException('currency_rate must be greater than 0');
    }

    const valuation = assessableValue({
      invoice_value: invoiceValue,
      freight,
      insurance,
      currency_rate: currencyRate,
      incoterm,
    });

    const classification = await this.classifications.findOne({
      where: { organizationId: org, hsCode, active: true },
    });

    const declarationNumber = await this.nextNumber(
      direction === 'import' ? 'IMP' : 'EXP',
      org,
    );

    const row = this.declarations.create({
      organizationId: org,
      declarationNumber,
      direction,
      portCode: requireString(body.port_code, 'port_code', {
        required: true,
        max: 40,
      })!,
      counterpartyName: requireString(
        body.counterparty_name,
        'counterparty_name',
        { required: true, max: 250 },
      )!,
      counterpartyCountry: requireString(
        body.counterparty_country,
        'counterparty_country',
        { required: true, max: 80 },
      )!,
      invoiceValue,
      currency:
        requireString(body.currency, 'currency', { max: 8 }) ?? 'INR',
      freight,
      insurance,
      incoterm,
      currencyRate,
      hsCode,
      goodsDescription: requireString(
        body.goods_description,
        'goods_description',
        { required: true },
      )!,
      quantity:
        requireNumber(body.quantity, 'quantity', { min: 0 }) ?? 0,
      unit: requireString(body.unit, 'unit', { max: 30 }) ?? null,
      originCountry: requireString(body.origin_country, 'origin_country', {
        required: true,
        max: 80,
      })!,
      status: 'draft',
      assessableValue: valuation.assessable_local,
      riskScore: 0,
      riskBand: 'low',
      submittedAt: null,
      clearedAt: null,
      createdBy: actor.id,
      notes:
        requireString(body.notes, 'notes', { max: 2000 }) ?? null,
    });
    const saved = await this.declarations.save(row);
    await this.event(
      org,
      saved.id,
      'declaration_created',
      `Declaration ${declarationNumber} created for ${saved.counterpartyName}`,
      actor.id,
      {
        direction,
        incoterm,
        assessable_value: valuation.assessable_local,
        classification_found: Boolean(classification),
      },
    );
    await this.log(
      actor,
      'customs_declaration_created',
      'customs_declaration',
      saved.id,
      { declaration_number: declarationNumber, hs_code: hsCode },
    );
    await this.emit(org, 'customs.declaration.created', {
      declaration_id: saved.id,
      declaration_number: declarationNumber,
      status: saved.status,
    });
    return saved;
  }

  async transitionDeclaration(
    actor: CustomsActor,
    id: string,
    body: LooseBody,
  ) {
    const org = actor.organization_id;
    const next = requireEnum<DeclarationStatus>(body.status, 'status', STATUSES_TYPED);
    const row = await this.declarationOrFail(org, id);
    await this.assertTransition(row, next);

    const from = row.status;
    if (next === 'cleared') {
      const certificate = this.latestCertificate(
        await this.certificates.find({
          where: { organizationId: org, declarationId: id },
        }),
        id,
      );
      if (
        certificate &&
        originValidity(certificate.issueDate, certificate.expiryDate) ===
          'expired'
      ) {
        throw new ConflictException(
          'Origin certificate has expired; renew it before clearing',
        );
      }
      const openBlocking = await this.screenings.count({
        where: {
          organizationId: org,
          declarationId: id,
          disposition: 'blocked',
        },
      });
      if (openBlocking > 0) {
        throw new ConflictException(
          'A blocked restricted-party screening prevents clearance',
        );
      }
    }

    row.status = next;
    if (next === 'assessed') row.submittedAt = new Date();
    if (next === 'cleared') row.clearedAt = new Date();
    const notes = requireString(body.notes, 'notes', { max: 2000 });
    if (notes) row.notes = notes;
    const saved = await this.declarations.save(row);

    await this.event(
      org,
      id,
      `declaration_${next}`,
      `Status ${from} -> ${next}`,
      actor.id,
      { from, to: next },
    );
    await this.log(
      actor,
      'customs_declaration_status',
      'customs_declaration',
      saved.id,
      { from, to: next },
    );
    await this.emit(org, `customs.declaration.${next}`, {
      declaration_id: saved.id,
      declaration_number: saved.declarationNumber,
      from,
      to: next,
    });
    return saved;
  }

  async assessDuty(actor: CustomsActor, id: string, body: LooseBody) {
    const org = actor.organization_id;
    const row = await this.declarationOrFail(org, id);
    if (row.status !== 'classified' && row.status !== 'draft') {
      throw new ConflictException(
        `Duty can only be assessed from draft or classified, not ${row.status}`,
      );
    }

    const classification = await this.classifications.findOne({
      where: { organizationId: org, hsCode: row.hsCode, active: true },
    });

    const dutyRate =
      requireNumber(body.duty_rate_pct, 'duty_rate_pct', {
        min: 0,
        max: 100,
      }) ?? classification?.dutyRatePct ?? 0;
    const taxRate =
      requireNumber(body.tax_rate_pct, 'tax_rate_pct', {
        min: 0,
        max: 100,
      }) ?? classification?.taxRatePct ?? 0;
    const cessRate =
      requireNumber(body.cess_rate_pct, 'cess_rate_pct', {
        min: 0,
        max: 100,
      }) ?? classification?.cessRatePct ?? 0;
    const antiDumpingRate =
      requireNumber(body.anti_dumping_rate_pct, 'anti_dumping_rate_pct', {
        min: 0,
        max: 100,
      }) ?? classification?.antiDumpingRatePct ?? 0;

    const computed = computeDuty({
      assessable_value: row.assessableValue,
      duty_rate_pct: dutyRate,
      tax_rate_pct: taxRate,
      cess_rate_pct: cessRate,
      anti_dumping_rate_pct: antiDumpingRate,
    });

    const deMinimis = isDeMinimis(row.invoiceValue, DE_MINIMIS_THRESHOLD);
    const stamp = this.today().replace(/-/g, '');
    const assessmentNumber = `DA-${stamp}-${String(
      (await this.assessments.count({ where: { organizationId: org } })) + 1,
    ).padStart(4, '0')}`;

    const result = await this.dataSource.transaction(async (manager) => {
      const assessment = manager.create(DutyAssessment, {
        organizationId: org,
        declarationId: row.id,
        assessmentNumber,
        assessableValue: computed.assessable_value,
        dutyAmount: deMinimis ? 0 : computed.duty_amount,
        taxAmount: computed.tax_amount,
        cessAmount: computed.cess_amount,
        antiDumpingAmount: computed.anti_dumping_amount,
        totalPayable: deMinimis ? 0 : computed.total_payable,
        currencyRate: row.currencyRate,
        rules: {
          hs_code: row.hsCode,
          duty_rate_pct: dutyRate,
          tax_rate_pct: taxRate,
          cess_rate_pct: cessRate,
          anti_dumping_rate_pct: antiDumpingRate,
          incoterm: row.incoterm,
          de_minimis: deMinimis,
          classification_found: Boolean(classification),
        },
        status: 'draft',
      });
      const savedAssessment = await manager.save(assessment);
      row.status = 'assessed';
      row.submittedAt = new Date();
      const savedDeclaration = await manager.save(CustomsDeclaration, row);
      return { assessment: savedAssessment, declaration: savedDeclaration };
    });

    await this.event(
      org,
      id,
      'duty_assessed',
      `Duty assessment ${assessmentNumber} raised: ${result.assessment.totalPayable}`,
      actor.id,
      {
        assessment_id: result.assessment.id,
        total_payable: result.assessment.totalPayable,
      },
    );
    await this.log(actor, 'customs_duty_assessed', 'customs_declaration', id, {
      assessment_number: assessmentNumber,
      total_payable: result.assessment.totalPayable,
    });
    await this.emit(org, 'customs.duty.assessed', {
      declaration_id: id,
      assessment_id: result.assessment.id,
      total_payable: result.assessment.totalPayable,
    });
    return result;
  }

  async screenDeclaration(
    actor: CustomsActor,
    id: string,
    body: LooseBody,
  ) {
    const org = actor.organization_id;
    const row = await this.declarationOrFail(org, id);
    requireFields(body, ['watchlist']);
    if (!Array.isArray(body.watchlist)) {
      throw new BadRequestException('watchlist must be an array');
    }
    const watchlist: WatchEntry[] = body.watchlist.map((entry: LooseBody) => {
      if (!entry || typeof entry.name !== 'string' || !entry.name.trim()) {
        throw new BadRequestException('each watchlist entry needs a name');
      }
      return {
        name: entry.name.trim(),
        country: entry.country,
        program: entry.program,
      };
    });

    const result = screenParty(
      row.counterpartyName,
      row.counterpartyCountry,
      watchlist,
    );

    const stamp = this.today().replace(/-/g, '');
    const screeningRef = `SCR-${stamp}-${String(
      (await this.screenings.count({ where: { organizationId: org } })) + 1,
    ).padStart(4, '0')}`;

    const saved = await this.screenings.save(
      this.screenings.create({
        organizationId: org,
        declarationId: id,
        partyName: row.counterpartyName,
        partyCountry: row.counterpartyCountry,
        screeningRef,
        matchScore: result.match_score,
        matches: result.matched_entries,
        disposition: result.disposition,
        screenedBy: actor.id,
        screenedAt: new Date(),
      }),
    );
    await this.event(
      org,
      id,
      `screening_${result.disposition}`,
      `Restricted-party screening ${screeningRef}: ${result.disposition} (score ${result.match_score})`,
      actor.id,
      { screening_id: saved.id, disposition: result.disposition },
    );
    await this.log(actor, 'customs_screening', 'customs_declaration', id, {
      screening_ref: screeningRef,
      disposition: result.disposition,
      match_score: result.match_score,
    });
    await this.emit(org, 'customs.screening.completed', {
      declaration_id: id,
      screening_id: saved.id,
      disposition: result.disposition,
    });
    return saved;
  }

  async createOriginCertificate(
    actor: CustomsActor,
    id: string,
    body: LooseBody,
  ) {
    const org = actor.organization_id;
    await this.declarationOrFail(org, id);
    requireFields(body, [
      'certificate_number',
      'issuing_authority',
      'issuing_country',
      'issue_date',
      'expiry_date',
    ]);
    const issueDate = this.requireDateString(body.issue_date, 'issue_date');
    const expiryDate = this.requireDateString(body.expiry_date, 'expiry_date');
    if (
      new Date(`${expiryDate}T00:00:00Z`).getTime() <=
      new Date(`${issueDate}T00:00:00Z`).getTime()
    ) {
      throw new BadRequestException('expiry_date must be after issue_date');
    }

    const status = requireEnum<OriginCertificateStatus>(body.status, 'status', CERTIFICATES_TYPED);

    const saved = await this.certificates.save(
      this.certificates.create({
        organizationId: org,
        declarationId: id,
        certificateNumber: requireString(
          body.certificate_number,
          'certificate_number',
          { required: true, max: 60 },
        )!,
        issuingAuthority: requireString(
          body.issuing_authority,
          'issuing_authority',
          { required: true, max: 200 },
        )!,
        issuingCountry: requireString(
          body.issuing_country,
          'issuing_country',
          { required: true, max: 80 },
        )!,
        issueDate,
        expiryDate,
        status,
        verifiedBy: status === 'verified' ? actor.id : null,
        verifiedAt: status === 'verified' ? new Date() : null,
        notes: requireString(body.notes, 'notes', { max: 1000 }) ?? null,
      }),
    );
    await this.log(
      actor,
      'customs_origin_certificate',
      'customs_declaration',
      id,
      { certificate_number: saved.certificateNumber },
    );
    return saved;
  }

  async setCertificateStatus(
    actor: CustomsActor,
    id: string,
    body: LooseBody,
  ) {
    const org = actor.organization_id;
    const certificate = await this.certificates.findOne({
      where: { id, organizationId: org },
    });
    if (!certificate) {
      throw new NotFoundException('Origin certificate not found');
    }
    const status = requireEnum<OriginCertificateStatus>(body.status, 'status', CERTIFICATES_TYPED);
    certificate.status = status;
    if (status === 'verified') {
      certificate.verifiedBy = actor.id;
      certificate.verifiedAt = new Date();
    }
    const saved = await this.certificates.save(certificate);
    await this.log(
      actor,
      'customs_certificate_status',
      'customs_certificate',
      saved.id,
      { status },
    );
    return saved;
  }

  async recomputeRisk(actor: CustomsActor, id: string) {
    const org = actor.organization_id;
    const row = await this.declarationOrFail(org, id);
    const classification = await this.classifications.findOne({
      where: { organizationId: org, hsCode: row.hsCode, active: true },
    });
    const certificate = this.latestCertificate(
      await this.certificates.find({
        where: { organizationId: org, declarationId: id },
      }),
      id,
    );
    const screening = this.latestScreening(
      await this.screenings.find({
        where: { organizationId: org, declarationId: id },
      }),
      id,
    );
    const assessment = await this.assessments.findOne({
      where: { organizationId: org, declarationId: id },
      order: { createdAt: 'DESC' },
    });

    const risk = declarationRisk({
      restricted_hs: Boolean(classification?.restricted),
      license_required: Boolean(classification?.licenseRequired),
      screening_score: screening?.matchScore ?? 0,
      origin_status: originValidity(
        certificate?.issueDate ?? null,
        certificate?.expiryDate ?? null,
      ),
      duty_unpaid: Boolean(assessment && assessment.status !== 'paid'),
      missing_documents: 0,
    });

    row.riskScore = risk.score;
    row.riskBand = risk.band;
    const saved = await this.declarations.save(row);
    await this.log(
      actor,
      'customs_risk_recomputed',
      'customs_declaration',
      saved.id,
      { score: risk.score, band: risk.band },
    );
    return { declaration: saved, risk };
  }

  // ---------------------------------------------------------------- exports

  declarationsCsv(rows: CustomsDeclaration[]): string {
    const header = [
      'declaration_number',
      'direction',
      'status',
      'counterparty',
      'country',
      'port_code',
      'hs_code',
      'invoice_value',
      'assessable_value',
      'risk_score',
      'risk_band',
      'created_at',
    ];
    const escape = (value: unknown) => {
      const text = value === null || value === undefined ? '' : String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const lines = [header.join(',')];
    for (const row of rows) {
      lines.push(
        [
          escape(row.declarationNumber),
          escape(row.direction),
          escape(row.status),
          escape(row.counterpartyName),
          escape(row.counterpartyCountry),
          escape(row.portCode),
          escape(row.hsCode),
          escape(row.invoiceValue),
          escape(row.assessableValue),
          escape(row.riskScore),
          escape(row.riskBand),
          escape(row.createdAt.toISOString().slice(0, 10)),
        ].join(','),
      );
    }
    return lines.join('\n');
  }

  async exportDeclarations(actor: CustomsActor, query: LooseBody = {}) {
    const rows = await this.listDeclarations(actor, {
      ...query,
      limit: parseBoundedInt(query.limit, 500, 1, 1000),
    });
    return this.declarationsCsv(rows);
  }
}

export const CUSTOMS_WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];