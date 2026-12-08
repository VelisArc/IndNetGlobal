import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  BpmnProcessDefinition,
  BpmnProcessInstance,
  BpmnProcessStatus,
  BpmnEngineType,
} from '../entities';
import {
  CreateProcessDefinitionDto,
  UpdateProcessDefinitionDto,
  ListProcessDefinitionsDto,
  ProcessDefinitionResponseDto,
} from '../dto';

@Injectable()
export class AdvancedWorkflowBpmnService {
  private readonly logger = new Logger(AdvancedWorkflowBpmnService.name);

  constructor(
    @InjectRepository(BpmnProcessDefinition)
    private readonly definitionRepository: Repository<BpmnProcessDefinition>,
    @InjectRepository(BpmnProcessInstance)
    private readonly instanceRepository: Repository<BpmnProcessInstance>,
  ) {}

  async createDefinition(
    dto: CreateProcessDefinitionDto,
    organizationId: string,
    userId: string,
  ): Promise<ProcessDefinitionResponseDto> {
    const existing = await this.definitionRepository.findOne({
      where: {
        organization_id: organizationId,
        process_key: dto.process_key,
      },
    });
    if (existing) {
      throw new BadRequestException(
        `Process definition with key '${dto.process_key}' already exists`,
      );
    }

    const definition = this.definitionRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      engine_type: dto.engine_type ?? BpmnEngineType.NATIVE,
      status: dto.status ?? BpmnProcessStatus.DRAFT,
      forms: dto.forms ?? [],
      variables: dto.variables ?? {},
      event_config: dto.event_config ?? {},
      instance_count: 0,
    });
    const saved = await this.definitionRepository.save(definition);
    return this.toResponse(saved);
  }

  async listDefinitions(
    dto: ListProcessDefinitionsDto,
    organizationId: string,
  ): Promise<{ data: ProcessDefinitionResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.definitionRepository
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(d.name ILIKE :search OR d.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.status) {
      qb.andWhere('d.status = :status', { status: dto.status });
    }

    qb.orderBy('d.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getDefinition(
    id: string,
    organizationId: string,
  ): Promise<ProcessDefinitionResponseDto> {
    const definition = await this.definitionRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!definition) {
      throw new NotFoundException('Process definition not found');
    }
    return this.toResponse(definition);
  }

  async updateDefinition(
    id: string,
    dto: UpdateProcessDefinitionDto,
    organizationId: string,
  ): Promise<ProcessDefinitionResponseDto> {
    const definition = await this.definitionRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!definition) {
      throw new NotFoundException('Process definition not found');
    }
    Object.assign(definition, dto);
    const saved = await this.definitionRepository.save(definition);
    return this.toResponse(saved);
  }

  async deleteDefinition(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const definition = await this.definitionRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!definition) {
      throw new NotFoundException('Process definition not found');
    }
    await this.definitionRepository.remove(definition);
  }

  async startInstance(
    definitionId: string,
    organizationId: string,
    startedById: string,
    variables?: any,
  ): Promise<any> {
    const definition = await this.definitionRepository.findOne({
      where: { id: definitionId, organization_id: organizationId },
    });
    if (!definition) {
      throw new NotFoundException('Process definition not found');
    }
    if (definition.status !== BpmnProcessStatus.ACTIVE) {
      throw new BadRequestException(
        'Only active process definitions can be started',
      );
    }

    const instance = this.instanceRepository.create({
      organization_id: organizationId,
      process_definition_id: definitionId,
      started_by_id: startedById,
      business_key: `instance-${Date.now()}`,
      status: 'running',
      variables: variables ?? {},
      tasks: [],
    });
    const saved = await this.instanceRepository.save(instance);

    await this.definitionRepository.increment(
      { id: definitionId },
      'instance_count',
      1,
    );

    return { instanceId: saved.id, status: saved.status, variables: saved.variables };
  }

  async getStats(organizationId: string): Promise<any> {
    const definitions = await this.definitionRepository.find({
      where: { organization_id: organizationId },
    });
    const instances = await this.instanceRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_definitions: definitions.length,
      by_status: definitions.reduce((acc, d) => {
        acc[d.status] = (acc[d.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_engine: definitions.reduce((acc, d) => {
        acc[d.engine_type] = (acc[d.engine_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_instances: instances.length,
      running_instances: instances.filter((i) => i.status === 'running').length,
      total_instances_started: instances.length,
    };
  }

  private toResponse(
    definition: BpmnProcessDefinition,
  ): ProcessDefinitionResponseDto {
    return {
      id: definition.id,
      organization_id: definition.organization_id,
      created_by_id: definition.created_by_id,
      name: definition.name,
      description: definition.description,
      process_key: definition.process_key,
      version: definition.version,
      engine_type: definition.engine_type,
      status: definition.status,
      bpmn_xml: definition.bpmn_xml,
      forms: definition.forms,
      variables: definition.variables,
      event_config: definition.event_config,
      instance_count: definition.instance_count,
      deployed_at: definition.deployed_at,
      deployment_id: definition.deployment_id,
      created_at: definition.created_at,
      updated_at: definition.updated_at,
    };
  }
}
