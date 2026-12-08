import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  BiodiversityAssessment,
  BIODIVERSITY_BIOME,
  BIODIVERSITY_RISK,
  BIODIVERSITY_STATUS,
  BiodiversityImpactFactor,
  BiodiversityRisk,
  MitigationMeasure,
} from './entities/biodiversity-assessment.entity';
import {
  optionalDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class BiodiversityImpactService {
  private readonly logger = new Logger(BiodiversityImpactService.name);

  constructor(
    @InjectRepository(BiodiversityAssessment)
    private readonly repo: Repository<BiodiversityAssessment>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async list(
    orgId: string,
    filters: {
      status?: string;
      biome?: string;
      riskRating?: string;
      page: number;
      limit: number;
    },
  ) {
    const qb = this.repo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('a.status = :status', { status: filters.status });
    if (filters.biome) qb.andWhere('a.biome = :biome', { biome: filters.biome });
    if (filters.riskRating)
      qb.andWhere('a.risk_rating = :risk', { risk: filters.riskRating });
    const [assessments, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      assessments,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async create(
    actor: any,
    body: {
      site_name: string;
      country: string;
      biome: string;
      latitude?: number | null;
      longitude?: number | null;
      protected_area_overlap?: boolean;
      iucn_redlist_species_count?: number;
      endemic_species_count?: number;
      key_biodiversity_area_overlap_km2?: number;
      assessment_date?: string | null;
      next_review_date?: string | null;
      notes?: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['site_name', 'country', 'biome']);
    const biome = requireEnum(body.biome, 'biome', BIODIVERSITY_BIOME);

    const saved = await this.repo.save(
      this.repo.create({
        organization_id: orgId,
        assessment_number: `BIO-${Date.now().toString(36).toUpperCase()}`,
        site_name: requireString(body.site_name, 'site_name', { min: 2, max: 200 })!,
        country: requireString(body.country, 'country', { min: 2, max: 120 })!,
        biome,
        latitude:
          body.latitude === undefined || body.latitude === null
            ? null
            : requireNumber(body.latitude, 'latitude', { min: -90, max: 90 })!,
        longitude:
          body.longitude === undefined || body.longitude === null
            ? null
            : requireNumber(body.longitude, 'longitude', { min: -180, max: 180 })!,
        protected_area_overlap: Boolean(body.protected_area_overlap),
        iucn_redlist_species_count: Math.trunc(
          requireNumber(body.iucn_redlist_species_count ?? 0, 'iucn_redlist_species_count', {
            min: 0,
          })!,
        ),
        endemic_species_count: Math.trunc(
          requireNumber(body.endemic_species_count ?? 0, 'endemic_species_count', {
            min: 0,
          })!,
        ),
        key_biodiversity_area_overlap_km2: Math.trunc(
          requireNumber(
            body.key_biodiversity_area_overlap_km2 ?? 0,
            'key_biodiversity_area_overlap_km2',
            { min: 0 },
          )!,
        ),
        status: 'screening',
        assessment_date: optionalDate(body.assessment_date, 'assessment_date')
          ? (body.assessment_date as string)
          : null,
        next_review_date: optionalDate(body.next_review_date, 'next_review_date')
          ? (body.next_review_date as string)
          : null,
        notes: requireString(body.notes, 'notes', { max: 4000 }) || null,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'biodiversity.assessment_create',
      resource_type: 'biodiversity_assessment',
      resource_id: saved.id,
      metadata: { site_name: saved.site_name, biome: saved.biome },
    });

    return saved;
  }

  async get(orgId: string, id: string) {
    const assessment = await this.repo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!assessment) throw new NotFoundException('Biodiversity assessment not found');
    return assessment;
  }

  /**
   * Computes the composite impact score from impact factors plus site-level
   * modifiers (protected area overlap, red-list species, KBA overlap) and
   * derives the risk rating. Impact factor scores use a 0-5 severity /
   * magnitude / likelihood scale; the composite is normalised to 0-100.
   */
  private computeImpactScore(assessment: BiodiversityAssessment): number {
    const factors = assessment.impact_factors || [];
    let factorScore = 0;
    if (factors.length > 0) {
      const total = factors.reduce(
        (acc, f) => acc + f.severity * f.magnitude * f.likelihood,
        0,
      );
      const max = factors.length * 125; // 5*5*5 per factor
      factorScore = (total / max) * 70; // factors carry 70% of the weight
    }
    let modifier = 0;
    if (assessment.protected_area_overlap) modifier += 12;
    modifier += Math.min(assessment.iucn_redlist_species_count, 10) * 1.0;
    modifier += Math.min(assessment.endemic_species_count, 10) * 0.6;
    modifier += Math.min(assessment.key_biodiversity_area_overlap_km2, 50) * 0.16;
    return round2(Math.min(100, factorScore + modifier));
  }

  private riskFromScore(score: number): BiodiversityRisk {
    if (score >= 70) return 'critical';
    if (score >= 45) return 'high';
    if (score >= 20) return 'moderate';
    return 'low';
  }

  async addImpactFactor(
    orgId: string,
    id: string,
    actor: any,
    body: BiodiversityImpactFactor,
  ) {
    const assessment = await this.get(orgId, id);
    if (assessment.status === 'archived') {
      throw new BadRequestException('Cannot edit an archived assessment');
    }
    requireFields(body as any, ['factor']);
    const factor: BiodiversityImpactFactor = {
      factor: requireString(body.factor, 'factor', { min: 2, max: 200 })!,
      severity: requireNumber(body.severity, 'severity', { min: 0, max: 5, required: true })!,
      magnitude: requireNumber(body.magnitude, 'magnitude', { min: 0, max: 5, required: true })!,
      likelihood: requireNumber(body.likelihood, 'likelihood', {
        min: 0,
        max: 5,
        required: true,
      })!,
      notes: body.notes ? String(body.notes).slice(0, 2000) : undefined,
    };
    assessment.impact_factors = [...(assessment.impact_factors || []), factor];
    assessment.impact_score = this.computeImpactScore(assessment);
    assessment.risk_rating = this.riskFromScore(assessment.impact_score);
    if (assessment.status === 'screening') assessment.status = 'assessment';
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'biodiversity.impact_factor_add',
      resource_type: 'biodiversity_assessment',
      resource_id: saved.id,
      metadata: { factor: factor.factor, impact_score: saved.impact_score },
    });
    return saved;
  }

  async addDependency(
    orgId: string,
    id: string,
    actor: any,
    body: { dependency: string },
  ) {
    const assessment = await this.get(orgId, id);
    if (assessment.status === 'archived') {
      throw new BadRequestException('Cannot edit an archived assessment');
    }
    requireFields(body as any, ['dependency']);
    const dependency = requireString(body.dependency, 'dependency', {
      min: 2,
      max: 300,
    })!;
    assessment.dependencies = [...(assessment.dependencies || []), dependency];
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'biodiversity.dependency_add',
      resource_type: 'biodiversity_assessment',
      resource_id: saved.id,
      metadata: { dependency },
    });
    return saved;
  }

  async addMitigation(
    orgId: string,
    id: string,
    actor: any,
    body: MitigationMeasure,
  ) {
    const assessment = await this.get(orgId, id);
    if (assessment.status === 'archived') {
      throw new BadRequestException('Cannot edit an archived assessment');
    }
    requireFields(body as any, ['measure', 'type']);
    const type = requireEnum(body.type, 'type', [
      'avoidance',
      'minimisation',
      'rehabilitation',
      'offset',
    ] as const);
    const status = body.status
      ? requireEnum(body.status, 'status', [
          'planned',
          'in_progress',
          'completed',
        ] as const)
      : 'planned';
    const mitigation: MitigationMeasure = {
      measure: requireString(body.measure, 'measure', { min: 2, max: 500 })!,
      type,
      owner: body.owner ? String(body.owner).slice(0, 200) : undefined,
      target_date: body.target_date || null,
      status,
    };
    assessment.mitigation_measures = [
      ...(assessment.mitigation_measures || []),
      mitigation,
    ];
    if (assessment.status === 'assessment' || assessment.status === 'screening') {
      assessment.status = 'mitigation';
    }
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'biodiversity.mitigation_add',
      resource_type: 'biodiversity_assessment',
      resource_id: saved.id,
      metadata: { measure: mitigation.measure, type: mitigation.type },
    });
    return saved;
  }

  async recompute(orgId: string, id: string, actor: any) {
    const assessment = await this.get(orgId, id);
    assessment.impact_score = this.computeImpactScore(assessment);
    assessment.risk_rating = this.riskFromScore(assessment.impact_score);
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'biodiversity.assessment_recompute',
      resource_type: 'biodiversity_assessment',
      resource_id: saved.id,
      metadata: { impact_score: saved.impact_score, risk_rating: saved.risk_rating },
    });
    return saved;
  }

  async transition(
    orgId: string,
    id: string,
    actor: any,
    target: 'assessment' | 'mitigation' | 'monitoring' | 'archived',
  ) {
    const assessment = await this.get(orgId, id);
    const flow: Record<string, string[]> = {
      assessment: ['screening'],
      mitigation: ['assessment', 'screening'],
      monitoring: ['mitigation', 'assessment'],
      archived: ['monitoring', 'mitigation', 'assessment', 'screening'],
    };
    if (!flow[target].includes(assessment.status)) {
      throw new BadRequestException(
        `Cannot transition from ${assessment.status} to ${target}`,
      );
    }
    assessment.status = requireEnum(target, 'status', BIODIVERSITY_STATUS);
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: `biodiversity.assessment_${target}`,
      resource_type: 'biodiversity_assessment',
      resource_id: saved.id,
      metadata: {},
    });
    await this.webhooks?.dispatchEvent(orgId, `biodiversity.assessment_${target}`, {
      assessment_id: saved.id,
      site_name: saved.site_name,
    });
    return saved;
  }

  async summary(orgId: string) {
    const rows = await this.repo.find({ where: { organization_id: orgId } });
    const byBiome: Record<string, number> = {};
    const byRisk: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    let totalImpact = 0;
    let protectedOverlap = 0;
    for (const a of rows) {
      byBiome[a.biome] = (byBiome[a.biome] || 0) + 1;
      byRisk[a.risk_rating] = (byRisk[a.risk_rating] || 0) + 1;
      byStatus[a.status] = (byStatus[a.status] || 0) + 1;
      totalImpact += Number(a.impact_score);
      if (a.protected_area_overlap) protectedOverlap += 1;
    }
    const n = rows.length || 1;
    return {
      total_assessments: rows.length,
      by_biome: byBiome,
      by_risk_rating: byRisk,
      by_status: byStatus,
      avg_impact_score: round2(totalImpact / n),
      protected_area_overlaps: protectedOverlap,
      critical_sites: rows.filter((r) => r.risk_rating === 'critical').length,
      mitigations_planned: rows.reduce(
        (acc, r) => acc + (r.mitigation_measures || []).length,
        0,
      ),
    };
  }
}
