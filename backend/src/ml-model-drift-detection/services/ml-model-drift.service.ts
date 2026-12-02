import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import {
  MlModel,
  ModelDriftReport,
  DriftAlert,
  ModelPerformanceBaseline,
  ModelType,
  ModelStatus,
  DriftType,
  DriftSeverity,
  AlertStatus,
} from '../entities';
import {
  CreateMlModelDto,
  UpdateMlModelDto,
  MlModelResponseDto,
  ListMlModelsDto,
  CreateModelDriftReportDto,
  ModelDriftReportResponseDto,
  ListModelDriftReportsDto,
  CreateDriftAlertDto,
  DriftAlertResponseDto,
  UpdateDriftAlertDto,
  CreateModelPerformanceBaselineDto,
  ModelPerformanceBaselineResponseDto,
  DriftDetectionStatsDto,
  DriftAnalysisResultDto,
} from '../dto';

@Injectable()
export class MlModelDriftService {
  private readonly logger = new Logger(MlModelDriftService.name);

  constructor(
    @InjectRepository(MlModel)
    private readonly modelRepository: Repository<MlModel>,
    @InjectRepository(ModelDriftReport)
    private readonly driftReportRepository: Repository<ModelDriftReport>,
    @InjectRepository(DriftAlert)
    private readonly driftAlertRepository: Repository<DriftAlert>,
    @InjectRepository(ModelPerformanceBaseline)
    private readonly baselineRepository: Repository<ModelPerformanceBaseline>,
  ) {}

  // ==================== MODEL MANAGEMENT ====================

  async createModel(
    organizationId: string,
    createModelDto: CreateMlModelDto,
    userId: string,
  ): Promise<MlModel> {
    const modelId = `ML-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const model = this.modelRepository.create({
        ...createModelDto,
        organizationId,
        modelId,
        createdById: userId,
        status: ModelStatus.DRAFT,
        accuracyScore: 0,
        driftScore: 0,
        isDriftDetected: false,
      });
      return await this.modelRepository.save(model);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create ML model: ${error.message}`,
      );
    }
  }

  async findModels(
    organizationId: string,
    filters: ListMlModelsDto,
  ): Promise<{ data: MlModel[]; total: number }> {
    const query = this.modelRepository
      .createQueryBuilder('model')
      .where('model.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('model.status = :status', { status: filters.status });
    }
    if (filters.modelType) {
      query.andWhere('model.modelType = :modelType', {
        modelType: filters.modelType,
      });
    }
    if (filters.search) {
      query.andWhere(
        '(model.name ILIKE :search OR model.modelId ILIKE :search OR model.algorithm ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit).orderBy('model.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findModelById(
    organizationId: string,
    modelId: string,
  ): Promise<MlModel> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId, organizationId },
      relations: ['driftReports', 'driftAlerts', 'baselines'],
    });

    if (!model) {
      throw new NotFoundException(`ML model not found: ${modelId}`);
    }
    return model;
  }

  async findModelByModelId(
    organizationId: string,
    modelId: string,
  ): Promise<MlModel> {
    const model = await this.modelRepository.findOne({
      where: { modelId, organizationId },
      relations: ['driftReports', 'driftAlerts', 'baselines'],
    });

    if (!model) {
      throw new NotFoundException(`ML model not found with modelId: ${modelId}`);
    }
    return model;
  }

  async updateModel(
    organizationId: string,
    modelId: string,
    updateModelDto: UpdateMlModelDto,
    userId: string,
  ): Promise<MlModel> {
    const model = await this.findModelById(organizationId, modelId);
    Object.assign(model, updateModelDto, { updatedById: userId });
    return await this.modelRepository.save(model);
  }

  async deleteModel(organizationId: string, modelId: string): Promise<void> {
    const model = await this.findModelById(organizationId, modelId);
    await this.modelRepository.remove(model);
  }

  async deployModel(
    organizationId: string,
    modelId: string,
    userId: string,
  ): Promise<MlModel> {
    const model = await this.findModelById(organizationId, modelId);

    if (model.status === ModelStatus.DEPLOYED) {
      throw new BadRequestException('Model is already deployed');
    }

    model.status = ModelStatus.DEPLOYED;
    model.deployedAt = new Date();
    return await this.modelRepository.save(model);
  }

  async deprecateModel(
    organizationId: string,
    modelId: string,
    userId: string,
  ): Promise<MlModel> {
    const model = await this.findModelById(organizationId, modelId);
    model.status = ModelStatus.DEPRECATED;
    model.deprecatedAt = new Date();
    return await this.modelRepository.save(model);
  }

  // ==================== DRIFT DETECTION ====================

  async createDriftReport(
    organizationId: string,
    modelId: string,
    createDriftReportDto: CreateModelDriftReportDto,
  ): Promise<ModelDriftReport> {
    const model = await this.findModelById(organizationId, modelId);

    const reportId = `DRIFT-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const report = this.driftReportRepository.create({
        ...createDriftReportDto,
        organizationId,
        modelId,
        reportId,
      });
      const saved = await this.driftReportRepository.save(report);

      // Update model drift status
      model.isDriftDetected = createDriftReportDto.isDriftDetected;
      model.driftScore = createDriftReportDto.driftScore;
      model.lastDriftCheckAt = new Date();
      await this.modelRepository.save(model);

      // Create alert if drift detected and severity is high/critical
      if (
        createDriftReportDto.isDriftDetected &&
        (createDriftReportDto.severity === DriftSeverity.CRITICAL ||
          createDriftReportDto.severity === DriftSeverity.HIGH)
      ) {
        await this.createDriftAlertFromReport(organizationId, model, saved);
      }

      return saved;
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create drift report: ${error.message}`,
      );
    }
  }

  async findDriftReports(
    organizationId: string,
    modelId: string,
    filters: ListModelDriftReportsDto,
  ): Promise<{ data: ModelDriftReport[]; total: number }> {
    const query = this.driftReportRepository
      .createQueryBuilder('report')
      .where('report.organizationId = :organizationId', { organizationId })
      .andWhere('report.modelId = :modelId', { modelId });

    if (filters.driftType) {
      query.andWhere('report.driftType = :driftType', {
        driftType: filters.driftType,
      });
    }
    if (filters.severity) {
      query.andWhere('report.severity = :severity', {
        severity: filters.severity,
      });
    }
    if (filters.isDriftDetected !== undefined) {
      query.andWhere('report.isDriftDetected = :isDriftDetected', {
        isDriftDetected: filters.isDriftDetected,
      });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit).orderBy('report.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findDriftReportById(
    organizationId: string,
    reportId: string,
  ): Promise<ModelDriftReport> {
    const report = await this.driftReportRepository.findOne({
      where: { id: reportId, organizationId },
      relations: ['alerts'],
    });

    if (!report) {
      throw new NotFoundException(`Drift report not found: ${reportId}`);
    }
    return report;
  }

  // ==================== ALERT MANAGEMENT ====================

  async createDriftAlert(
    organizationId: string,
    modelId: string,
    createAlertDto: CreateDriftAlertDto,
  ): Promise<DriftAlert> {
    const model = await this.findModelById(organizationId, modelId);

    const alertId = `ALERT-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const alert = this.driftAlertRepository.create({
        ...createAlertDto,
        organizationId,
        modelId,
        alertId,
        status: AlertStatus.OPEN,
      });
      return await this.driftAlertRepository.save(alert);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create drift alert: ${error.message}`,
      );
    }
  }

  async findDriftAlerts(
    organizationId: string,
    modelId: string,
    filters: {
      status?: AlertStatus;
      severity?: DriftSeverity;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: DriftAlert[]; total: number }> {
    const query = this.driftAlertRepository
      .createQueryBuilder('alert')
      .where('alert.organizationId = :organizationId', { organizationId })
      .andWhere('alert.modelId = :modelId', { modelId });

    if (filters.status) {
      query.andWhere('alert.status = :status', { status: filters.status });
    }
    if (filters.severity) {
      query.andWhere('alert.severity = :severity', { severity: filters.severity });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit).orderBy('alert.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateDriftAlert(
    organizationId: string,
    alertId: string,
    updateAlertDto: UpdateDriftAlertDto,
    userId: string,
  ): Promise<DriftAlert> {
    const alert = await this.driftAlertRepository.findOne({
      where: { id: alertId, organizationId },
    });

    if (!alert) {
      throw new NotFoundException(`Drift alert not found: ${alertId}`);
    }

    Object.assign(alert, updateAlertDto);

    if (
      updateAlertDto.status === AlertStatus.ACKNOWLEDGED &&
      !alert.acknowledgedAt
    ) {
      alert.acknowledgedAt = new Date();
      alert.acknowledgedById = userId;
    }

    if (
      updateAlertDto.status === AlertStatus.RESOLVED &&
      !alert.resolvedAt
    ) {
      alert.resolvedAt = new Date();
      alert.resolvedById = userId;
    }

    return await this.driftAlertRepository.save(alert);
  }

  async deleteDriftAlert(
    organizationId: string,
    alertId: string,
  ): Promise<void> {
    const alert = await this.driftAlertRepository.findOne({
      where: { id: alertId, organizationId },
    });

    if (!alert) {
      throw new NotFoundException(`Drift alert not found: ${alertId}`);
    }

    await this.driftAlertRepository.remove(alert);
  }

  // ==================== BASELINE MANAGEMENT ====================

  async createBaseline(
    organizationId: string,
    modelId: string,
    createBaselineDto: CreateModelPerformanceBaselineDto,
  ): Promise<ModelPerformanceBaseline> {
    const model = await this.findModelById(organizationId, modelId);

    const baselineId = `BASE-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    // If setting as active, deactivate other baselines
    if (createBaselineDto.isActive) {
      await this.baselineRepository.update(
        { organizationId, modelId },
        { isActive: false },
      );
    }

    try {
      const baseline = this.baselineRepository.create({
        ...createBaselineDto,
        organizationId,
        modelId,
        baselineId,
        isActive: createBaselineDto.isActive ?? false,
      });
      return await this.baselineRepository.save(baseline);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create performance baseline: ${error.message}`,
      );
    }
  }

  async findBaselines(
    organizationId: string,
    modelId: string,
  ): Promise<ModelPerformanceBaseline[]> {
    return this.baselineRepository.find({
      where: { organizationId, modelId },
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== STATS & ANALYSIS ====================

  async getDriftDetectionStats(
    organizationId: string,
  ): Promise<DriftDetectionStatsDto> {
    const models = await this.modelRepository.find({
      where: { organizationId },
    });

    const totalModels = models.length;
    const deployedModels = models.filter(
      (m) => m.status === ModelStatus.DEPLOYED,
    ).length;
    const modelsWithDrift = models.filter((m) => m.isDriftDetected).length;

    const driftReports = await this.driftReportRepository.find({
      where: { organizationId },
    });

    const totalDriftReports = driftReports.length;

    const alerts = await this.driftAlertRepository.find({
      where: { organizationId },
    });

    const criticalAlerts = alerts.filter(
      (a) => a.severity === DriftSeverity.CRITICAL,
    ).length;
    const highAlerts = alerts.filter(
      (a) => a.severity === DriftSeverity.HIGH,
    ).length;
    const mediumAlerts = alerts.filter(
      (a) => a.severity === DriftSeverity.MEDIUM,
    ).length;
    const lowAlerts = alerts.filter(
      (a) => a.severity === DriftSeverity.LOW,
    ).length;
    const openAlerts = alerts.filter(
      (a) => a.status === AlertStatus.OPEN,
    ).length;
    const acknowledgedAlerts = alerts.filter(
      (a) => a.status === AlertStatus.ACKNOWLEDGED,
    ).length;
    const resolvedAlerts = alerts.filter(
      (a) => a.status === AlertStatus.RESOLVED,
    ).length;

    const averageDriftScore =
      driftReports.length > 0
        ? driftReports.reduce((sum, r) => sum + Number(r.driftScore), 0) /
          driftReports.length
        : 0;

    const modelsByType: Record<ModelType, number> = {
      [ModelType.CLASSIFICATION]: 0,
      [ModelType.REGRESSION]: 0,
      [ModelType.CLUSTERING]: 0,
      [ModelType.FORECASTING]: 0,
      [ModelType.NLP]: 0,
      [ModelType.COMPUTER_VISION]: 0,
      [ModelType.RECOMMENDATION]: 0,
      [ModelType.ANOMALY_DETECTION]: 0,
      [ModelType.GENERATIVE_AI]: 0,
    };
    for (const model of models) {
      modelsByType[model.modelType] = (modelsByType[model.modelType] || 0) + 1;
    }

    const driftReportsByType: Record<DriftType, number> = {
      [DriftType.DATA_DRIFT]: 0,
      [DriftType.CONCEPT_DRIFT]: 0,
      [DriftType.PREDICTION_DRIFT]: 0,
      [DriftType.FEATURE_DRIFT]: 0,
      [DriftType.LABEL_DRIFT]: 0,
    };
    for (const report of driftReports) {
      driftReportsByType[report.driftType] =
        (driftReportsByType[report.driftType] || 0) + 1;
    }

    const alertsBySeverity: Record<DriftSeverity, number> = {
      [DriftSeverity.CRITICAL]: criticalAlerts,
      [DriftSeverity.HIGH]: highAlerts,
      [DriftSeverity.MEDIUM]: mediumAlerts,
      [DriftSeverity.LOW]: lowAlerts,
      [DriftSeverity.INFO]: 0,
    };

    const recentDriftReports = driftReports
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 10)
      .map((r) => this.toDriftReportResponseDto(r));

    const recentAlerts = alerts
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 10)
      .map((a) => this.toDriftAlertResponseDto(a));

    return {
      totalModels,
      deployedModels,
      modelsWithDrift,
      totalDriftReports,
      criticalAlerts,
      highAlerts,
      mediumAlerts,
      lowAlerts,
      openAlerts,
      acknowledgedAlerts,
      resolvedAlerts,
      averageDriftScore: Math.round(averageDriftScore * 10000) / 10000,
      modelsByType,
      driftReportsByType,
      alertsBySeverity,
      recentDriftReports,
      recentAlerts,
    };
  }

  async runDriftAnalysis(
    organizationId: string,
    modelId: string,
  ): Promise<DriftAnalysisResultDto> {
    const model = await this.findModelById(organizationId, modelId);

    // Simulate drift analysis
    const driftScore = Math.random();
    const threshold = 0.3;
    const isDriftDetected = driftScore > threshold;

    let severity: DriftSeverity = DriftSeverity.INFO;
    if (driftScore > 0.8) severity = DriftSeverity.CRITICAL;
    else if (driftScore > 0.6) severity = DriftSeverity.HIGH;
    else if (driftScore > 0.4) severity = DriftSeverity.MEDIUM;
    else if (driftScore > 0.3) severity = DriftSeverity.LOW;

    const affectedFeatures = [
      'feature_1',
      'feature_3',
      'feature_7',
    ].filter(() => Math.random() > 0.5);

    const recommendations = [
      'Retrain model with recent data',
      'Review feature engineering pipeline',
      'Validate data source quality',
      'Consider model ensemble approach',
    ];

    return {
      modelId: model.modelId,
      modelName: model.name,
      driftType: DriftType.DATA_DRIFT,
      driftScore: Math.round(driftScore * 10000) / 10000,
      threshold,
      isDriftDetected,
      severity,
      affectedFeatures,
      recommendations,
      timestamp: new Date(),
    };
  }

  private async createDriftAlertFromReport(
    organizationId: string,
    model: MlModel,
    report: ModelDriftReport,
  ): Promise<void> {
    const alertId = `ALERT-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    const alert = this.driftAlertRepository.create({
      organizationId,
      modelId: model.id,
      driftReportId: report.id,
      alertId,
      title: `Drift Detected: ${report.driftType} on ${model.name}`,
      description: `Automated drift detection identified ${report.driftType} with severity ${report.severity} and drift score ${report.driftScore}.`,
      severity: report.severity,
      status: AlertStatus.OPEN,
      recommendedAction: 'Review model performance and consider retraining',
      evidence: {
        driftReportId: report.reportId,
        driftScore: report.driftScore,
        threshold: report.threshold,
      },
    });

    await this.driftAlertRepository.save(alert);
  }

  private toDriftReportResponseDto(
    report: ModelDriftReport,
  ): ModelDriftReportResponseDto {
    return {
      id: report.id,
      organizationId: report.organizationId,
      modelId: report.modelId,
      reportId: report.reportId,
      driftType: report.driftType,
      severity: report.severity,
      driftScore: Number(report.driftScore),
      threshold: Number(report.threshold),
      isDriftDetected: report.isDriftDetected,
      affectedFeatures: report.affectedFeatures,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
    };
  }

  private toDriftAlertResponseDto(alert: DriftAlert): DriftAlertResponseDto {
    return {
      id: alert.id,
      organizationId: alert.organizationId,
      modelId: alert.modelId,
      alertId: alert.alertId,
      title: alert.title,
      description: alert.description,
      severity: alert.severity,
      status: alert.status,
      assignedToId: alert.assignedToId,
      recommendedAction: alert.recommendedAction,
      acknowledgedAt: alert.acknowledgedAt,
      resolvedAt: alert.resolvedAt,
      createdAt: alert.createdAt,
      updatedAt: alert.updatedAt,
    };
  }

  private toModelResponseDto(model: MlModel): MlModelResponseDto {
    return {
      id: model.id,
      organizationId: model.organizationId,
      modelId: model.modelId,
      name: model.name,
      description: model.description,
      modelType: model.modelType,
      status: model.status,
      version: model.version,
      algorithm: model.algorithm,
      framework: model.framework,
      frameworkVersion: model.frameworkVersion,
      accuracyScore: Number(model.accuracyScore),
      driftScore: Number(model.driftScore),
      isDriftDetected: model.isDriftDetected,
      lastDriftCheckAt: model.lastDriftCheckAt,
      deployedAt: model.deployedAt,
      deprecatedAt: model.deprecatedAt,
      createdAt: model.createdAt,
      updatedAt: model.updatedAt,
    };
  }

  @OnEvent('ml.model.drift.detected')
  async handleDriftDetected(payload: {
    organizationId: string;
    modelId: string;
    driftScore: number;
  }) {
    this.logger.log(
      `ML model drift detected: model ${payload.modelId} in org ${payload.organizationId} with score ${payload.driftScore}`,
    );
  }
}
