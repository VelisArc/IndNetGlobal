import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  PlanningScenario,
  PlanningCollaboration,
  PlanningScenarioStatus,
  PlanningStepStatus,
} from '../entities';
import {
  CreateScenarioDto,
  UpdateScenarioDto,
  ListScenariosDto,
  ScenarioResponseDto,
} from '../dto';

@Injectable()
export class CollaborativePlanningEngineService {
  private readonly logger = new Logger(CollaborativePlanningEngineService.name);

  constructor(
    @InjectRepository(PlanningScenario)
    private readonly scenarioRepository: Repository<PlanningScenario>,
    @InjectRepository(PlanningCollaboration)
    private readonly collaborationRepository: Repository<PlanningCollaboration>,
  ) {}

  async createScenario(
    dto: CreateScenarioDto,
    organizationId: string,
    userId: string,
  ): Promise<ScenarioResponseDto> {
    const steps = dto.steps ?? [];
    const scenario = this.scenarioRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? PlanningScenarioStatus.DRAFT,
      assumptions: dto.assumptions ?? {},
      constraints: dto.constraints ?? {},
      drivers: dto.drivers ?? {},
      scenarios: dto.scenarios ?? [],
      steps: steps,
      results: {},
      comparisons: {},
      total_steps: steps.length,
      completed_steps: 0,
      stakeholders: dto.stakeholders ?? [],
    });
    const saved = await this.scenarioRepository.save(scenario);
    return this.toResponse(saved);
  }

  async listScenarios(
    dto: ListScenariosDto,
    organizationId: string,
  ): Promise<{ data: ScenarioResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.scenarioRepository
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(s.name ILIKE :search OR s.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.scenario_type) {
      qb.andWhere('s.scenario_type = :type', { type: dto.scenario_type });
    }
    if (dto.status) {
      qb.andWhere('s.status = :status', { status: dto.status });
    }

    qb.orderBy('s.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getScenario(
    id: string,
    organizationId: string,
  ): Promise<ScenarioResponseDto> {
    const scenario = await this.scenarioRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!scenario) {
      throw new NotFoundException('Planning scenario not found');
    }
    return this.toResponse(scenario);
  }

  async updateScenario(
    id: string,
    dto: UpdateScenarioDto,
    organizationId: string,
  ): Promise<ScenarioResponseDto> {
    const scenario = await this.scenarioRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!scenario) {
      throw new NotFoundException('Planning scenario not found');
    }
    Object.assign(scenario, dto);
    const saved = await this.scenarioRepository.save(scenario);
    return this.toResponse(saved);
  }

  async deleteScenario(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const scenario = await this.scenarioRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!scenario) {
      throw new NotFoundException('Planning scenario not found');
    }
    await this.scenarioRepository.remove(scenario);
  }

  async addCollaboration(
    scenarioId: string,
    organizationId: string,
    userId: string,
    comment: string,
    annotations?: any,
    tags?: string[],
  ): Promise<any> {
    const scenario = await this.scenarioRepository.findOne({
      where: { id: scenarioId, organization_id: organizationId },
    });
    if (!scenario) {
      throw new NotFoundException('Scenario not found');
    }

    const collaboration = this.collaborationRepository.create({
      organization_id: organizationId,
      scenario_id: scenarioId,
      user_id: userId,
      comment,
      annotations: annotations ?? {},
      tags: tags ?? [],
      upvotes: 0,
      downvotes: 0,
      is_resolved: false,
    });
    const saved = await this.collaborationRepository.save(collaboration);
    return saved;
  }

  async resolveCollaboration(
    collaborationId: string,
    organizationId: string,
    userId: string,
  ): Promise<any> {
    const collaboration = await this.collaborationRepository.findOne({
      where: { id: collaborationId, organization_id: organizationId },
    });
    if (!collaboration) {
      throw new NotFoundException('Collaboration not found');
    }
    collaboration.is_resolved = true;
    collaboration.resolved_at = new Date();
    collaboration.resolved_by_id = userId;
    const saved = await this.collaborationRepository.save(collaboration);
    return saved;
  }

  async voteCollaboration(
    collaborationId: string,
    organizationId: string,
    userId: string,
    isUpvote: boolean,
  ): Promise<any> {
    const collaboration = await this.collaborationRepository.findOne({
      where: { id: collaborationId, organization_id: organizationId },
    });
    if (!collaboration) {
      throw new NotFoundException('Collaboration not found');
    }
    if (isUpvote) {
      collaboration.upvotes += 1;
    } else {
      collaboration.downvotes += 1;
    }
    const saved = await this.collaborationRepository.save(collaboration);
    return saved;
  }

  async getStats(organizationId: string): Promise<any> {
    const scenarios = await this.scenarioRepository.find({
      where: { organization_id: organizationId },
    });
    const collaborations = await this.collaborationRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_scenarios: scenarios.length,
      by_status: scenarios.reduce((acc, s) => {
        acc[s.status] = (acc[s.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: scenarios.reduce((acc, s) => {
        acc[s.scenario_type] = (acc[s.scenario_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_steps: scenarios.reduce((s, x) => s + x.total_steps, 0),
      total_completed_steps: scenarios.reduce(
        (s, x) => s + x.completed_steps,
        0,
      ),
      total_collaborations: collaborations.length,
      total_collaboration_tags: collaborations.reduce(
        (s, c) => s + c.tags.length,
        0,
      ),
      resolved_collaborations: collaborations.filter(
        (c) => c.is_resolved,
      ).length,
      avg_steps_per_scenario:
        scenarios.length > 0
          ? Math.round(
              (scenarios.reduce((s, x) => s + x.total_steps, 0) /
                scenarios.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(scenario: PlanningScenario): ScenarioResponseDto {
    return {
      id: scenario.id,
      organization_id: scenario.organization_id,
      created_by_id: scenario.created_by_id,
      name: scenario.name,
      description: scenario.description,
      scenario_type: scenario.scenario_type,
      status: scenario.status,
      period_start: scenario.period_start,
      period_end: scenario.period_end,
      assumptions: scenario.assumptions,
      constraints: scenario.constraints,
      drivers: scenario.drivers,
      scenarios: scenario.scenarios,
      steps: scenario.steps,
      results: scenario.results,
      comparisons: scenario.comparisons,
      total_steps: scenario.total_steps,
      completed_steps: scenario.completed_steps,
      stakeholders: scenario.stakeholders,
      approved_by_id: scenario.approved_by_id,
      approved_at: scenario.approved_at,
      created_at: scenario.created_at,
      updated_at: scenario.updated_at,
    };
  }
}
