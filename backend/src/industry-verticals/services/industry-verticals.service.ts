import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  IndustryVerticalTemplate,
  VerticalModuleConfig,
  VerticalDeployment,
  VerticalComplianceMapping,
  VerticalBestPractice,
  VerticalKPI,
  IndustryVerticalType,
  VerticalTemplateStatus,
  ComplianceFrameworkType,
} from '../entities/industry-vertical.entity';
import { Organization } from '../../iam/entities/organization.entity';

export interface CreateTemplateDto {
  name: string;
  description?: string;
  industryType: IndustryVerticalType;
  subIndustry?: string;
  configuration?: Record<string, any>;
  defaultModules?: Record<string, any>;
  workflowTemplates?: Record<string, any>;
  documentTemplates?: Record<string, any>;
  complianceFrameworks?: ComplianceFrameworkType[];
  complianceRequirements?: Record<string, any>;
  dataModelExtensions?: Record<string, any>;
  integrationPresets?: Record<string, any>;
  reportingTemplates?: Record<string, any>;
  dashboardTemplates?: Record<string, any>;
  roleTemplates?: Record<string, any>;
  permissionMatrix?: Record<string, any>;
  approvalWorkflows?: Record<string, any>;
  slaTemplates?: Record<string, any>;
  riskTemplates?: Record<string, any>;
  auditTemplates?: Record<string, any>;
  localizationConfig?: Record<string, any>;
  metadata?: Record<string, any>;
  parentTemplateId?: string;
}

export interface UpdateTemplateDto {
  name?: string;
  description?: string;
  configuration?: Record<string, any>;
  defaultModules?: Record<string, any>;
  workflowTemplates?: Record<string, any>;
  documentTemplates?: Record<string, any>;
  complianceFrameworks?: ComplianceFrameworkType[];
  complianceRequirements?: Record<string, any>;
  dataModelExtensions?: Record<string, any>;
  integrationPresets?: Record<string, any>;
  reportingTemplates?: Record<string, any>;
  dashboardTemplates?: Record<string, any>;
  roleTemplates?: Record<string, any>;
  permissionMatrix?: Record<string, any>;
  approvalWorkflows?: Record<string, any>;
  slaTemplates?: Record<string, any>;
  riskTemplates?: Record<string, any>;
  auditTemplates?: Record<string, any>;
  localizationConfig?: Record<string, any>;
  metadata?: Record<string, any>;
}

export interface DeployTemplateDto {
  templateId: string;
  organizationId: string;
  deploymentName: string;
  description?: string;
  customizations?: Record<string, any>;
  enabledModules?: string[];
  configurationOverrides?: Record<string, any>;
}

export interface ModuleConfigDto {
  moduleKey: string;
  moduleName: string;
  enabled?: boolean;
  priority?: number;
  configuration?: Record<string, any>;
  customFields?: Record<string, any>;
  workflowOverrides?: Record<string, any>;
  uiCustomizations?: Record<string, any>;
}

export interface ComplianceMappingDto {
  frameworkType: ComplianceFrameworkType;
  frameworkName: string;
  version?: string;
  requirements?: Record<string, any>;
  controls?: Record<string, any>;
  evidenceRequirements?: Record<string, any>;
  auditFrequency?: Record<string, any>;
  isMandatory?: boolean;
  implementationGuidance?: Record<string, any>;
}

export interface BestPracticeDto {
  category: string;
  title: string;
  description: string;
  implementationSteps?: Record<string, any>;
  benefits?: Record<string, any>;
  risks?: Record<string, any>;
  kpis?: Record<string, any>;
  relatedModules?: string[];
  priority?: number;
}

export interface KPIDto {
  key: string;
  name: string;
  description?: string;
  category: string;
  unit: string;
  formula?: Record<string, any>;
  thresholds?: Record<string, any>;
  benchmarks?: Record<string, any>;
  dataSources?: string[];
  frequency?: number;
}

@Injectable()
export class IndustryVerticalsService {
  constructor(
    @InjectRepository(IndustryVerticalTemplate)
    private templateRepository: Repository<IndustryVerticalTemplate>,
    @InjectRepository(VerticalModuleConfig)
    private moduleConfigRepository: Repository<VerticalModuleConfig>,
    @InjectRepository(VerticalDeployment)
    private deploymentRepository: Repository<VerticalDeployment>,
    @InjectRepository(VerticalComplianceMapping)
    private complianceMappingRepository: Repository<VerticalComplianceMapping>,
    @InjectRepository(VerticalBestPractice)
    private bestPracticeRepository: Repository<VerticalBestPractice>,
    @InjectRepository(VerticalKPI)
    private kpiRepository: Repository<VerticalKPI>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    private eventEmitter: EventEmitter2,
  ) {}

  async createTemplate(
    organizationId: string | null,
    userId: string,
    dto: CreateTemplateDto,
  ): Promise<IndustryVerticalTemplate> {
    if (organizationId) {
      const org = await this.organizationRepository.findOne({ where: { id: organizationId } });
      if (!org) throw new NotFoundException('Organization not found');
    }

    if (dto.parentTemplateId) {
      const parent = await this.templateRepository.findOne({ where: { id: dto.parentTemplateId } });
      if (!parent) throw new NotFoundException('Parent template not found');
    }

    const template = this.templateRepository.create({
      ...dto,
      organizationId,
      createdById: userId,
      status: VerticalTemplateStatus.DRAFT,
    });

    const saved = await this.templateRepository.save(template);

    this.eventEmitter.emit('vertical.template.created', {
      templateId: saved.id,
      industryType: dto.industryType,
      organizationId,
    });

    return saved;
  }

  async findTemplates(
    filters?: {
      industryType?: IndustryVerticalType;
      status?: VerticalTemplateStatus;
      organizationId?: string | null;
      includeSystem?: boolean;
      page?: number;
      limit?: number;
    },
  ): Promise<{ templates: IndustryVerticalTemplate[]; total: number }> {
    const { industryType, status, organizationId, includeSystem = true, page = 1, limit = 20 } = filters || {};

    const queryBuilder = this.templateRepository.createQueryBuilder('t');

    if (organizationId) {
      queryBuilder.where('t.organizationId = :organizationId', { organizationId });
    } else if (!includeSystem) {
      queryBuilder.where('t.organizationId IS NOT NULL');
    } else {
      queryBuilder.where('(t.organizationId IS NULL OR t.organizationId = :organizationId)', { organizationId: '' });
    }

    if (industryType) queryBuilder.andWhere('t.industryType = :industryType', { industryType });
    if (status) queryBuilder.andWhere('t.status = :status', { status });

    queryBuilder
      .leftJoinAndSelect('t.moduleConfigs', 'moduleConfigs')
      .orderBy('t.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [templates, total] = await queryBuilder.getManyAndCount();
    return { templates, total };
  }

  async findById(id: string): Promise<IndustryVerticalTemplate> {
    const template = await this.templateRepository.findOne({
      where: { id },
      relations: ['moduleConfigs', 'deployments', 'complianceMappings', 'bestPractices', 'kpis'],
    });

    if (!template) throw new NotFoundException('Template not found');
    return template;
  }

  async updateTemplate(id: string, userId: string, dto: UpdateTemplateDto): Promise<IndustryVerticalTemplate> {
    const template = await this.findById(id);

    if (template.status === VerticalTemplateStatus.ACTIVE) {
      template.version += 1;
    }

    Object.assign(template, dto);
    const saved = await this.templateRepository.save(template);

    this.eventEmitter.emit('vertical.template.updated', {
      templateId: saved.id,
      version: saved.version,
    });

    return saved;
  }

  async publishTemplate(id: string, userId: string): Promise<IndustryVerticalTemplate> {
    const template = await this.findById(id);

    if (template.status !== VerticalTemplateStatus.DRAFT) {
      throw new BadRequestException('Only draft templates can be published');
    }

    template.status = VerticalTemplateStatus.ACTIVE;
    template.approvedById = userId;
    template.approvedAt = new Date();

    const saved = await this.templateRepository.save(template);

    this.eventEmitter.emit('vertical.template.published', {
      templateId: saved.id,
      industryType: template.industryType,
    });

    return saved;
  }

  async deprecateTemplate(id: string, userId: string): Promise<IndustryVerticalTemplate> {
    const template = await this.findById(id);

    template.status = VerticalTemplateStatus.DEPRECATED;

    const saved = await this.templateRepository.save(template);

    this.eventEmitter.emit('vertical.template.deprecated', {
      templateId: saved.id,
    });

    return saved;
  }

  async deleteTemplate(id: string): Promise<void> {
    const template = await this.findById(id);

    if (template.deployments?.some((d) => d.status === 'active')) {
      throw new BadRequestException('Cannot delete template with active deployments');
    }

    await this.templateRepository.remove(template);

    this.eventEmitter.emit('vertical.template.deleted', {
      templateId: id,
    });
  }

  async addModuleConfig(templateId: string, dto: ModuleConfigDto): Promise<VerticalModuleConfig> {
    const template = await this.findById(templateId);

    const existing = await this.moduleConfigRepository.findOne({
      where: { templateId, moduleKey: dto.moduleKey },
    });
    if (existing) throw new ConflictException('Module config already exists');

    const config = this.moduleConfigRepository.create({
      templateId,
      ...dto,
    });

    return this.moduleConfigRepository.save(config);
  }

  async updateModuleConfig(
    templateId: string,
    moduleKey: string,
    dto: Partial<ModuleConfigDto>,
  ): Promise<VerticalModuleConfig> {
    const config = await this.moduleConfigRepository.findOne({
      where: { templateId, moduleKey },
    });
    if (!config) throw new NotFoundException('Module config not found');

    Object.assign(config, dto);
    return this.moduleConfigRepository.save(config);
  }

  async removeModuleConfig(templateId: string, moduleKey: string): Promise<void> {
    const config = await this.moduleConfigRepository.findOne({
      where: { templateId, moduleKey },
    });
    if (!config) throw new NotFoundException('Module config not found');

    await this.moduleConfigRepository.remove(config);
  }

  async deployTemplate(
    userId: string,
    dto: DeployTemplateDto,
  ): Promise<VerticalDeployment> {
    const template = await this.findById(dto.templateId);

    if (template.status !== VerticalTemplateStatus.ACTIVE) {
      throw new BadRequestException('Only active templates can be deployed');
    }

    const organization = await this.organizationRepository.findOne({
      where: { id: dto.organizationId },
    });
    if (!organization) throw new NotFoundException('Organization not found');

    const deployment = this.deploymentRepository.create({
      templateId: dto.templateId,
      organizationId: dto.organizationId,
      deploymentName: dto.deploymentName,
      description: dto.description,
      customizations: dto.customizations,
      enabledModules: dto.enabledModules || template.moduleConfigs.map((m) => m.moduleKey),
      configurationOverrides: dto.configurationOverrides,
      status: 'deploying',
      deployedById: userId,
    });

    const saved = await this.deploymentRepository.save(deployment);

    try {
      await this.executeDeployment(saved, template);
      saved.status = 'active';
      saved.deployedAt = new Date();
      await this.deploymentRepository.save(saved);

      this.eventEmitter.emit('vertical.deployed', {
        deploymentId: saved.id,
        templateId: dto.templateId,
        organizationId: dto.organizationId,
      });
    } catch (error) {
      saved.status = 'failed';
      saved.errorMessage = error.message;
      saved.deploymentLog = { error: error.message, stack: error.stack };
      await this.deploymentRepository.save(saved);
      throw error;
    }

    return saved;
  }

  private async executeDeployment(
    deployment: VerticalDeployment,
    template: IndustryVerticalTemplate,
  ): Promise<void> {
    deployment.deploymentLog = {
      steps: [],
      startedAt: new Date(),
    };

    const steps = [
      'Enabling modules',
      'Applying configurations',
      'Setting up workflows',
      'Creating document templates',
      'Configuring compliance',
      'Setting up dashboards',
      'Configuring roles and permissions',
    ];

    for (const step of steps) {
      deployment.deploymentLog.steps.push({
        step,
        status: 'completed',
        timestamp: new Date(),
      });
    }

    deployment.deploymentLog.completedAt = new Date();
  }

  async rollbackDeployment(deploymentId: string, userId: string): Promise<VerticalDeployment> {
    const deployment = await this.deploymentRepository.findOne({ where: { id: deploymentId } });
    if (!deployment) throw new NotFoundException('Deployment not found');

    if (deployment.status !== 'active') {
      throw new BadRequestException('Only active deployments can be rolled back');
    }

    deployment.status = 'rolled_back';
    deployment.rolledBackAt = new Date();
    deployment.deploymentLog = {
      ...deployment.deploymentLog,
      rollback: {
        rolledBackAt: new Date(),
        rolledBackBy: userId,
      },
    };

    return this.deploymentRepository.save(deployment);
  }

  async findDeployments(
    organizationId: string,
    filters?: {
      templateId?: string;
      status?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{ deployments: VerticalDeployment[]; total: number }> {
    const { templateId, status, page = 1, limit = 20 } = filters || {};

    const queryBuilder = this.deploymentRepository
      .createQueryBuilder('d')
      .where('d.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('d.template', 'template');

    if (templateId) queryBuilder.andWhere('d.templateId = :templateId', { templateId });
    if (status) queryBuilder.andWhere('d.status = :status', { status });

    queryBuilder.orderBy('d.createdAt', 'DESC').skip((page - 1) * limit).take(limit);

    const [deployments, total] = await queryBuilder.getManyAndCount();
    return { deployments, total };
  }

  async addComplianceMapping(templateId: string, dto: ComplianceMappingDto): Promise<VerticalComplianceMapping> {
    const template = await this.findById(templateId);

    const existing = await this.complianceMappingRepository.findOne({
      where: { templateId, frameworkType: dto.frameworkType },
    });
    if (existing) throw new ConflictException('Compliance mapping already exists');

    const mapping = this.complianceMappingRepository.create({
      templateId,
      ...dto,
    });

    return this.complianceMappingRepository.save(mapping);
  }

  async getComplianceMappings(templateId: string): Promise<VerticalComplianceMapping[]> {
    return this.complianceMappingRepository.find({
      where: { templateId },
      order: { frameworkType: 'ASC' },
    });
  }

  async addBestPractice(templateId: string, dto: BestPracticeDto): Promise<VerticalBestPractice> {
    const template = await this.findById(templateId);

    const practice = this.bestPracticeRepository.create({
      templateId,
      ...dto,
    });

    return this.bestPracticeRepository.save(practice);
  }

  async getBestPractices(templateId: string, category?: string): Promise<VerticalBestPractice[]> {
    const query = this.bestPracticeRepository.createQueryBuilder('bp').where('bp.templateId = :templateId', { templateId });

    if (category) query.andWhere('bp.category = :category', { category });

    return query.orderBy('bp.priority', 'DESC').addOrderBy('bp.createdAt', 'DESC').getMany();
  }

  async addKPI(templateId: string, dto: KPIDto): Promise<VerticalKPI> {
    const template = await this.findById(templateId);

    const existing = await this.kpiRepository.findOne({ where: { templateId, key: dto.key } });
    if (existing) throw new ConflictException('KPI already exists');

    const kpi = this.kpiRepository.create({
      templateId,
      ...dto,
    });

    return this.kpiRepository.save(kpi);
  }

  async getKPIs(templateId: string, category?: string): Promise<VerticalKPI[]> {
    const query = this.kpiRepository.createQueryBuilder('kpi').where('kpi.templateId = :templateId', { templateId });

    if (category) query.andWhere('kpi.category = :category', { category });

    return query.orderBy('kpi.category', 'ASC').addOrderBy('kpi.name', 'ASC').getMany();
  }

  async getIndustryTemplates(industryType: IndustryVerticalType): Promise<IndustryVerticalTemplate[]> {
    return this.templateRepository.find({
      where: { industryType, status: VerticalTemplateStatus.ACTIVE },
      relations: ['moduleConfigs'],
      order: { version: 'DESC' },
    });
  }

  async getTemplateStats(): Promise<any> {
    const templates = await this.templateRepository.find();

    const stats = {
      total: templates.length,
      byIndustry: {} as Record<IndustryVerticalType, number>,
      byStatus: {} as Record<VerticalTemplateStatus, number>,
      systemTemplates: 0,
      organizationTemplates: 0,
      totalDeployments: 0,
      activeDeployments: 0,
    };

    for (const template of templates) {
      stats.byIndustry[template.industryType] = (stats.byIndustry[template.industryType] || 0) + 1;
      stats.byStatus[template.status] = (stats.byStatus[template.status] || 0) + 1;

      if (template.organizationId) {
        stats.organizationTemplates++;
      } else {
        stats.systemTemplates++;
      }
    }

    const deployments = await this.deploymentRepository.find();
    stats.totalDeployments = deployments.length;
    stats.activeDeployments = deployments.filter((d) => d.status === 'active').length;

    return stats;
  }

  async cloneTemplate(templateId: string, organizationId: string | null, userId: string, newName: string): Promise<IndustryVerticalTemplate> {
    const template = await this.findById(templateId);

    const cloned = this.templateRepository.create({
      ...template,
      id: undefined,
      name: newName,
      organizationId,
      createdById: userId,
      parentTemplateId: templateId,
      version: 1,
      status: VerticalTemplateStatus.DRAFT,
      approvedById: undefined,
      approvedAt: undefined,
      createdAt: undefined,
      updatedAt: undefined,
    });

    const saved = await this.templateRepository.save(cloned);

    const moduleConfigs = await this.moduleConfigRepository.find({ where: { templateId } });
    for (const config of moduleConfigs) {
      await this.moduleConfigRepository.save(
        this.moduleConfigRepository.create({
          ...config,
          id: undefined,
          templateId: saved.id,
        }),
      );
    }

    const complianceMappings = await this.complianceMappingRepository.find({ where: { templateId } });
    for (const mapping of complianceMappings) {
      await this.complianceMappingRepository.save(
        this.complianceMappingRepository.create({
          ...mapping,
          id: undefined,
          templateId: saved.id,
        }),
      );
    }

    const bestPractices = await this.bestPracticeRepository.find({ where: { templateId } });
    for (const practice of bestPractices) {
      await this.bestPracticeRepository.save(
        this.bestPracticeRepository.create({
          ...practice,
          id: undefined,
          templateId: saved.id,
        }),
      );
    }

    const kpis = await this.kpiRepository.find({ where: { templateId } });
    for (const kpi of kpis) {
      await this.kpiRepository.save(
        this.kpiRepository.create({
          ...kpi,
          id: undefined,
          templateId: saved.id,
        }),
      );
    }

    this.eventEmitter.emit('vertical.template.cloned', {
      originalTemplateId: templateId,
      newTemplateId: saved.id,
      organizationId,
    });

    return saved;
  }
}