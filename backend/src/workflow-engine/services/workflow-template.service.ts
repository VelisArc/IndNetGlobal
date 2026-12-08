import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DeepPartial, In, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import {
  WorkflowTemplate,
  WorkflowTemplateReview,
  WorkflowTemplateInstallation,
  WorkflowTemplateCategoryEntity,
  WorkflowDebugSession,
  WorkflowTestRun,
  WorkflowTemplateCategory,
  TemplateStatus,
  TemplateVisibility,
} from '../entities/workflow-template.entity';

import {
  Workflow,
  WorkflowNode,
  WorkflowEdge,
  WorkflowExecution,
  WorkflowExecutionStatus,
  WorkflowLifecycleStatus,
} from '../entities/index';

import {
  CreateTemplateDto,
  UpdateTemplateDto,
  InstallTemplateDto,
  CreateCategoryDto,
  CreateDebugSessionDto,
  CreateTestRunDto,
  TemplateQueryDto,
  ReviewDto,
  DebugSessionQueryDto,
  TestRunQueryDto,
  TemplateResponseDto,
  InstallationResponseDto,
  CategoryResponseDto,
  DebugSessionResponseDto,
  TestRunResponseDto,
  PaginatedResponseDto,
} from '../dto/workflow-template.dto';

import { AuthService } from '../../auth/services/auth.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { WorkflowEngineService } from './workflow-engine.service';

@Injectable()
export class WorkflowTemplateService {
  private readonly logger = new Logger(WorkflowTemplateService.name);

  constructor(
    @InjectRepository(WorkflowTemplate)
    private readonly templateRepository: Repository<WorkflowTemplate>,

    @InjectRepository(WorkflowTemplateReview)
    private readonly reviewRepository: Repository<WorkflowTemplateReview>,

    @InjectRepository(WorkflowTemplateInstallation)
    private readonly installationRepository: Repository<WorkflowTemplateInstallation>,

    @InjectRepository(WorkflowTemplateCategoryEntity)
    private readonly categoryRepository: Repository<WorkflowTemplateCategoryEntity>,

    @InjectRepository(WorkflowDebugSession)
    private readonly debugSessionRepository: Repository<WorkflowDebugSession>,

    @InjectRepository(WorkflowTestRun)
    private readonly testRunRepository: Repository<WorkflowTestRun>,

    @InjectRepository(Workflow)
    private readonly workflowRepository: Repository<Workflow>,

    @InjectRepository(WorkflowNode)
    private readonly nodeRepository: Repository<WorkflowNode>,

    @InjectRepository(WorkflowEdge)
    private readonly edgeRepository: Repository<WorkflowEdge>,

    @InjectRepository(WorkflowExecution)
    private readonly executionRepository: Repository<WorkflowExecution>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly authService: AuthService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => WorkflowEngineService))
    private readonly workflowEngineService: WorkflowEngineService,
  ) {}

  // ==================== TEMPLATE MANAGEMENT ====================

  async createTemplate(
    createTemplateDto: CreateTemplateDto,
    organizationId: string,
    userId: string,
  ): Promise<TemplateResponseDto> {
    // Validate definition
    this.validateDefinition(createTemplateDto.definition);

    const templatePayload: DeepPartial<WorkflowTemplate> = {
      name: createTemplateDto.name,
      description: createTemplateDto.description,
      category: createTemplateDto.category,
      tags: createTemplateDto.tags ?? [],
      organizationId,
      createdById: userId,
      status: TemplateStatus.DRAFT,
      visibility: TemplateVisibility.PRIVATE,
      definition: {
        nodes: createTemplateDto.definition.nodes.map((n) => ({
          id: n.id,
          type: n.type,
          name: n.name,
          config: n.config ?? {},
          position: n.position ?? { x: 0, y: 0 },
          inputSchema: n.inputSchema ?? {},
          outputSchema: n.outputSchema ?? {},
          documentation: n.documentation ?? '',
          required: n.required ?? false,
          retryConfig: n.retryConfig ?? {},
          timeoutMs: n.timeoutMs ?? 30000,
        })),
        edges: createTemplateDto.definition.edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          sourcePort: e.sourcePort ?? 'out',
          targetPort: e.targetPort ?? 'in',
          condition: e.condition ?? null,
          label: e.label ?? '',
        })),
        variables: Object.fromEntries(
          Object.entries(createTemplateDto.definition.variables ?? {}).map(([k, v]) => [
            k,
            {
              type: v.type,
              default: v.defaultValue ?? (v as any).default,
              description: v.description ?? '',
              required: v.required ?? false,
              validation: v.validation ?? {},
            },
          ]),
        ),
        triggers: (createTemplateDto.definition.triggers ?? []).map((t) => ({
          type: t.type,
          config: t.config ?? {},
        })),
      },
      ui: createTemplateDto.ui
        ? {
            canvas: {
              viewport: createTemplateDto.ui.viewport ?? createTemplateDto.ui.canvas?.viewport ?? { x: 0, y: 0, zoom: 1 },
              grid: createTemplateDto.ui.grid ?? createTemplateDto.ui.canvas?.grid ?? { enabled: true, size: 20 },
              theme: createTemplateDto.ui.theme ?? createTemplateDto.ui.canvas?.theme ?? 'light',
            },
            groups: (createTemplateDto.ui.groups ?? []).map((g) => ({
              id: g.id,
              name: g.name,
              color: g.color ?? '#000000',
              nodes: g.nodes ?? [],
              collapsed: g.collapsed ?? false,
            })),
            annotations: (createTemplateDto.ui.annotations ?? []).map((a) => ({
              id: a.id,
              text: a.text,
              position: a.position ?? { x: 0, y: 0 },
              color: a.color ?? '#000000',
            })),
          }
        : undefined,
      parameters: createTemplateDto.parameters?.map((p) => ({
        key: p.key,
        label: p.label,
        type: p.type,
        description: p.description,
        required: p.required,
        defaultValue: p.defaultValue,
        options: p.options ?? [],
        validation: {
          pattern: p.validation?.pattern ?? null,
          min: p.validation?.min ?? null,
          max: p.validation?.max ?? null,
          minLength: p.validation?.minLength ?? null,
          maxLength: p.validation?.maxLength ?? null,
          customValidator: p.validation?.customValidator ?? null,
        },
        dependsOn: p.dependsOn ?? null,
        showIf: p.showIf ?? null,
        group: p.group ?? null,
      })),
      documentation: createTemplateDto.documentation,
      useCases: createTemplateDto.useCases,
      requirements: createTemplateDto.requirements
        ? {
            connectors: createTemplateDto.requirements.connectors,
            permissions: createTemplateDto.requirements.permissions.map((perm) =>
              typeof perm === 'string' ? perm : perm.permission,
            ),
            environmentVariables: createTemplateDto.requirements.environmentVariables.map((env) => ({
              ...env,
              defaultValue: env.defaultValue ?? null,
            })),
            externalServices: createTemplateDto.requirements.externalServices,
            minVersion: createTemplateDto.requirements.minVersion,
            dependencies: createTemplateDto.requirements.dependencies,
          }
        : undefined,
      testing: createTemplateDto.testing
        ? {
            testCases: createTemplateDto.testing.testCases.map((tc) => ({
              name: tc.name,
              description: tc.description ?? '',
              input: tc.input,
              expectedOutput: tc.expectedOutput,
              assertions: tc.assertions.map((a) => ({
                path: a.path,
                operator: (['equals', 'contains', 'exists', 'gt', 'lt', 'regex', 'custom'].includes(a.operator)
                  ? a.operator
                  : 'equals') as 'equals' | 'contains' | 'exists' | 'gt' | 'lt' | 'regex' | 'custom',
                expected: a.expected,
                customFn: a.customFn ?? null,
              })),
              setup: tc.setup ?? {},
              teardown: tc.teardown ?? {},
            })),
            mockData: createTemplateDto.testing.mockData ?? {},
            coverageTarget: createTemplateDto.testing.coverageTarget ?? 80,
          }
        : undefined,
      versioning: {
        currentVersion: createTemplateDto.versioning?.currentVersion ?? '1.0.0',
        versions: (createTemplateDto.versioning?.versions ?? [
          {
            version: '1.0.0',
            changelog: 'Initial version',
            createdAt: new Date().toISOString(),
            createdBy: userId,
            isActive: true,
            downloadCount: 0,
            breakingChanges: false,
            migrationGuide: null,
          },
        ]).map((v) => ({
          version: v.version,
          changelog: v.changelog,
          createdAt: v.createdAt,
          createdBy: v.createdBy,
          isActive: v.isActive,
          downloadCount: v.downloadCount ?? 0,
          breakingChanges: v.breakingChanges ?? false,
          migrationGuide: v.migrationGuide ?? null,
        })),
        autoUpdate: createTemplateDto.versioning?.autoUpdate ?? false,
        updateChannel: createTemplateDto.versioning?.updateChannel ?? 'stable',
      },
      marketplace: {
        price: createTemplateDto.marketplace?.price ?? 0,
        currency: createTemplateDto.marketplace?.currency ?? 'USD',
        pricingModel: createTemplateDto.marketplace?.pricingModel ?? 'free',
        trialDays: createTemplateDto.marketplace?.trialDays ?? 0,
        license: createTemplateDto.marketplace?.license ?? 'MIT',
        supportLevel: createTemplateDto.marketplace?.supportLevel ?? 'community',
        sla: createTemplateDto.marketplace?.sla ?? {
          responseTimeHours: 24,
          uptimePercent: 99.9,
          supportChannels: ['email'],
        },
        categories: createTemplateDto.marketplace?.categories ?? [createTemplateDto.category],
        featured: createTemplateDto.marketplace?.featured ?? false,
        verified: createTemplateDto.marketplace?.verified ?? false,
        publisher: createTemplateDto.marketplace?.publisher ?? {
          name: 'Unknown',
          email: '',
          website: '',
          verified: false,
        },
      },
      downloadCount: 0,
      installCount: 0,
      rating: 0,
      reviewCount: 0,
      forkCount: 0,
      starCount: 0,
      viewCount: 0,
    };

    const template = this.templateRepository.create(templatePayload);

    const savedTemplate = await this.templateRepository.save(template);

    this.eventEmitter.emit('template.created', {
      templateId: savedTemplate.id,
      organizationId,
      userId,
    });

    this.logger.log(`Created template ${savedTemplate.id} for organization ${organizationId}`);
    return this.mapTemplateToResponse(savedTemplate);
  }

  async getTemplate(id: string, organizationId: string): Promise<TemplateResponseDto> {
    const template = await this.templateRepository.findOne({
      where: { id },
    });

    if (!template) {
      throw new NotFoundException(`Template ${id} not found`);
    }

    // Check access
    if (template.visibility === TemplateVisibility.PRIVATE && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to access this template');
    }
    if (template.visibility === TemplateVisibility.ORGANIZATION && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to access this template');
    }

    // Increment view count
    template.viewCount += 1;
    await this.templateRepository.save(template);

    return this.mapTemplateToResponse(template);
  }

  async getTemplates(query: TemplateQueryDto, organizationId: string): Promise<PaginatedResponseDto<TemplateResponseDto>> {
    const { search, category, status, visibility, tags, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'DESC' } = query;

    const qb = this.templateRepository.createQueryBuilder('template')
      .where('(template.visibility = :public OR template.organizationId = :organizationId)', {
        public: TemplateVisibility.PUBLIC,
        organizationId,
      })
      .andWhere('template.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(template.name ILIKE :search OR template.description ILIKE :search)', { search: `%${search}%` });
    }

    if (category) {
      qb.andWhere('template.category = :category', { category });
    }

    if (status) {
      qb.andWhere('template.status = :status', { status });
    }

    if (visibility) {
      qb.andWhere('template.visibility = :visibility', { visibility });
    }

    if (tags && tags.length > 0) {
      qb.andWhere('template.tags && :tags', { tags });
    }

    qb.orderBy(`template.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [templates, total] = await qb.getManyAndCount();

    return {
      data: templates.map(this.mapTemplateToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateTemplate(
    id: string,
    updateTemplateDto: UpdateTemplateDto,
    organizationId: string,
    userId: string,
  ): Promise<TemplateResponseDto> {
    const template = await this.getTemplateEntity(id, organizationId);

    if (template.createdById !== userId && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to update this template');
    }

    if (template.status === TemplateStatus.PUBLISHED) {
      throw new ConflictException('Cannot update a published template. Create a new version instead.');
    }

    Object.assign(template, updateTemplateDto);
    template.lastUpdatedAt = new Date();

    const savedTemplate = await this.templateRepository.save(template);

    this.eventEmitter.emit('template.updated', {
      templateId: savedTemplate.id,
      organizationId,
      userId,
      changes: updateTemplateDto,
    });

    return this.mapTemplateToResponse(savedTemplate);
  }

  async deleteTemplate(id: string, organizationId: string, userId: string): Promise<void> {
    const template = await this.getTemplateEntity(id, organizationId);

    if (template.createdById !== userId && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to delete this template');
    }

    template.deletedAt = new Date();
    await this.templateRepository.save(template);

    this.eventEmitter.emit('template.deleted', {
      templateId: id,
      organizationId,
      userId,
    });
  }

  async publishTemplate(id: string, organizationId: string, userId: string): Promise<TemplateResponseDto> {
    const template = await this.getTemplateEntity(id, organizationId);

    if (template.createdById !== userId && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to publish this template');
    }

    if (template.status === TemplateStatus.PUBLISHED) {
      throw new ConflictException('Template is already published');
    }

    // Validate template is ready for publishing
    await this.validateTemplateForPublishing(template);

    template.status = TemplateStatus.PUBLISHED;
    template.publishedAt = new Date();
    template.versioning.currentVersion = this.incrementVersion(template.versioning.currentVersion, 'minor');

    // Add new version
    template.versioning.versions.push({
      version: template.versioning.currentVersion,
      changelog: 'Published version',
      createdAt: new Date().toISOString(),
      createdBy: userId,
      isActive: true,
      downloadCount: 0,
      breakingChanges: false,
      migrationGuide: null,
    });

    await this.templateRepository.save(template);

    this.eventEmitter.emit('template.published', {
      templateId: template.id,
      organizationId,
      userId,
    });

    return this.mapTemplateToResponse(template);
  }

  async createNewVersion(
    id: string,
    organizationId: string,
    userId: string,
    changelog: string,
    breakingChanges: boolean = false,
  ): Promise<TemplateResponseDto> {
    const template = await this.getTemplateEntity(id, organizationId);

    if (template.createdById !== userId && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to create new version');
    }

    // Archive current version
    const currentVersion = template.versioning.currentVersion;
    template.versioning.versions.forEach(v => {
      if (v.version === currentVersion) {
        v.isActive = false;
      }
    });

    // Create new version
    const newVersion = breakingChanges
      ? this.incrementVersion(currentVersion, 'major')
      : this.incrementVersion(currentVersion, 'minor');

    template.versioning.currentVersion = newVersion;
    template.versioning.versions.push({
      version: newVersion,
      changelog,
      createdAt: new Date().toISOString(),
      createdBy: userId,
      isActive: true,
      downloadCount: 0,
      breakingChanges,
      migrationGuide: breakingChanges ? 'Breaking changes - see migration guide' : null,
    });

    template.status = TemplateStatus.DRAFT;
    template.publishedAt = null;
    template.lastUpdatedAt = new Date();

    await this.templateRepository.save(template);

    this.eventEmitter.emit('template.version.created', {
      templateId: template.id,
      version: newVersion,
      organizationId,
      userId,
    });

    return this.mapTemplateToResponse(template);
  }

  // ==================== TEMPLATE INSTALLATION ====================

  async installTemplate(
    installDto: InstallTemplateDto,
    organizationId: string,
    userId: string,
  ): Promise<InstallationResponseDto> {
    const template = await this.templateRepository.findOne({
      where: { id: installDto.templateId },
    });

    if (!template) {
      throw new NotFoundException(`Template ${installDto.templateId} not found`);
    }

    if (template.status !== TemplateStatus.PUBLISHED) {
      throw new BadRequestException('Only published templates can be installed');
    }

    // Check access
    if (template.visibility === TemplateVisibility.PRIVATE && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to install this template');
    }

    // Check if already installed
    const existingInstallation = await this.installationRepository.findOne({
      where: {
        templateId: installDto.templateId,
        organizationId,
        workflowId: installDto.workflowId || undefined,
      },
    });

    if (existingInstallation) {
      throw new ConflictException('Template already installed');
    }

    const installation = this.installationRepository.create({
      templateId: installDto.templateId,
      organizationId,
      installedById: userId,
      workflowId: installDto.workflowId,
      version: template.versioning.currentVersion,
      parameters: installDto.parameters || {},
      customizations: installDto.customizations || {},
      status: {
        state: 'pending',
        progress: 0,
        error: null,
        logs: [],
      },
    });

    const savedInstallation = await this.installationRepository.save(installation);

    // Process installation asynchronously
    void this.processInstallation(savedInstallation.id, template, installDto).catch((error) => {
      this.logger.error(`Installation ${savedInstallation.id} failed: ${error?.message || error}`);
    });

    // Update template install count
    template.installCount += 1;
    await this.templateRepository.save(template);

    this.eventEmitter.emit('template.installed', {
      installationId: savedInstallation.id,
      templateId: template.id,
      organizationId,
      userId,
    });

    return this.mapInstallationToResponse(savedInstallation);
  }

  private async processInstallation(
    installationId: string,
    template: WorkflowTemplate,
    installDto: InstallTemplateDto,
  ): Promise<void> {
    const installation = await this.installationRepository.findOne({ where: { id: installationId } });
    if (!installation) return;

    try {
      installation.status.state = 'installing';
      installation.status.progress = 10;
      installation.status.logs.push({
        timestamp: new Date().toISOString(),
        level: 'info',
        message: 'Starting template installation',
      });
      await this.installationRepository.save(installation);

      // Create workflow from template
      const workflow = await this.createWorkflowFromTemplate(template, installDto, installation);

      installation.workflowId = workflow.id;
      installation.status.state = 'installed';
      installation.status.progress = 100;
      installation.status.logs.push({
        timestamp: new Date().toISOString(),
        level: 'info',
        message: 'Template installed successfully',
      });
      await this.installationRepository.save(installation);

      this.eventEmitter.emit('template.installation.completed', {
        installationId,
        workflowId: workflow.id,
        templateId: template.id,
      });

    } catch (error) {
      installation.status.state = 'error';
      installation.status.error = error.message;
      installation.status.logs.push({
        timestamp: new Date().toISOString(),
        level: 'error',
        message: `Installation failed: ${error.message}`,
      });
      await this.installationRepository.save(installation);

      this.eventEmitter.emit('template.installation.failed', {
        installationId,
        templateId: template.id,
        error: error.message,
      });
    }
  }

  private async createWorkflowFromTemplate(
    template: WorkflowTemplate,
    installDto: InstallTemplateDto,
    installation: WorkflowTemplateInstallation,
  ): Promise<Workflow> {
    const definition = template.definition as any;

    // Apply parameter substitutions
    const processedDefinition = this.applyParameters(definition, installDto.parameters);

    // Apply customizations
    const customizedDefinition = this.applyCustomizations(processedDefinition, installDto.customizations);

    // Create workflow
    const workflow = this.workflowRepository.create({
      organization_id: installation.organizationId,
      name: installDto.workflowName || `${template.name} (from template)`,
      description: template.description,
      category: template.category,
      trigger_type: 'manual',
      variables: { ...template.definition.variables, ...installDto.parameters },
      definition: processedDefinition,
      status: 'draft',
      version: '1.0.0',
      timeout_seconds: 3600,
      max_retries: 3,
      tags: [...template.tags, 'from-template'],
      created_by: installation.installedById,
      updated_by: installation.installedById,
    });

    const savedWorkflow = await this.workflowRepository.manager.transaction(
      async (manager: any) => {
        const persisted = await manager.getRepository(Workflow).save(workflow);
        await this.saveGraph(manager, persisted.id, processedDefinition);
        return persisted;
      },
    );

    return savedWorkflow;
  }

  private applyParameters(definition: any, parameters: Record<string, any>): any {
    const serialized = JSON.stringify(definition);
    let processed = serialized;
    for (const [key, value] of Object.entries(parameters)) {
      processed = processed.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), JSON.stringify(value));
    }
    return JSON.parse(processed);
  }

  private applyCustomizations(definition: any, customizations: any): any {
    // Apply node additions, removals, modifications
    if (customizations.nodesAdded) {
      definition.nodes.push(...customizations.nodesAdded);
    }
    if (customizations.nodesRemoved) {
      definition.nodes = definition.nodes.filter((n: any) => !customizations.nodesRemoved.includes(n.id));
    }
    if (customizations.nodesModified) {
      for (const mod of customizations.nodesModified) {
        const node = definition.nodes.find((n: any) => n.id === mod.nodeId);
        if (node) {
          Object.assign(node, mod.changes);
        }
      }
    }
    if (customizations.edgesAdded) {
      definition.edges.push(...customizations.edgesAdded);
    }
    if (customizations.edgesRemoved) {
      definition.edges = definition.edges.filter(
        (e: any) => !customizations.edgesRemoved.some((r: any) => r.source === e.source && r.target === e.target)
      );
    }
    if (customizations.variablesModified) {
      definition.variables = { ...definition.variables, ...customizations.variablesModified };
    }
    return definition;
  }

  private async saveGraph(manager: any, workflowId: string, definition: any): Promise<void> {
    const nodes = definition.nodes.map((node: any, index: number) => 
      manager.getRepository(WorkflowNode).create({
        workflow_id: workflowId,
        node_id: node.id,
        type: node.type,
        name: node.name,
        config: node.config,
        position_x: node.position?.x || index * 200,
        position_y: node.position?.y || 0,
        input_schema: node.inputSchema,
        output_schema: node.outputSchema,
      })
    );
    await manager.getRepository(WorkflowNode).save(nodes);

    const edges = definition.edges.map((edge: any) =>
      manager.getRepository(WorkflowEdge).create({
        workflow_id: workflowId,
        edge_id: edge.id || crypto.randomUUID(),
        source_node_id: edge.source,
        target_node_id: edge.target,
        source_port: edge.sourcePort,
        target_port: edge.targetPort,
        condition: edge.condition,
      })
    );
    await manager.getRepository(WorkflowEdge).save(edges);
  }

  async getInstallations(organizationId: string, templateId?: string): Promise<InstallationResponseDto[]> {
    const qb = this.installationRepository.createQueryBuilder('installation')
      .where('installation.organizationId = :organizationId', { organizationId });

    if (templateId) {
      qb.andWhere('installation.templateId = :templateId', { templateId });
    }

    const installations = await qb.orderBy('installation.createdAt', 'DESC').getMany();
    return installations.map(this.mapInstallationToResponse);
  }

  async uninstallTemplate(installationId: string, organizationId: string, userId: string): Promise<void> {
    const installation = await this.installationRepository.findOne({
      where: { id: installationId, organizationId },
    });

    if (!installation) {
      throw new NotFoundException(`Installation ${installationId} not found`);
    }

    if (installation.installedById !== userId && installation.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to uninstall');
    }

    installation.status.state = 'uninstalled';
    installation.uninstalledAt = new Date();
    await this.installationRepository.save(installation);

    // Decrement template install count
    const template = await this.templateRepository.findOne({ where: { id: installation.templateId } });
    if (template) {
      template.installCount = Math.max(0, template.installCount - 1);
      await this.templateRepository.save(template);
    }

    this.eventEmitter.emit('template.uninstalled', {
      installationId,
      templateId: installation.templateId,
      organizationId,
      userId,
    });
  }

  // ==================== REVIEWS ====================

  async createReview(
    templateId: string,
    reviewDto: ReviewDto,
    organizationId: string,
    userId: string,
  ): Promise<WorkflowTemplateReview> {
    const template = await this.templateRepository.findOne({ where: { id: templateId } });
    if (!template) {
      throw new NotFoundException(`Template ${templateId} not found`);
    }

    // Check if user has installed/used the template
    const installation = await this.installationRepository.findOne({
      where: { templateId, organizationId },
    });

    const review = this.reviewRepository.create({
      templateId,
      organizationId,
      userId,
      rating: reviewDto.rating,
      title: reviewDto.title,
      content: reviewDto.content,
      pros: reviewDto.pros || [],
      cons: reviewDto.cons || [],
      ratings: reviewDto.ratings || {},
      useCase: reviewDto.useCase || {},
      verifiedPurchase: !!installation,
    });

    const savedReview = await this.reviewRepository.save(review);

    // Update template rating
    await this.updateTemplateRating(templateId);

    this.eventEmitter.emit('template.review.created', {
      reviewId: savedReview.id,
      templateId,
      organizationId,
      userId,
    });

    return savedReview;
  }

  private async updateTemplateRating(templateId: string): Promise<void> {
    const reviews = await this.reviewRepository.find({ where: { templateId } });
    if (reviews.length === 0) return;

    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    await this.templateRepository.update(templateId, {
      rating: Math.round(avgRating * 100) / 100,
      reviewCount: reviews.length,
    });
  }

  // ==================== CATEGORIES ====================

  async createCategory(
    createCategoryDto: CreateCategoryDto,
    organizationId: string,
  ): Promise<CategoryResponseDto> {
    const category = this.categoryRepository.create({
      ...createCategoryDto,
      organizationId,
    });

    return this.categoryRepository.save(category);
  }

  async getCategories(organizationId: string): Promise<CategoryResponseDto[]> {
    const categories = await this.categoryRepository.find({
      where: { organizationId, isActive: true },
      order: { order: 'ASC' },
    });

    return categories.map(this.mapCategoryToResponse);
  }

  // ==================== DEBUG SESSIONS ====================

  async createDebugSession(
    createDebugDto: CreateDebugSessionDto,
    organizationId: string,
    userId: string,
  ): Promise<DebugSessionResponseDto> {
    const workflow = await this.workflowRepository.findOne({
      where: { id: createDebugDto.workflowId, organization_id: organizationId },
    });

    if (!workflow) {
      throw new NotFoundException(`Workflow ${createDebugDto.workflowId} not found`);
    }

    const session = this.debugSessionRepository.create({
      workflowId: createDebugDto.workflowId,
      executionId: createDebugDto.executionId,
      organizationId,
      userId,
      breakpoints: createDebugDto.breakpoints || [],
      watchExpressions: createDebugDto.watchExpressions || [],
      callStack: [],
      variables: {},
      stepHistory: [],
      status: 'active',
      config: {
        autoPauseOnError: true,
        autoPauseOnBreakpoint: true,
        maxSteps: 1000,
        stepDelayMs: 0,
        recordVariables: true,
        recordOutputs: true,
      },
      totalSteps: 0,
      currentStep: 0,
      startedAt: new Date(),
    });

    const savedSession = await this.debugSessionRepository.save(session);

    this.eventEmitter.emit('debug.session.created', {
      sessionId: savedSession.id,
      workflowId: workflow.id,
      organizationId,
      userId,
    });

    return this.mapDebugSessionToResponse(savedSession);
  }

  async getDebugSession(id: string, organizationId: string): Promise<DebugSessionResponseDto> {
    const session = await this.debugSessionRepository.findOne({
      where: { id, organizationId },
    });

    if (!session) {
      throw new NotFoundException(`Debug session ${id} not found`);
    }

    return this.mapDebugSessionToResponse(session);
  }

  async stepDebugSession(
    id: string,
    organizationId: string,
    action: 'step_into' | 'step_over' | 'step_out' | 'continue' | 'pause' | 'stop',
  ): Promise<DebugSessionResponseDto> {
    const session = await this.debugSessionRepository.findOne({
      where: { id, organizationId },
    });

    if (!session) {
      throw new NotFoundException(`Debug session ${id} not found`);
    }

    if (session.status !== 'active' && session.status !== 'paused') {
      throw new BadRequestException('Session is not active');
    }

    // Execute step logic would go here
    session.currentStep += 1;
    session.stepHistory.push({
      step: session.currentStep,
      nodeId: '',
      action,
      timestamp: new Date().toISOString(),
      durationMs: 0,
      variablesBefore: {},
      variablesAfter: {},
      output: {},
      error: null,
    });

    if (action === 'stop' || action === 'pause') {
      session.status = 'paused';
    }

    await this.debugSessionRepository.save(session);
    return this.mapDebugSessionToResponse(session);
  }

  // ==================== TEST RUNS ====================

  async createTestRun(
    createTestDto: CreateTestRunDto,
    organizationId: string,
    userId: string,
  ): Promise<TestRunResponseDto> {
    let workflow: Workflow | null = null;
    let template: WorkflowTemplate | null = null;

    if (createTestDto.workflowId) {
      workflow = await this.workflowRepository.findOne({
        where: { id: createTestDto.workflowId, organization_id: organizationId },
      });
      if (!workflow) {
        throw new NotFoundException(`Workflow ${createTestDto.workflowId} not found`);
      }
    }

    if (createTestDto.templateId) {
      template = await this.templateRepository.findOne({ where: { id: createTestDto.templateId } });
      if (!template) {
        throw new NotFoundException(`Template ${createTestDto.templateId} not found`);
      }
    }

    const testRun = this.testRunRepository.create({
      workflowId: createTestDto.workflowId,
      templateId: createTestDto.templateId,
      organizationId,
      triggeredById: userId,
      testCases: createTestDto.testCases,
      results: {
        total: createTestDto.testCases.length,
        passed: 0,
        failed: 0,
        skipped: 0,
        durationMs: 0,
        coverage: 0,
        testCaseResults: [],
      },
      status: 'pending',
      environment: createTestDto.environment || {},
    });

    const savedTestRun = await this.testRunRepository.save(testRun);

    // Run tests asynchronously
    void this.executeTestRun(savedTestRun.id, workflow, template).catch((error) => {
      this.logger.error(`Test run ${savedTestRun.id} failed: ${error?.message || error}`);
    });

    this.eventEmitter.emit('test.run.created', {
      testRunId: savedTestRun.id,
      workflowId: workflow?.id,
      templateId: template?.id,
      organizationId,
      userId,
    });

    return this.mapTestRunToResponse(savedTestRun);
  }

  private async executeTestRun(
    testRunId: string,
    workflow: Workflow | null,
    template: WorkflowTemplate | null,
  ): Promise<void> {
    const testRun = await this.testRunRepository.findOne({ where: { id: testRunId } });
    if (!testRun) return;

    testRun.status = 'running';
    testRun.startedAt = new Date();
    await this.testRunRepository.save(testRun);

    const startTime = Date.now();
    let passed = 0;
    let failed = 0;
    let skipped = 0;

    const testCaseResults: any[] = [];

    for (const testCase of testRun.testCases) {
      try {
        // Execute workflow with test input
        let execution: any;
        if (workflow) {
          execution = await this.workflowEngineService.executeWorkflow(
            workflow.id,
            testRun.organizationId,
            testCase.input,
            { trigger: 'manual' },
          );
        }

        // Evaluate assertions
        const assertionResults = await this.evaluateAssertions(
          execution?.output || {},
          testCase.assertions,
        );

        const allPassed = assertionResults.every(a => a.passed);
        if (allPassed) {
          passed++;
        } else {
          failed++;
        }

        testCaseResults.push({
          testCaseId: testCase.id,
          status: allPassed ? 'passed' : 'failed',
          durationMs: execution?.duration_ms || 0,
          actualOutput: execution?.output || {},
          assertionResults,
          error: null,
          logs: [],
        });
      } catch (error) {
        failed++;
        testCaseResults.push({
          testCaseId: testCase.id,
          status: 'error',
          durationMs: 0,
          actualOutput: {},
          assertionResults: [],
          error: error.message,
          logs: [],
        });
      }
    }

    testRun.results = {
      total: testRun.testCases.length,
      passed,
      failed,
      skipped,
      durationMs: Date.now() - startTime,
      coverage: 0, // Would calculate actual coverage
      testCaseResults,
    };

    testRun.status = failed > 0 ? 'failed' : 'completed';
    testRun.completedAt = new Date();
    await this.testRunRepository.save(testRun);

    this.eventEmitter.emit('test.run.completed', {
      testRunId,
      status: testRun.status,
      results: testRun.results,
    });
  }

  private async evaluateAssertions(
    output: Record<string, any>,
    assertions: Array<{ path: string; operator: string; expected: any; customFn: string | null }>,
  ): Promise<Array<{ path: string; passed: boolean; expected: any; actual: any; message: string }>> {
    return assertions.map(assertion => {
      const actual = this.getNestedValue(output, assertion.path);
      let passed = false;
      let message = '';

      switch (assertion.operator) {
        case 'equals':
          passed = actual === assertion.expected;
          message = passed ? 'Values match' : `Expected ${assertion.expected}, got ${actual}`;
          break;
        case 'contains':
          passed = String(actual).includes(String(assertion.expected));
          message = passed ? 'Contains expected value' : `Does not contain ${assertion.expected}`;
          break;
        case 'exists':
          passed = actual !== undefined && actual !== null;
          message = passed ? 'Value exists' : 'Value is missing';
          break;
        case 'gt':
          passed = Number(actual) > Number(assertion.expected);
          break;
        case 'lt':
          passed = Number(actual) < Number(assertion.expected);
          break;
        case 'regex':
          passed = new RegExp(assertion.expected).test(String(actual));
          break;
        case 'custom':
          if (assertion.customFn) {
            try {
              passed = new Function('actual', 'expected', `return ${assertion.customFn}`)(actual, assertion.expected);
            } catch {
              passed = false;
            }
          }
          break;
      }

      return { path: assertion.path, passed, expected: assertion.expected, actual, message };
    });
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  // ==================== VALIDATION ====================

  private validateDefinition(definition: any): void {
    if (!definition.nodes || !Array.isArray(definition.nodes)) {
      throw new BadRequestException('Definition must have nodes array');
    }
    if (!definition.edges || !Array.isArray(definition.edges)) {
      throw new BadRequestException('Definition must have edges array');
    }
    if (definition.nodes.length > 200) {
      throw new BadRequestException('Maximum 200 nodes allowed');
    }
    if (definition.edges.length > 500) {
      throw new BadRequestException('Maximum 500 edges allowed');
    }
  }

  private async validateTemplateForPublishing(template: WorkflowTemplate): Promise<void> {
    // Run template tests
    if (template.testing.testCases.length > 0) {
      const testRun = await this.createTestRun({
        templateId: template.id,
        testCases: template.testing.testCases,
        environment: template.testing.mockData,
      }, template.organizationId, template.createdById || 'system');

      if (testRun.results.failed > 0) {
        throw new BadRequestException('Template tests failed. Fix tests before publishing.');
      }
    }

    // Validate all required connectors are available
    for (const connector of template.requirements.connectors) {
      if (connector.required) {
        // Check if connector exists in marketplace
      }
    }
  }

  private incrementVersion(version: string, type: 'major' | 'minor' | 'patch'): string {
    const parts = version.split('.').map(Number);
    switch (type) {
      case 'major':
        parts[0]++; parts[1] = 0; parts[2] = 0; break;
      case 'minor':
        parts[1]++; parts[2] = 0; break;
      case 'patch':
        parts[2]++; break;
    }
    return parts.join('.');
  }

  // ==================== MAPPING METHODS ====================

  private mapTemplateToResponse(template: WorkflowTemplate): TemplateResponseDto {
    return {
      id: template.id,
      name: template.name,
      description: template.description,
      category: template.category,
      tags: template.tags,
      status: template.status,
      visibility: template.visibility,
      definition: template.definition,
      ui: template.ui,
      parameters: template.parameters,
      documentation: template.documentation,
      useCases: template.useCases,
      requirements: template.requirements,
      testing: template.testing,
      versioning: template.versioning,
      marketplace: template.marketplace,
      downloadCount: template.downloadCount,
      installCount: template.installCount,
      rating: Number(template.rating),
      reviewCount: template.reviewCount,
      forkCount: template.forkCount,
      starCount: template.starCount,
      viewCount: template.viewCount,
      metadata: template.metadata,
      publishedAt: template.publishedAt,
      lastUpdatedAt: template.lastUpdatedAt,
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
    };
  }

  private mapInstallationToResponse(installation: WorkflowTemplateInstallation): InstallationResponseDto {
    return {
      id: installation.id,
      templateId: installation.templateId,
      organizationId: installation.organizationId,
      installedById: installation.installedById,
      workflowId: installation.workflowId,
      version: installation.version,
      parameters: installation.parameters,
      customizations: installation.customizations,
      status: installation.status,
      metadata: installation.metadata,
      uninstalledAt: installation.uninstalledAt,
      createdAt: installation.createdAt,
      updatedAt: installation.updatedAt,
    };
  }

  private mapCategoryToResponse(category: WorkflowTemplateCategoryEntity): CategoryResponseDto {
    return {
      id: category.id,
      organizationId: category.organizationId,
      parentId: category.parentId,
      key: category.key,
      name: category.name,
      description: category.description,
      icon: category.icon,
      color: category.color,
      order: category.order,
      isActive: category.isActive,
      metadata: category.metadata,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };
  }

  private mapDebugSessionToResponse(session: WorkflowDebugSession): DebugSessionResponseDto {
    return {
      id: session.id,
      workflowId: session.workflowId,
      executionId: session.executionId,
      organizationId: session.organizationId,
      userId: session.userId,
      breakpoints: session.breakpoints,
      watchExpressions: session.watchExpressions,
      callStack: session.callStack,
      variables: session.variables,
      stepHistory: session.stepHistory,
      status: session.status,
      config: session.config,
      totalSteps: session.totalSteps,
      currentStep: session.currentStep,
      startedAt: session.startedAt,
      completedAt: session.completedAt,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    };
  }

  private mapTestRunToResponse(testRun: WorkflowTestRun): TestRunResponseDto {
    return {
      id: testRun.id,
      workflowId: testRun.workflowId,
      templateId: testRun.templateId,
      organizationId: testRun.organizationId,
      triggeredById: testRun.triggeredById,
      testCases: testRun.testCases,
      results: testRun.results,
      status: testRun.status,
      environment: testRun.environment,
      metadata: testRun.metadata,
      startedAt: testRun.startedAt,
      completedAt: testRun.completedAt,
      createdAt: testRun.createdAt,
      updatedAt: testRun.updatedAt,
    };
  }

  private async getTemplateEntity(id: string, organizationId: string): Promise<WorkflowTemplate> {
    const template = await this.templateRepository.findOne({
      where: { id, organizationId },
    });

    if (!template) {
      throw new NotFoundException(`Template ${id} not found`);
    }

    return template;
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldSessions(): Promise<void> {
    this.logger.log('Running daily cleanup of old debug sessions and test runs...');

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);

    await this.debugSessionRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .andWhere('status IN (:...statuses)', {
        statuses: ['completed', 'terminated', 'error'],
      })
      .execute();

    await this.testRunRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .andWhere('status IN (:...statuses)', {
        statuses: ['completed', 'failed', 'cancelled'],
      })
      .execute();

    this.logger.log('Daily cleanup completed');
  }
}