import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, Like } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import {
  CustomerJourney,
  JourneyStep,
  JourneyParticipant,
  JourneyTemplate,
  JourneySegment,
  JourneyAnalytics,
  JourneyStepAnalytics,
  JourneyABTest,
  JourneyPersonalizationRule,
  JourneyStatus,
  JourneyStepType,
  ParticipantStatus,
} from '../entities/customer-journey.entity';
import {
  CreateJourneyDto,
  UpdateJourneyDto,
  JourneyFilterDto,
  CreateJourneyStepDto,
  UpdateJourneyStepDto,
  ReorderStepsDto,
  AddParticipantDto,
  BulkAddParticipantsDto,
  ParticipantFilterDto,
  UpdateParticipantDto,
  CreateTemplateDto,
  UpdateTemplateDto,
  TemplateFilterDto,
  CreateSegmentDto,
  UpdateSegmentDto,
  CreateABTestDto,
  UpdateABTestDto,
  CreatePersonalizationRuleDto,
  UpdatePersonalizationRuleDto,
  AnalyticsFilterDto,
} from '../dto/customer-journey.dto';
import { Organization, User } from '../../iam/entities';

@Injectable()
export class CustomerJourneyService {
  constructor(
    @InjectRepository(CustomerJourney)
    private readonly journeyRepository: Repository<CustomerJourney>,
    @InjectRepository(JourneyStep)
    private readonly stepRepository: Repository<JourneyStep>,
    @InjectRepository(JourneyParticipant)
    private readonly participantRepository: Repository<JourneyParticipant>,
    @InjectRepository(JourneyTemplate)
    private readonly templateRepository: Repository<JourneyTemplate>,
    @InjectRepository(JourneySegment)
    private readonly segmentRepository: Repository<JourneySegment>,
    @InjectRepository(JourneyAnalytics)
    private readonly analyticsRepository: Repository<JourneyAnalytics>,
    @InjectRepository(JourneyStepAnalytics)
    private readonly stepAnalyticsRepository: Repository<JourneyStepAnalytics>,
    @InjectRepository(JourneyABTest)
    private readonly abTestRepository: Repository<JourneyABTest>,
    @InjectRepository(JourneyPersonalizationRule)
    private readonly personalizationRepository: Repository<JourneyPersonalizationRule>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  // ==================== JOURNEYS ====================

  async createJourney(
    organizationId: string,
    userId: string,
    dto: CreateJourneyDto,
  ): Promise<CustomerJourney> {
    const journey = this.journeyRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
    });

    const savedJourney = await this.journeyRepository.save(journey);

    this.eventEmitter.emit('journey.created', {
      journeyId: savedJourney.id,
      organizationId,
      createdBy: userId,
    });

    return savedJourney;
  }

  async getJourneyById(id: string, organizationId: string): Promise<CustomerJourney> {
    const journey = await this.journeyRepository.findOne({
      where: { id, organizationId },
      relations: ['organization', 'steps', 'participants', 'analytics'],
    });

    if (!journey) {
      throw new NotFoundException(`Journey with ID ${id} not found`);
    }

    return journey;
  }

  async getJourneys(
    organizationId: string,
    filter: JourneyFilterDto,
  ): Promise<{ journeys: CustomerJourney[]; total: number }> {
    const queryBuilder = this.journeyRepository
      .createQueryBuilder('journey')
      .leftJoinAndSelect('journey.steps', 'steps')
      .where('journey.organizationId = :organizationId', { organizationId });

    if (filter.status) {
      queryBuilder.andWhere('journey.status = :status', { status: filter.status });
    }

    if (filter.isTemplate !== undefined) {
      queryBuilder.andWhere('journey.isTemplate = :isTemplate', { isTemplate: filter.isTemplate });
    }

    if (filter.templateId) {
      queryBuilder.andWhere('journey.templateId = :templateId', { templateId: filter.templateId });
    }

    if (filter.createdBy) {
      queryBuilder.andWhere('journey.createdBy = :createdBy', { createdBy: filter.createdBy });
    }

    if (filter.startDate) {
      queryBuilder.andWhere('journey.createdAt >= :startDate', { startDate: filter.startDate });
    }

    if (filter.endDate) {
      queryBuilder.andWhere('journey.createdAt <= :endDate', { endDate: filter.endDate });
    }

    const total = await queryBuilder.getCount();

    const page = filter.page || 1;
    const limit = filter.limit || 20;

    const journeys = await queryBuilder
      .orderBy(`journey.${filter.sortBy || 'createdAt'}`, filter.sortOrder || 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { journeys, total };
  }

  async updateJourney(
    id: string,
    organizationId: string,
    dto: UpdateJourneyDto,
  ): Promise<CustomerJourney> {
    const journey = await this.getJourneyById(id, organizationId);

    if (journey.status === JourneyStatus.ACTIVE && dto.status !== JourneyStatus.ACTIVE) {
      // Allow pausing/stopping active journeys
    } else if ([JourneyStatus.COMPLETED, JourneyStatus.ARCHIVED].includes(journey.status)) {
      throw new BadRequestException('Cannot update completed or archived journey');
    }

    Object.assign(journey, dto);
    journey.updatedBy = dto.status === JourneyStatus.ACTIVE ? 'system' : journey.updatedBy;

    if (dto.status === JourneyStatus.ACTIVE && journey.status !== JourneyStatus.ACTIVE) {
      journey.activatedAt = new Date();
      journey.version += 1;
    } else if (dto.status === JourneyStatus.PAUSED) {
      journey.pausedAt = new Date();
    } else if (dto.status === JourneyStatus.COMPLETED) {
      journey.completedAt = new Date();
    }

    return this.journeyRepository.save(journey);
  }

  async activateJourney(id: string, organizationId: string): Promise<CustomerJourney> {
    return this.updateJourney(id, organizationId, { status: JourneyStatus.ACTIVE });
  }

  async pauseJourney(id: string, organizationId: string): Promise<CustomerJourney> {
    return this.updateJourney(id, organizationId, { status: JourneyStatus.PAUSED });
  }

  async archiveJourney(id: string, organizationId: string): Promise<CustomerJourney> {
    return this.updateJourney(id, organizationId, { status: JourneyStatus.ARCHIVED });
  }

  async duplicateJourney(
    id: string,
    organizationId: string,
    userId: string,
    name?: string,
  ): Promise<CustomerJourney> {
    const journey = await this.getJourneyById(id, organizationId);
    const steps = await this.stepRepository.find({
      where: { journeyId: id },
      order: { orderIndex: 'ASC' },
    });

    const newJourney = this.journeyRepository.create({
      name: name || `${journey.name} (Copy)`,
      description: journey.description,
      organizationId,
      createdBy: userId,
      trigger: journey.trigger,
      settings: journey.settings,
      entryCriteria: journey.entryCriteria,
      exitCriteria: journey.exitCriteria,
      goals: journey.goals,
      tags: journey.tags,
      isTemplate: false,
      templateId: journey.templateId,
    });

    const savedJourney = await this.journeyRepository.save(newJourney);

    // Duplicate steps
    for (const step of steps) {
      const newStep = this.stepRepository.create({
        journeyId: savedJourney.id,
        name: step.name,
        description: step.description,
        stepType: step.stepType,
        orderIndex: step.orderIndex,
        config: step.config,
        actionConfig: step.actionConfig,
        conditionConfig: step.conditionConfig,
        waitConfig: step.waitConfig,
        splitConfig: step.splitConfig,
        connections: step.connections,
        errorHandling: step.errorHandling,
        isActive: step.isActive,
      });
      await this.stepRepository.save(newStep);
    }

    return this.getJourneyById(savedJourney.id, organizationId);
  }

  async deleteJourney(id: string, organizationId: string): Promise<void> {
    const journey = await this.getJourneyById(id, organizationId);

    if (journey.status === JourneyStatus.ACTIVE) {
      throw new BadRequestException('Cannot delete active journey; pause or archive first');
    }

    await this.journeyRepository.remove(journey);
  }

  // ==================== JOURNEY STEPS ====================

  async addStep(
    journeyId: string,
    organizationId: string,
    dto: CreateJourneyStepDto,
  ): Promise<JourneyStep> {
    const journey = await this.getJourneyById(journeyId, organizationId);

    const step = this.stepRepository.create({
      ...dto,
      journeyId,
    });

    return this.stepRepository.save(step);
  }

  async getSteps(journeyId: string, organizationId: string): Promise<JourneyStep[]> {
    await this.getJourneyById(journeyId, organizationId);

    return this.stepRepository.find({
      where: { journeyId },
      order: { orderIndex: 'ASC' },
    });
  }

  async getStepById(stepId: string, organizationId: string): Promise<JourneyStep> {
    const step = await this.stepRepository.findOne({
      where: { id: stepId, journey: { organizationId } },
      relations: ['journey'],
    });

    if (!step) {
      throw new NotFoundException(`Step with ID ${stepId} not found`);
    }

    return step;
  }

  async updateStep(
    stepId: string,
    organizationId: string,
    dto: UpdateJourneyStepDto,
  ): Promise<JourneyStep> {
    const step = await this.getStepById(stepId, organizationId);
    Object.assign(step, dto);
    return this.stepRepository.save(step);
  }

  async reorderSteps(
    journeyId: string,
    organizationId: string,
    dto: ReorderStepsDto,
  ): Promise<void> {
    await this.getJourneyById(journeyId, organizationId);

    for (const stepUpdate of dto.steps) {
      await this.stepRepository.update(
        { id: stepUpdate.id, journeyId },
        { orderIndex: stepUpdate.orderIndex },
      );
    }
  }

  async deleteStep(stepId: string, organizationId: string): Promise<void> {
    const step = await this.getStepById(stepId, organizationId);
    await this.stepRepository.remove(step);
  }

  // ==================== PARTICIPANTS ====================

  async addParticipant(
    journeyId: string,
    organizationId: string,
    dto: AddParticipantDto,
  ): Promise<JourneyParticipant> {
    const journey = await this.getJourneyById(journeyId, organizationId);

    if (journey.status !== JourneyStatus.ACTIVE) {
      throw new BadRequestException('Can only add participants to active journeys');
    }

    // Check if participant already exists
    const existing = await this.participantRepository.findOne({
      where: { journeyId, contactId: dto.contactId },
    });

    if (existing) {
      throw new BadRequestException('Participant already exists in this journey');
    }

    // Find entry step
    const entryStep = await this.stepRepository.findOne({
      where: { journeyId, stepType: JourneyStepType.TRIGGER, isActive: true },
      order: { orderIndex: 'ASC' },
    });

    const participant = this.participantRepository.create({
      journeyId,
      contactId: dto.contactId,
      contactEmail: dto.contactEmail,
      contactPhone: dto.contactPhone,
      contactAttributes: dto.contactAttributes,
      variables: dto.variables || {},
      currentStepId: entryStep?.id,
      status: ParticipantStatus.ACTIVE,
      enteredAt: new Date(),
      lastActivityAt: new Date(),
      stepHistory: entryStep ? [{
        stepId: entryStep.id,
        stepName: entryStep.name,
        enteredAt: new Date(),
        status: 'entered',
      }] : [],
    });

    const savedParticipant = await this.participantRepository.save(participant);

    this.eventEmitter.emit('journey.participant.added', {
      participantId: savedParticipant.id,
      journeyId,
      contactId: dto.contactId,
      organizationId,
    });

    return savedParticipant;
  }

  async bulkAddParticipants(
    journeyId: string,
    organizationId: string,
    dto: BulkAddParticipantsDto,
  ): Promise<JourneyParticipant[]> {
    const journey = await this.getJourneyById(journeyId, organizationId);

    if (journey.status !== JourneyStatus.ACTIVE) {
      throw new BadRequestException('Can only add participants to active journeys');
    }

    const entryStep = await this.stepRepository.findOne({
      where: { journeyId, stepType: JourneyStepType.TRIGGER, isActive: true },
      order: { orderIndex: 'ASC' },
    });

    const participants = dto.participants.map((p) =>
      this.participantRepository.create({
        journeyId,
        contactId: p.contactId,
        contactEmail: p.contactEmail,
        contactPhone: p.contactPhone,
        contactAttributes: p.contactAttributes,
        variables: p.variables || {},
        currentStepId: entryStep?.id,
        status: ParticipantStatus.ACTIVE,
        enteredAt: new Date(),
        lastActivityAt: new Date(),
        stepHistory: entryStep ? [{
          stepId: entryStep.id,
          stepName: entryStep.name,
          enteredAt: new Date(),
          status: 'entered',
        }] : [],
      }),
    );

    return this.participantRepository.save(participants);
  }

  async getParticipants(
    journeyId: string,
    organizationId: string,
    filter: ParticipantFilterDto,
  ): Promise<{ participants: JourneyParticipant[]; total: number }> {
    await this.getJourneyById(journeyId, organizationId);

    const queryBuilder = this.participantRepository
      .createQueryBuilder('participant')
      .where('participant.journeyId = :journeyId', { journeyId });

    if (filter.status) {
      queryBuilder.andWhere('participant.status = :status', { status: filter.status });
    }

    if (filter.contactId) {
      queryBuilder.andWhere('participant.contactId = :contactId', { contactId: filter.contactId });
    }

    if (filter.currentStepId) {
      queryBuilder.andWhere('participant.currentStepId = :currentStepId', { currentStepId: filter.currentStepId });
    }

    if (filter.startDate) {
      queryBuilder.andWhere('participant.createdAt >= :startDate', { startDate: filter.startDate });
    }

    if (filter.endDate) {
      queryBuilder.andWhere('participant.createdAt <= :endDate', { endDate: filter.endDate });
    }

    const total = await queryBuilder.getCount();

    const page = filter.page || 1;
    const limit = filter.limit || 20;

    const participants = await queryBuilder
      .orderBy(`participant.${filter.sortBy || 'createdAt'}`, filter.sortOrder || 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { participants, total };
  }

  async getParticipantById(
    participantId: string,
    organizationId: string,
  ): Promise<JourneyParticipant> {
    const participant = await this.participantRepository.findOne({
      where: { id: participantId, journey: { organizationId } },
      relations: ['journey', 'currentStep'],
    });

    if (!participant) {
      throw new NotFoundException(`Participant with ID ${participantId} not found`);
    }

    return participant;
  }

  async updateParticipant(
    participantId: string,
    organizationId: string,
    dto: UpdateParticipantDto,
  ): Promise<JourneyParticipant> {
    const participant = await this.getParticipantById(participantId, organizationId);

    if (dto.status) {
      participant.status = dto.status;
      if (dto.status === ParticipantStatus.COMPLETED) {
        participant.completedAt = new Date();
      } else if (dto.status === ParticipantStatus.EXITED) {
        participant.exitedAt = new Date();
        participant.exitReason = dto.exitReason ?? '';
      }
    }

    if (dto.currentStepId) {
      participant.currentStepId = dto.currentStepId;
    }

    if (dto.variables) {
      participant.variables = { ...participant.variables, ...dto.variables };
    }

    participant.lastActivityAt = new Date();
    return this.participantRepository.save(participant);
  }

  async advanceParticipant(
    participantId: string,
    organizationId: string,
    nextStepId: string,
  ): Promise<JourneyParticipant> {
    const participant = await this.getParticipantById(participantId, organizationId);

    if (participant.status !== ParticipantStatus.ACTIVE) {
      throw new BadRequestException('Can only advance active participants');
    }

    const nextStep = await this.stepRepository.findOne({
      where: { id: nextStepId, journeyId: participant.journeyId },
    });

    if (!nextStep) {
      throw new NotFoundException(`Next step with ID ${nextStepId} not found`);
    }

    // Add to step history
    participant.stepHistory.push({
      stepId: nextStep.id,
      stepName: nextStep.name,
      enteredAt: new Date(),
      status: 'entered',
    });

    participant.currentStepId = nextStepId;
    participant.lastActivityAt = new Date();

    return this.participantRepository.save(participant);
  }

  async removeParticipant(
    participantId: string,
    organizationId: string,
  ): Promise<void> {
    const participant = await this.getParticipantById(participantId, organizationId);
    await this.participantRepository.remove(participant);
  }

  // ==================== TEMPLATES ====================

  async createTemplate(
    organizationId: string,
    userId: string,
    dto: CreateTemplateDto,
  ): Promise<JourneyTemplate> {
    const template = this.templateRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
    });

    return this.templateRepository.save(template);
  }

  async getTemplateById(id: string, organizationId: string): Promise<JourneyTemplate> {
    const template = await this.templateRepository.findOne({
      where: { id, organizationId },
      relations: ['organization'],
    });

    if (!template) {
      throw new NotFoundException(`Template with ID ${id} not found`);
    }

    return template;
  }

  async getTemplates(
    organizationId: string,
    filter: TemplateFilterDto,
  ): Promise<{ templates: JourneyTemplate[]; total: number }> {
    const queryBuilder = this.templateRepository
      .createQueryBuilder('template')
      .where('template.organizationId = :organizationId', { organizationId });

    if (filter.category) {
      queryBuilder.andWhere('template.category = :category', { category: filter.category });
    }

    if (filter.isPublic !== undefined) {
      queryBuilder.andWhere('template.isPublic = :isPublic', { isPublic: filter.isPublic });
    }

    if (filter.isActive !== undefined) {
      queryBuilder.andWhere('template.isActive = :isActive', { isActive: filter.isActive });
    }

    const total = await queryBuilder.getCount();

    const page = filter.page || 1;
    const limit = filter.limit || 20;

    const templates = await queryBuilder
      .orderBy('template.usageCount', 'DESC')
      .addOrderBy('template.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { templates, total };
  }

  async updateTemplate(
    id: string,
    organizationId: string,
    dto: UpdateTemplateDto,
  ): Promise<JourneyTemplate> {
    const template = await this.getTemplateById(id, organizationId);
    Object.assign(template, dto);
    return this.templateRepository.save(template);
  }

  async createJourneyFromTemplate(
    templateId: string,
    organizationId: string,
    userId: string,
    name: string,
    parameters: Record<string, any>,
  ): Promise<CustomerJourney> {
    const template = await this.getTemplateById(templateId, organizationId);

    if (!template.isActive) {
      throw new BadRequestException('Template is not active');
    }

    // Apply parameters to template definition
    const journeyDefinition = this.applyTemplateParameters(
      template.journeyDefinition,
      parameters,
    );

    const journey = this.journeyRepository.create({
      name,
      description: template.description,
      organizationId,
      createdBy: userId,
      trigger: journeyDefinition.trigger,
      settings: journeyDefinition.settings,
      entryCriteria: journeyDefinition.entryCriteria,
      exitCriteria: journeyDefinition.exitCriteria,
      goals: journeyDefinition.goals,
      templateId: template.id,
      version: 1,
    });

    const savedJourney = await this.journeyRepository.save(journey);

    // Create steps from template
    if (journeyDefinition.steps) {
      for (const stepDef of journeyDefinition.steps) {
        const step = this.stepRepository.create({
          journeyId: savedJourney.id,
          name: stepDef.name,
          description: stepDef.description,
          stepType: stepDef.stepType,
          orderIndex: stepDef.orderIndex,
          config: stepDef.config,
          actionConfig: stepDef.actionConfig,
          conditionConfig: stepDef.conditionConfig,
          waitConfig: stepDef.waitConfig,
          splitConfig: stepDef.splitConfig,
          connections: stepDef.connections,
          errorHandling: stepDef.errorHandling,
          isActive: true,
        });
        await this.stepRepository.save(step);
      }
    }

    // Increment template usage
    template.usageCount += 1;
    await this.templateRepository.save(template);

    return this.getJourneyById(savedJourney.id, organizationId);
  }

  private applyTemplateParameters(
    definition: Record<string, any>,
    parameters: Record<string, any>,
  ): Record<string, any> {
    // Simple parameter substitution
    const json = JSON.stringify(definition);
    let result = json;
    for (const [key, value] of Object.entries(parameters)) {
      result = result.replace(new RegExp(`{{${key}}}`, 'g'), String(value));
    }
    return JSON.parse(result);
  }

  // ==================== SEGMENTS ====================

  async createSegment(
    organizationId: string,
    userId: string,
    dto: CreateSegmentDto,
  ): Promise<JourneySegment> {
    const segment = this.segmentRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
    });

    return this.segmentRepository.save(segment);
  }

  async getSegmentById(id: string, organizationId: string): Promise<JourneySegment> {
    const segment = await this.segmentRepository.findOne({
      where: { id, organizationId },
      relations: ['organization'],
    });

    if (!segment) {
      throw new NotFoundException(`Segment with ID ${id} not found`);
    }

    return segment;
  }

  async getSegments(organizationId: string): Promise<JourneySegment[]> {
    return this.segmentRepository.find({
      where: { organizationId },
      order: { name: 'ASC' },
    });
  }

  async updateSegment(
    id: string,
    organizationId: string,
    dto: UpdateSegmentDto,
  ): Promise<JourneySegment> {
    const segment = await this.getSegmentById(id, organizationId);
    Object.assign(segment, dto);
    return this.segmentRepository.save(segment);
  }

  async calculateSegmentSize(id: string, organizationId: string): Promise<number> {
    const segment = await this.getSegmentById(id, organizationId);

    // This would query the actual contact database based on criteria
    // For now, return mock size
    const estimatedSize = Math.floor(Math.random() * 10000) + 100;

    segment.estimatedSize = estimatedSize;
    segment.lastCalculatedAt = new Date();
    await this.segmentRepository.save(segment);

    return estimatedSize;
  }

  async deleteSegment(id: string, organizationId: string): Promise<void> {
    const segment = await this.getSegmentById(id, organizationId);
    await this.segmentRepository.remove(segment);
  }

  // ==================== A/B TESTS ====================

  async createABTest(
    organizationId: string,
    userId: string,
    dto: CreateABTestDto,
  ): Promise<JourneyABTest> {
    const journey = await this.getJourneyById(dto.journeyId, organizationId);

    const abTest = this.abTestRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
      status: 'draft',
    });

    return this.abTestRepository.save(abTest);
  }

  async getABTestById(id: string, organizationId: string): Promise<JourneyABTest> {
    const abTest = await this.abTestRepository.findOne({
      where: { id, organizationId },
      relations: ['organization', 'journey'],
    });

    if (!abTest) {
      throw new NotFoundException(`A/B test with ID ${id} not found`);
    }

    return abTest;
  }

  async getABTests(organizationId: string, journeyId?: string): Promise<JourneyABTest[]> {
    const queryBuilder = this.abTestRepository
      .createQueryBuilder('abTest')
      .where('abTest.organizationId = :organizationId', { organizationId });

    if (journeyId) {
      queryBuilder.andWhere('abTest.journeyId = :journeyId', { journeyId });
    }

    return queryBuilder.orderBy('abTest.createdAt', 'DESC').getMany();
  }

  async startABTest(id: string, organizationId: string): Promise<JourneyABTest> {
    const abTest = await this.getABTestById(id, organizationId);
    abTest.status = 'running';
    abTest.startedAt = new Date();
    return this.abTestRepository.save(abTest);
  }

  async stopABTest(id: string, organizationId: string): Promise<JourneyABTest> {
    const abTest = await this.getABTestById(id, organizationId);
    abTest.status = 'completed';
    abTest.endedAt = new Date();
    return this.abTestRepository.save(abTest);
  }

  // ==================== PERSONALIZATION ====================

  async createPersonalizationRule(
    organizationId: string,
    dto: CreatePersonalizationRuleDto,
  ): Promise<JourneyPersonalizationRule> {
    const journey = await this.getJourneyById(dto.journeyId, organizationId);

    const rule = this.personalizationRepository.create({
      ...dto,
      organizationId,
    });

    return this.personalizationRepository.save(rule);
  }

  async getPersonalizationRules(
    journeyId: string,
    organizationId: string,
  ): Promise<JourneyPersonalizationRule[]> {
    await this.getJourneyById(journeyId, organizationId);

    return this.personalizationRepository.find({
      where: { journeyId, organizationId, isActive: true },
      order: { priority: 'DESC' },
    });
  }

  async updatePersonalizationRule(
    id: string,
    organizationId: string,
    dto: UpdatePersonalizationRuleDto,
  ): Promise<JourneyPersonalizationRule> {
    const rule = await this.personalizationRepository.findOne({
      where: { id, organizationId },
    });

    if (!rule) {
      throw new NotFoundException(`Personalization rule with ID ${id} not found`);
    }

    Object.assign(rule, dto);
    return this.personalizationRepository.save(rule);
  }

  async deletePersonalizationRule(id: string, organizationId: string): Promise<void> {
    const rule = await this.personalizationRepository.findOne({
      where: { id, organizationId },
    });

    if (!rule) {
      throw new NotFoundException(`Personalization rule with ID ${id} not found`);
    }

    await this.personalizationRepository.remove(rule);
  }

  // ==================== ANALYTICS ====================

  async getJourneyAnalytics(
    organizationId: string,
    filter: AnalyticsFilterDto,
  ): Promise<JourneyAnalytics[]> {
    const queryBuilder = this.analyticsRepository
      .createQueryBuilder('analytics')
      .where('analytics.organizationId = :organizationId', { organizationId });

    if (filter.startDate) {
      queryBuilder.andWhere('analytics.date >= :startDate', { startDate: filter.startDate });
    }

    if (filter.endDate) {
      queryBuilder.andWhere('analytics.date <= :endDate', { endDate: filter.endDate });
    }

    if (filter.journeyId) {
      queryBuilder.andWhere('analytics.journeyId = :journeyId', { journeyId: filter.journeyId });
    }

    return queryBuilder.orderBy('analytics.date', 'DESC').getMany();
  }

  async getStepAnalytics(
    journeyId: string,
    organizationId: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<JourneyStepAnalytics[]> {
    const queryBuilder = this.stepAnalyticsRepository
      .createQueryBuilder('analytics')
      .where('analytics.organizationId = :organizationId', { organizationId })
      .andWhere('analytics.journeyId = :journeyId', { journeyId });

    if (startDate) {
      queryBuilder.andWhere('analytics.date >= :startDate', { startDate });
    }

    if (endDate) {
      queryBuilder.andWhere('analytics.date <= :endDate', { endDate });
    }

    return queryBuilder.orderBy('analytics.date', 'DESC').getMany();
  }

  async recordDailyAnalytics(analytics: Partial<JourneyAnalytics>): Promise<void> {
    const existing = await this.analyticsRepository.findOne({
      where: {
        date: analytics.date,
        organizationId: analytics.organizationId,
        journeyId: analytics.journeyId,
      },
    });

    if (existing) {
      Object.assign(existing, analytics);
      await this.analyticsRepository.save(existing);
    } else {
      await this.analyticsRepository.save(this.analyticsRepository.create(analytics));
    }
  }

  // ==================== JOURNEY EXECUTION ====================

  async processParticipantStep(
    participantId: string,
    organizationId: string,
  ): Promise<void> {
    const participant = await this.getParticipantById(participantId, organizationId);

    if (participant.status !== ParticipantStatus.ACTIVE) {
      return;
    }

    const currentStep = await this.stepRepository.findOne({
      where: { id: participant.currentStepId },
    });

    if (!currentStep) {
      // Journey completed
      participant.status = ParticipantStatus.COMPLETED;
      participant.completedAt = new Date();
      await this.participantRepository.save(participant);
      return;
    }

    // Execute step based on type
    await this.executeStep(participant, currentStep);
  }

  private async executeStep(
    participant: JourneyParticipant,
    step: JourneyStep,
  ): Promise<void> {
    // This would execute the actual step logic
    // For now, just mark as completed and move to next
    participant.stepHistory = participant.stepHistory || [];
    participant.stepHistory.push({
      stepId: step.id,
      stepName: step.name,
      completedAt: new Date(),
      status: 'completed',
    });

    // Find next step
    const connections = step.connections || [];
    if (connections.length > 0) {
      const nextConnection = connections[0]; // Simple: take first connection
      participant.currentStepId = nextConnection.targetStepId;
    } else {
      participant.currentStepId = null;
    }

    participant.lastActivityAt = new Date();
    await this.participantRepository.save(participant);
  }
}