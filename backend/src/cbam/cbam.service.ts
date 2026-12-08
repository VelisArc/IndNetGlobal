import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { CbamReport } from './entities/cbam-report.entity';
import {
  CBAM_GOODS_CATEGORY,
  CBAM_REPORTING_STATUS,
} from './entities/cbam-report.entity';
import {
  requireFields,
  requireEnum,
  requireNumber,
  requireString,
  parsePagination,
} from '../utils/validation.util';

const round3 = (n: number): number => Math.round(n * 1000) / 1000;

@Injectable()
export class CbamService {
  private readonly logger = new Logger(CbamService.name);

  constructor(
    @InjectRepository(CbamReport)
    private readonly cbamRepo: Repository<CbamReport>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listReports(orgId: string, filters: {
    status?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.cbamRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    const [reports, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      reports,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createReport(actor: any, body: {
    report_name: string;
    reporting_period: string;
    installations?: any[];
    embedded_emissions?: any[];
    cbam_goods_imported?: any[];
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['report_name', 'reporting_period']);
    const reportName = requireString(body.report_name, 'report_name', { min: 2, max: 200 });
    const reportingPeriod = requireString(body.reporting_period, 'reporting_period', { min: 4, max: 60 });

    const existing = await this.cbamRepo.findOne({
      where: { organization_id: orgId, report_name: reportName, reporting_period: reportingPeriod },
    });
    if (existing) {
      throw new BadRequestException('A report with this name and period already exists');
    }

    const installations = Array.isArray(body.installations) ? body.installations : [];
    const embeddedEmissions = Array.isArray(body.embedded_emissions) ? body.embedded_emissions : [];
    const cbamGoodsImported = Array.isArray(body.cbam_goods_imported) ? body.cbam_goods_imported : [];

    const totalDirect = round3(
      installations.reduce((sum: number, inst: any) => sum + (Number(inst.direct_emissions_tonnes_co2e) || 0), 0),
    );
    const totalIndirect = round3(
      installations.reduce((sum: number, inst: any) => sum + (Number(inst.indirect_emissions_tonnes_co2e) || 0), 0),
    );
    const totalEmbedded = round3(
      cbamGoodsImported.reduce((sum: number, g: any) => sum + (Number(g.embedded_emissions_tonnes_co2e) || 0), 0),
    );

    const saved = await this.cbamRepo.save(this.cbamRepo.create({
      organization_id: orgId,
      report_name: reportName,
      reporting_period: reportingPeriod,
      status: 'draft',
      installations,
      embedded_emissions: embeddedEmissions,
      total_direct_emissions_tonnes_co2e: totalDirect,
      total_indirect_emissions_tonnes_co2e: totalIndirect,
      total_embedded_emissions_tonnes_co2e: totalEmbedded,
      cbam_goods_imported: cbamGoodsImported,
      verification_body: null,
      verified_at: null,
      submitted_at: null,
      submitted_by: null,
      created_by: actor.id || null,
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'cbam.report_create',
      resource_type: 'cbam_report',
      resource_id: saved.id,
      metadata: { report_name: saved.report_name, reporting_period: saved.reporting_period },
    });

    await this.webhooks?.dispatchEvent(orgId, 'cbam.report_created', {
      report_id: saved.id,
      report_name: saved.report_name,
      total_embedded_emissions_tonnes_co2e: totalEmbedded,
    });

    return saved;
  }

  async getReport(orgId: string, id: string) {
    const report = await this.cbamRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!report) throw new NotFoundException('CBAM report not found');
    return report;
  }

  async updateReport(actor: any, orgId: string, id: string, body: any) {
    const report = await this.cbamRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!report) throw new NotFoundException('CBAM report not found');

    const installations = Array.isArray(body.installations) ? body.installations : report.installations;
    const embeddedEmissions = Array.isArray(body.embedded_emissions) ? body.embedded_emissions : report.embedded_emissions;
    const cbamGoodsImported = Array.isArray(body.cbam_goods_imported) ? body.cbam_goods_imported : report.cbam_goods_imported;

    const totalDirect = round3(
      installations.reduce((sum: number, inst: any) => sum + (Number(inst.direct_emissions_tonnes_co2e) || 0), 0),
    );
    const totalIndirect = round3(
      installations.reduce((sum: number, inst: any) => sum + (Number(inst.indirect_emissions_tonnes_co2e) || 0), 0),
    );
    const totalEmbedded = round3(
      cbamGoodsImported.reduce((sum: number, g: any) => sum + (Number(g.embedded_emissions_tonnes_co2e) || 0), 0),
    );

    const updated = await this.cbamRepo.save(this.cbamRepo.merge(report, {
      report_name: requireString(body.report_name, 'report_name', { min: 2, max: 200 }) ?? report.report_name,
      reporting_period: requireString(body.reporting_period, 'reporting_period', { min: 4, max: 60 }) ?? report.reporting_period,
      installations,
      embedded_emissions: embeddedEmissions,
      cbam_goods_imported: cbamGoodsImported,
      total_direct_emissions_tonnes_co2e: totalDirect,
      total_indirect_emissions_tonnes_co2e: totalIndirect,
      total_embedded_emissions_tonnes_co2e: totalEmbedded,
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'cbam.report_update',
      resource_type: 'cbam_report',
      resource_id: id,
    });

    await this.webhooks?.dispatchEvent(orgId, 'cbam.report_updated', {
      report_id: id,
      report_name: updated.report_name,
    });

    return updated;
  }

  async submitReport(actor: any, orgId: string, id: string) {
    const report = await this.cbamRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!report) throw new NotFoundException('CBAM report not found');

    const updated = await this.cbamRepo.save(this.cbamRepo.merge(report, {
      status: 'submitted',
      submitted_at: new Date().toISOString(),
      submitted_by: actor.id || null,
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'cbam.report_submit',
      resource_type: 'cbam_report',
      resource_id: id,
    });

    await this.webhooks?.dispatchEvent(orgId, 'cbam.report_submitted', {
      report_id: id,
      report_name: updated.report_name,
      total_embedded_emissions_tonnes_co2e: updated.total_embedded_emissions_tonnes_co2e,
    });

    return updated;
  }

  async archiveReport(actor: any, orgId: string, id: string) {
    const report = await this.cbamRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!report) throw new NotFoundException('CBAM report not found');

    const updated = await this.cbamRepo.save(this.cbamRepo.merge(report, {
      status: 'archived',
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'cbam.report_archive',
      resource_type: 'cbam_report',
      resource_id: id,
    });

    return updated;
  }

  async getSummary(orgId: string) {
    const total = await this.cbamRepo.count({ where: { organization_id: orgId } });
    const submitted = await this.cbamRepo.count({
      where: { organization_id: orgId, status: 'submitted' },
    });
    const verified = await this.cbamRepo.count({
      where: { organization_id: orgId, status: 'verified' },
    });

    const totals = await this.cbamRepo
      .createQueryBuilder('c')
      .select('COALESCE(SUM(c.total_embedded_emissions_tonnes_co2e), 0)', 'total_emissions')
      .where('c.organization_id = :orgId', { orgId })
      .getRawOne();

    return {
      total,
      submitted,
      verified,
      total_embedded_emissions_tonnes_co2e: Number(totals?.total_emissions || 0),
    };
  }
}
