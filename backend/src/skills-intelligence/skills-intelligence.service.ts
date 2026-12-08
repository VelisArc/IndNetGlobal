import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';

import { AuditService } from '../audit/audit.service';

import {
  SiSkillInventory,
  ProficiencyLevel,
  SiGig,
  GigStatus,
  GigApplicationStatus,
  SiGigApplication,
  SiCareerPath,
  EmployeeSkill,
  GigRequirement,
  MatchScoreBand,
  TalentMatch,
} from './entities';
import {
  UpsertSkillInventoryDto,
  SkillInventoryQueryDto,
  CreateGigDto,
  UpdateGigDto,
  ApplyToGigDto,
  ReviewApplicationDto,
  SelectGigUserDto,
  GigQueryDto,
  CreateCareerPathDto,
  TalentSearchDto,
} from './dto/skills-intelligence.dto';

export interface SkillInventoryListResult {
  items: SiSkillInventory[];
  total: number;
  page: number;
  limit: number;
}

export interface GigListResult {
  items: SiGig[];
  total: number;
  page: number;
  limit: number;
}

export interface GigApplicationListResult {
  items: SiGigApplication[];
  total: number;
  page: number;
  limit: number;
}

export interface CareerPathReadiness {
  readiness_score: number;
  gap_count: number;
  matched_skills: number;
  missing_skills: string[];
}

const PROFICIENCY_ORDER: Record<ProficiencyLevel, number> = {
  novice: 0,
  beginner: 1,
  intermediate: 2,
  advanced: 3,
  expert: 4,
};

@Injectable()
export class SkillsIntelligenceService {
  private readonly logger = new Logger(SkillsIntelligenceService.name);

  constructor(
    @InjectRepository(SiSkillInventory)
    private readonly skillRepo: Repository<SiSkillInventory>,
    @InjectRepository(SiGig)
    private readonly gigRepo: Repository<SiGig>,
    @InjectRepository(SiGigApplication)
    private readonly applicationRepo: Repository<SiGigApplication>,
    @InjectRepository(SiCareerPath)
    private readonly careerPathRepo: Repository<SiCareerPath>,
    private readonly auditService: AuditService,
  ) {}

  async upsertSkillInventory(
    organizationId: string,
    userId: string,
    data: UpsertSkillInventoryDto,
  ) {
    let inventory = await this.skillRepo.findOne({
      where: { organization_id: organizationId, user_id: userId },
    });

    const skillCount = data.skills?.length ?? 0;

    if (!inventory) {
      inventory = this.skillRepo.create({
        organization_id: organizationId,
        user_id: userId,
        skills: data.skills ?? [],
        skill_count: skillCount,
        skill_taxonomy: data.skill_taxonomy ?? [],
        bio: data.bio,
        headline: data.headline,
        work_preferences: data.work_preferences,
        last_updated_by_user: new Date(),
      });
    } else {
      Object.assign(inventory, {
        skills: data.skills ?? [],
        skill_count: skillCount,
        skill_taxonomy: data.skill_taxonomy ?? inventory.skill_taxonomy,
        bio: data.bio ?? inventory.bio,
        headline: data.headline ?? inventory.headline,
        work_preferences: data.work_preferences ?? inventory.work_preferences,
        last_updated_by_user: new Date(),
      });
    }

    const saved = await this.skillRepo.save(inventory);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'si_skill_inventory_upserted',
      resource_type: 'si_skill_inventory',
      resource_id: saved.id,
      metadata: { skill_count: saved.skill_count },
    });

    return saved;
  }

  async getSkillInventory(organizationId: string, userId: string) {
    const inventory = await this.skillRepo.findOne({
      where: { organization_id: organizationId, user_id: userId },
    });
    if (!inventory) {
      throw new NotFoundException('Skill inventory not found for this user');
    }
    return inventory;
  }

  async listSkillInventories(
    organizationId: string,
    query: SkillInventoryQueryDto,
  ): Promise<SkillInventoryListResult> {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20)));
    const skip = (page - 1) * limit;

    const where: any = { organization_id: organizationId };
    if (query.user_id) where.user_id = query.user_id;

    const [items, total] = await this.skillRepo.findAndCount({
      where,
      order: { updated_at: 'DESC' },
      skip,
      take: limit,
    });

    // Filter by skill name / type / proficiency in-memory (JSONB contains)
    let filtered = items;
    if (query.skill_name || query.skill_type || query.min_proficiency) {
      filtered = items.filter((inv) => {
        return (inv.skills || []).some((s: EmployeeSkill) => {
          if (query.skill_name && !s.skill_name.toLowerCase().includes(query.skill_name!.toLowerCase())) return false;
          if (query.skill_type && s.skill_type !== query.skill_type) return false;
          if (query.min_proficiency) {
            return PROFICIENCY_ORDER[s.proficiency] >= PROFICIENCY_ORDER[query.min_proficiency];
          }
          return true;
        });
      });
    }

    return { items: filtered, total: filtered.length, page, limit };
  }

  async searchTalent(organizationId: string, userId: string, data: TalentSearchDto): Promise<TalentMatch[]> {
    const inventories = await this.skillRepo.find({
      where: { organization_id: organizationId },
    });

    const targetSkill = data.skill_name.toLowerCase();
    const minLevel = data.min_proficiency;

    const matches: TalentMatch[] = [];

    for (const inv of inventories) {
      if (inv.user_id === userId) continue;
      const skills = inv.skills || [];
      const matching = skills.filter((s: EmployeeSkill) =>
        s.skill_name.toLowerCase().includes(targetSkill),
      );
      if (matching.length === 0) continue;

      let score = 0;
      const matchedSkills: string[] = [];
      const missingSkills: string[] = [];

      for (const m of matching) {
        matchedSkills.push(m.skill_name);
        const levelScore = PROFICIENCY_ORDER[m.proficiency];
        const minLevelScore = minLevel ? PROFICIENCY_ORDER[minLevel] : 0;
        const levelBonus = minLevel ? Math.min(levelScore / Math.max(minLevelScore, 1), 1) : 1;
        score += 40 * levelBonus + 30 * Math.min((m.years_of_experience || 0) / 5, 1) + 30 * (m.certified ? 1 : 0);
      }

      score = Math.round(Math.min(score / matching.length, 100));
      const band = this.scoreToBand(score);

      if (data.min_proficiency) {
        const allMeetMin = matching.every((m) =>
          PROFICIENCY_ORDER[m.proficiency] >= PROFICIENCY_ORDER[data.min_proficiency],
        );
        if (!allMeetMin) missingSkills.push(`${data.skill_name} (below ${data.min_proficiency})`);
      }

      matches.push({
        user_id: inv.user_id,
        user_name: '',
        match_score: score,
        band,
        matched_skills: matchedSkills,
        missing_skills: missingSkills,
        availability: inv.work_preferences?.hybrid || inv.work_preferences?.remote ? 'flexible' : 'onsite',
      });
    }

    matches.sort((a, b) => b.match_score - a.match_score);
    return matches.slice(0, Number(data.limit ?? 20));
  }

  private scoreToBand(score: number): MatchScoreBand {
    if (score >= 85) return MatchScoreBand.EXCELLENT;
    if (score >= 65) return MatchScoreBand.GOOD;
    if (score >= 40) return MatchScoreBand.FAIR;
    return MatchScoreBand.POOR;
  }

  async createGig(organizationId: string, ownerUserId: string, data: CreateGigDto) {
    const gig = this.gigRepo.create({
      organization_id: organizationId,
      owner_user_id: ownerUserId,
      title: data.title,
      description: data.description,
      department: data.department,
      requirements: data.requirements ?? [],
      required_skills: data.required_skills ?? [],
      status: GigStatus.OPEN,
      effort: data.effort ?? { hours_estimate: 40, duration_weeks: 2, level: 'mid' },
      start_date: data.start_date ? new Date(data.start_date) : null,
      end_date: data.end_date ? new Date(data.end_date) : null,
      compensation: data.compensation,
      application_count: 0,
    });

    const saved = await this.gigRepo.save(gig);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: ownerUserId,
      action: 'si_gig_created',
      resource_type: 'si_gig',
      resource_id: saved.id,
      metadata: { title: data.title, department: data.department },
    });

    return saved;
  }

  async listGigs(organizationId: string, query: GigQueryDto): Promise<GigListResult> {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20)));
    const skip = (page - 1) * limit;

    const where: any = { organization_id: organizationId };
    if (query.status) where.status = query.status;
    if (query.department) where.department = query.department;
    if (query.owner_user_id) where.owner_user_id = query.owner_user_id;

    const [items, total] = await this.gigRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip,
      take: limit,
    });

    return { items, total, page, limit };
  }

  async getGig(organizationId: string, gigId: string) {
    const gig = await this.gigRepo.findOne({
      where: { id: gigId, organization_id: organizationId },
      relations: ['applications'],
    });
    if (!gig) {
      throw new NotFoundException('Gig not found');
    }
    return gig;
  }

  async updateGig(organizationId: string, gigId: string, userId: string, data: UpdateGigDto) {
    const gig = await this.gigRepo.findOne({
      where: { id: gigId, organization_id: organizationId },
    });
    if (!gig) {
      throw new NotFoundException('Gig not found');
    }
    if (gig.owner_user_id !== userId) {
      throw new ForbiddenException('Only the gig owner can update this gig');
    }
    if (gig.status === GigStatus.CLOSED || gig.status === GigStatus.COMPLETED) {
      throw new BadRequestException('Cannot update a closed or completed gig');
    }

    Object.assign(gig, {
      ...data,
      updated_at: new Date(),
    });
    const saved = await this.gigRepo.save(gig);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'si_gig_updated',
      resource_type: 'si_gig',
      resource_id: saved.id,
      metadata: { fields: Object.keys(data) },
    });

    return saved;
  }

  async closeGig(organizationId: string, gigId: string, userId: string) {
    const gig = await this.gigRepo.findOne({
      where: { id: gigId, organization_id: organizationId },
    });
    if (!gig) {
      throw new NotFoundException('Gig not found');
    }
    if (gig.owner_user_id !== userId) {
      throw new ForbiddenException('Only the gig owner can close this gig');
    }
    gig.status = GigStatus.CLOSED;
    gig.closed_at = new Date();
    const saved = await this.gigRepo.save(gig);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'si_gig_closed',
      resource_type: 'si_gig',
      resource_id: saved.id,
    });

    return saved;
  }

  async applyToGig(organizationId: string, gigId: string, userId: string, data: ApplyToGigDto) {
    const gig = await this.gigRepo.findOne({
      where: { id: gigId, organization_id: organizationId },
    });
    if (!gig) {
      throw new NotFoundException('Gig not found');
    }
    if (gig.status !== GigStatus.OPEN) {
      throw new BadRequestException('This gig is not open for applications');
    }
    if (gig.owner_user_id === userId) {
      throw new BadRequestException('You cannot apply to your own gig');
    }

    const existing = await this.applicationRepo.findOne({
      where: { gig_id: gigId, user_id: userId },
    });
    if (existing) {
      throw new BadRequestException('You have already applied to this gig');
    }

    const inventory = await this.skillRepo.findOne({
      where: { organization_id: organizationId, user_id: userId },
    });
    const matchScore = inventory ? this.computeMatchScore(gig, inventory.skills || []) : 0;

    const application = this.applicationRepo.create({
      organization_id: organizationId,
      gig_id: gigId,
      user_id: userId,
      status: GigApplicationStatus.APPLIED,
      cover_letter: data.cover_letter,
      matched_skills: data.matched_skills ?? [],
      match_score: matchScore,
      proposed: data.proposed,
    });

    const saved = await this.applicationRepo.save(application);

    gig.application_count = (gig.application_count || 0) + 1;
    await this.gigRepo.save(gig);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'si_gig_application_created',
      resource_type: 'si_gig',
      resource_id: gigId,
      metadata: { match_score: matchScore },
    });

    return saved;
  }

  async listApplications(organizationId: string, gigId: string): Promise<GigApplicationListResult> {
    const items = await this.applicationRepo.find({
      where: { gig_id: gigId, organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
    return { items, total: items.length, page: 1, limit: items.length };
  }

  async reviewApplication(
    organizationId: string,
    gigId: string,
    applicationId: string,
    userId: string,
    data: ReviewApplicationDto,
  ) {
    const gig = await this.gigRepo.findOne({
      where: { id: gigId, organization_id: organizationId },
    });
    if (!gig) {
      throw new NotFoundException('Gig not found');
    }
    if (gig.owner_user_id !== userId) {
      throw new ForbiddenException('Only the gig owner can review applications');
    }

    const application = await this.applicationRepo.findOne({
      where: { id: applicationId, gig_id: gigId, organization_id: organizationId },
    });
    if (!application) {
      throw new NotFoundException('Application not found');
    }

    application.status = data.status;
    application.review_notes = data.review_notes;
    application.reviewed_at = new Date();
    if (data.status === GigApplicationStatus.ACCEPTED) {
      application.accepted_at = new Date();
      gig.selected_user_id = application.user_id;
      gig.status = GigStatus.IN_PROGRESS;
      await this.gigRepo.save(gig);
    }

    const saved = await this.applicationRepo.save(application);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'si_gig_application_reviewed',
      resource_type: 'si_gig_application',
      resource_id: applicationId,
      metadata: { status: data.status, gig_id: gigId },
    });

    return saved;
  }

  async selectGigUser(organizationId: string, gigId: string, userId: string, data: SelectGigUserDto) {
    return this.reviewApplication(organizationId, gigId, data.user_id, userId, {
      status: GigApplicationStatus.ACCEPTED,
      review_notes: 'Selected for gig',
    });
  }

  async getMyApplications(organizationId: string, userId: string) {
    return this.applicationRepo.find({
      where: { organization_id: organizationId, user_id: userId },
      order: { created_at: 'DESC' },
    });
  }

  async createCareerPath(organizationId: string, userId: string, data: CreateCareerPathDto) {
    let path = await this.careerPathRepo.findOne({
      where: { organization_id: organizationId, user_id: userId },
    });

    const readiness = this.computeReadiness(data.gap_skills);

    if (!path) {
      path = this.careerPathRepo.create({
        organization_id: organizationId,
        user_id: userId,
        target_role: data.target_role,
        current_role: data.current_role,
        gap_skills: data.gap_skills,
        recommended_learning: data.recommended_learning ?? [],
        readiness_score: readiness.readiness_score,
        milestones: data.milestones ?? [],
      });
    } else {
      Object.assign(path, {
        target_role: data.target_role,
        current_role: data.current_role ?? path.current_role,
        gap_skills: data.gap_skills,
        recommended_learning: data.recommended_learning ?? path.recommended_learning,
        readiness_score: readiness.readiness_score,
        milestones: data.milestones ?? path.milestones,
      });
    }

    const saved = await this.careerPathRepo.save(path);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'si_career_path_created',
      resource_type: 'si_career_path',
      resource_id: saved.id,
      metadata: { target_role: data.target_role, readiness_score: saved.readiness_score },
    });

    return saved;
  }

  async getCareerPath(organizationId: string, userId: string) {
    const path = await this.careerPathRepo.findOne({
      where: { organization_id: organizationId, user_id: userId },
    });
    if (!path) {
      throw new NotFoundException('Career path not found for this user');
    }
    return path;
  }

  async getDashboard(organizationId: string) {
    const [skillInventories, skillTotal] = await this.skillRepo.findAndCount({
      where: { organization_id: organizationId },
    });
    const [gigs, gigTotal] = await this.gigRepo.findAndCount({
      where: { organization_id: organizationId },
    });
    const [applications, appTotal] = await this.applicationRepo.findAndCount({
      where: { organization_id: organizationId },
    });

    const gigsByStatus: Record<string, number> = {};
    for (const g of gigs) gigsByStatus[g.status] = (gigsByStatus[g.status] || 0) + 1;

    const appsByStatus: Record<string, number> = {};
    for (const a of applications) appsByStatus[a.status] = (appsByStatus[a.status] || 0) + 1;

    const topSkills: Record<string, number> = {};
    for (const inv of skillInventories) {
      for (const s of inv.skills || []) {
        topSkills[s.skill_name] = (topSkills[s.skill_name] || 0) + 1;
      }
    }
    const topSkillsList = Object.entries(topSkills)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([skill, count]) => ({ skill, count }));

    return {
      total_skill_inventories: skillTotal,
      total_gigs: gigTotal,
      total_applications: appTotal,
      gigs_by_status: gigsByStatus,
      applications_by_status: appsByStatus,
      top_skills: topSkillsList,
    };
  }

  private computeMatchScore(gig: SiGig, skills: EmployeeSkill[]): number {
    if (!gig.requirements || gig.requirements.length === 0) return 0;
    let score = 0;
    for (const req of gig.requirements) {
      const userSkill = skills.find((s) => s.skill_name.toLowerCase() === req.skill_name.toLowerCase());
      if (userSkill) {
        const levelScore = PROFICIENCY_ORDER[userSkill.proficiency];
        const minLevelScore = PROFICIENCY_ORDER[req.min_proficiency];
        score += (req.weight / 100) * Math.min(levelScore / Math.max(minLevelScore, 1), 1) * 100;
      }
    }
    return Math.round(Math.min(score, 100));
  }

  private computeReadiness(
    gapSkills: Array<{ skill_name: string; current_level: ProficiencyLevel; target_level: ProficiencyLevel }>,
  ): CareerPathReadiness {
    if (!gapSkills || gapSkills.length === 0) {
      return { readiness_score: 100, gap_count: 0, matched_skills: 0, missing_skills: [] };
    }
    const missing = gapSkills.filter((g) => PROFICIENCY_ORDER[g.current_level] < PROFICIENCY_ORDER[g.target_level]);
    const matched = gapSkills.length - missing.length;
    const readiness = gapSkills.length > 0 ? Math.round((matched / gapSkills.length) * 100) : 100;
    return {
      readiness_score: readiness,
      gap_count: missing.length,
      matched_skills: matched,
      missing_skills: missing.map((g) => g.skill_name),
    };
  }
}
