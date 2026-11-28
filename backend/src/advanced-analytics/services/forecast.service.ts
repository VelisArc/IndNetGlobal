import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomUUID } from 'node:crypto';
import {
  Forecast,
  ForecastType,
  ForecastMethod,
  ForecastStatus,
  ForecastFrequency,
  ForecastRequest,
  ForecastResult,
} from '../entities/forecast.entity';
import { DocumentService } from '../../document/document.service';

interface TimeSeriesDataPoint {
  timestamp: Date;
  value: number;
  features?: Record<string, number>;
}

interface ModelClient {
  train(data: TimeSeriesDataPoint[], config: Record<string, any>): Promise<{
    model_id: string;
    metrics: Forecast['validation_metrics'];
    artifacts: any;
    feature_importance: Forecast['feature_importance'];
  }>;
  predict(modelId: string, horizon: number, features?: Record<string, number>[]): Promise<Array<{
    predicted: number;
    lower_bound: number;
    upper_bound: number;
    confidence: number;
  }>>;
  evaluate(modelId: string, testData: TimeSeriesDataPoint[]): Promise<Forecast['validation_metrics']>;
}

interface ForecastModelState {
  method: ForecastMethod;
  history: TimeSeriesDataPoint[];
  alpha: number;
  windowSize: number;
  residualStdDev: number;
}

@Injectable()
export class ForecastService {
  private readonly logger = new Logger(ForecastService.name);
  private models: Map<string, ModelClient> = new Map();
  private readonly modelStates = new Map<string, ForecastModelState>();

  constructor(
    @InjectRepository(Forecast)
    private readonly forecastRepo: Repository<Forecast>,
    private readonly documentService: DocumentService,
  ) {
    this.initializeModels();
  }

  private initializeModels() {
    this.models.set('statistical', {
      train: async (data, config) => {
        if (data.length < 2) throw new BadRequestException('At least two training observations are required');
        const method = config.method as ForecastMethod;
        const alpha = Number(config.alpha ?? config.smoothing_level ?? 0.3);
        const windowSize = Number(config.window_size ?? config.window ?? Math.min(3, data.length));
        if (method === ForecastMethod.EXPONENTIAL_SMOOTHING && (!Number.isFinite(alpha) || alpha <= 0 || alpha > 1)) {
          throw new BadRequestException('Exponential smoothing alpha must be greater than zero and at most one');
        }
        if (method === ForecastMethod.MOVING_AVERAGE && (!Number.isSafeInteger(windowSize) || windowSize < 1)) {
          throw new BadRequestException('Moving average window_size must be a positive integer');
        }

        const actual = data.slice(1).map((point) => point.value);
        const predicted = data.slice(1).map((_, index) => this.predictValue(
          data.slice(0, index + 1),
          method,
          alpha,
          windowSize,
        ));
        const residuals = actual.map((value, index) => value - predicted[index]);
        const modelId = `${method}_${randomUUID()}`;
        const state: ForecastModelState = {
          method,
          history: [...data],
          alpha,
          windowSize,
          residualStdDev: this.std(residuals),
        };
        this.modelStates.set(modelId, state);
        return {
          model_id: modelId,
          metrics: this.calculateAccuracyMetrics(actual, predicted, data.map((point) => point.value)),
          artifacts: { method, alpha, window_size: windowSize, observations: data.length },
          feature_importance: [],
        };
      },
      predict: async (modelId, horizon) => {
        const state = this.modelStates.get(modelId);
        if (!state) throw new NotFoundException('Forecast model state is unavailable');
        if (!Number.isSafeInteger(horizon) || horizon < 1 || horizon > 500) {
          throw new BadRequestException('Forecast horizon must be between 1 and 500');
        }
        return Array.from({ length: horizon }, (_, index) => {
          const step = index + 1;
          const predicted = this.predictValue(state.history, state.method, state.alpha, state.windowSize);
          const margin = 1.96 * state.residualStdDev * Math.sqrt(step);
          return { predicted, lower_bound: predicted - margin, upper_bound: predicted + margin, confidence: 0.95 };
        });
      },
      evaluate: async (modelId, testData) => {
        const state = this.modelStates.get(modelId);
        if (!state) throw new NotFoundException('Forecast model state is unavailable');
        if (testData.length === 0) throw new BadRequestException('Forecast validation data is empty');
        const history = [...state.history];
        const predicted: number[] = [];
        for (const observation of testData) {
          predicted.push(this.predictValue(history, state.method, state.alpha, state.windowSize));
          history.push(observation);
        }
        return this.calculateAccuracyMetrics(
          testData.map((point) => point.value),
          predicted,
          state.history.map((point) => point.value),
        );
      },
    });
  }

  private getModelClient(method: ForecastMethod): ModelClient {
    if ([ForecastMethod.MOVING_AVERAGE, ForecastMethod.EXPONENTIAL_SMOOTHING].includes(method)) {
      return this.models.get('statistical')!;
    }
    throw new ServiceUnavailableException(`No forecast engine is configured for ${method}`);
  }

  private predictValue(
    history: TimeSeriesDataPoint[],
    method: ForecastMethod,
    alpha: number,
    windowSize: number,
  ): number {
    const values = history.map((point) => point.value);
    if (!values.length) throw new BadRequestException('Forecast history is empty');
    if (method === ForecastMethod.MOVING_AVERAGE) {
      const window = values.slice(-Math.min(windowSize, values.length));
      return this.mean(window);
    }
    let level = values[0];
    for (let index = 1; index < values.length; index++) {
      level = alpha * values[index] + (1 - alpha) * level;
    }
    return level;
  }

  private calculateAccuracyMetrics(
    actual: number[],
    predicted: number[],
    history: number[],
  ): NonNullable<Forecast['validation_metrics']> {
    const count = Math.min(actual.length, predicted.length);
    if (count === 0) throw new BadRequestException('Forecast evaluation data is empty');
    const pairs = Array.from({ length: count }, (_, index) => ({
      actual: actual[index],
      predicted: predicted[index],
    }));
    const errors = pairs.map((pair) => pair.actual - pair.predicted);
    const absoluteErrors = errors.map(Math.abs);
    const mae = this.mean(absoluteErrors);
    const mse = this.mean(errors.map((error) => error * error));
    const rmse = Math.sqrt(mse);
    const mape = this.mean(pairs.map((pair) => Math.abs(pair.actual - pair.predicted) / Math.max(Math.abs(pair.actual), Number.EPSILON))) * 100;
    const smape = this.mean(pairs.map((pair) => 2 * Math.abs(pair.actual - pair.predicted) /
      Math.max(Math.abs(pair.actual) + Math.abs(pair.predicted), Number.EPSILON))) * 100;
    const actualMean = this.mean(pairs.map((pair) => pair.actual));
    const totalVariation = pairs.reduce((sum, pair) => sum + (pair.actual - actualMean) ** 2, 0);
    const unexplainedVariation = errors.reduce((sum, error) => sum + error ** 2, 0);
    const naiveErrors = history.slice(1).map((value, index) => Math.abs(value - history[index]));
    const naiveMae = naiveErrors.length ? this.mean(naiveErrors) : 0;
    return {
      mae,
      mse,
      rmse,
      mape,
      smape,
      r2: totalVariation > 0 ? 1 - unexplainedVariation / totalVariation : 0,
      mase: naiveMae > 0 ? mae / naiveMae : 0,
      mae_percentage: mape,
      bias: this.mean(errors),
    };
  }

  private parseFrequency(frequency: ForecastFrequency): { interval: number; unit: 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year' } {
    switch (frequency) {
      case ForecastFrequency.HOURLY: return { interval: 1, unit: 'hour' };
      case ForecastFrequency.DAILY: return { interval: 1, unit: 'day' };
      case ForecastFrequency.WEEKLY: return { interval: 1, unit: 'week' };
      case ForecastFrequency.BIWEEKLY: return { interval: 2, unit: 'week' };
      case ForecastFrequency.MONTHLY: return { interval: 1, unit: 'month' };
      case ForecastFrequency.QUARTERLY: return { interval: 3, unit: 'month' };
      case ForecastFrequency.YEARLY: return { interval: 1, unit: 'year' };
      default: throw new BadRequestException(`Forecast frequency ${frequency} is not supported`);
    }
  }

  async createForecast(
    organizationId: string,
    createdBy: string,
    request: ForecastRequest,
  ): Promise<Forecast> {
    if (!request.name?.trim()) throw new BadRequestException('Forecast name is required');
    if (!Object.values(ForecastType).includes(request.type)) throw new BadRequestException('Forecast type is invalid');
    if (!Object.values(ForecastMethod).includes(request.method)) throw new BadRequestException('Forecast method is invalid');
    this.getModelClient(request.method);
    if (!Object.values(ForecastFrequency).includes(request.frequency) || request.frequency === ForecastFrequency.CUSTOM) {
      throw new BadRequestException('Forecast frequency is invalid or unsupported');
    }
    if (!Number.isSafeInteger(request.horizon) || request.horizon < 1 || request.horizon > 500) {
      throw new BadRequestException('Forecast horizon must be between 1 and 500');
    }
    if (!request.training_data || (!request.training_data.data?.length && !request.training_data.source)) {
      throw new BadRequestException('Provide training_data.data or a CSV/JSON document in training_data.source');
    }
    if (request.training_data.data && !Array.isArray(request.training_data.data)) {
      throw new BadRequestException('training_data.data must be an array');
    }
    if (request.training_data.features && !Array.isArray(request.training_data.features)) {
      throw new BadRequestException('training_data.features must be an array');
    }

    if (request.training_data?.source) {
      await this.documentService.getDocumentById(organizationId, request.training_data.source);
    }

    const forecast = this.forecastRepo.create({
      id: randomUUID(),
      organizationId,
      createdBy,
      name: request.name,
      description: request.description,
      type: request.type,
      entity_type: request.entity_type,
      entity_id: request.entity_id,
      method: request.method,
      custom_model_id: request.custom_model_id,
      hyperparameters: request.hyperparameters || {},
      frequency: request.frequency,
      horizon: request.horizon,
      history_periods: request.history_periods || 12,
      trainingData: request.training_data,
      status: ForecastStatus.DRAFT,
    });

    const saved = await this.forecastRepo.save(forecast);

    // Start training asynchronously
    this.trainForecast(saved.id).catch(err => {
      this.logger.error(`Forecast ${saved.id} training failed: ${err.message}`);
    });

    return saved;
  }

  private async trainForecast(forecastId: string): Promise<void> {
    const forecast = await this.forecastRepo.findOne({ where: { id: forecastId } });
    if (!forecast) return;

    try {
      forecast.status = ForecastStatus.TRAINING;
      forecast.training_started_at = new Date();
      await this.forecastRepo.save(forecast);

      // Fetch training data
      const trainingData = await this.fetchTrainingData(forecast);
      if (trainingData.length < 3) {
        throw new BadRequestException('At least three dated training observations are required');
      }

      const modelClient = this.getModelClient(forecast.method);
      const modelConfig = {
        ...forecast.hyperparameters,
        method: forecast.method,
        frequency: forecast.frequency,
        features: forecast.trainingData?.features,
      };
      const validationSize = Math.max(1, Math.floor(trainingData.length * 0.2));
      const validationTraining = trainingData.slice(0, -validationSize);
      const validationData = trainingData.slice(-validationSize);
      const validationModel = await modelClient.train(validationTraining, modelConfig);

      // Keep validation observations out of training to avoid optimistic metrics.
      const validationMetrics = await modelClient.evaluate(validationModel.model_id, validationData);

      const backtestResults = await this.generateBacktest(modelClient, validationModel.model_id, trainingData);
      this.modelStates.delete(validationModel.model_id);

      // Refit on the full history before producing future periods.
      const result = await modelClient.train(trainingData, modelConfig);
      const predictions = await modelClient.predict(result.model_id, forecast.horizon);

      // Detect seasonality and trend
      const seasonality = this.detectSeasonality(trainingData);
      const trend = this.detectTrend(trainingData);

      forecast.status = ForecastStatus.READY;
      forecast.training_completed_at = new Date();
      forecast.validation_metrics = validationMetrics;
      forecast.backtest_results = backtestResults;
      forecast.predictions = predictions.map((p, i) => ({
        timestamp: this.generatePeriodLabel(forecast.frequency, trainingData[trainingData.length - 1].timestamp.toISOString(), i + 1),
        ...p,
      }));
      forecast.feature_importance = result.feature_importance;
      forecast.model_artifacts = {
        model_id: result.model_id,
        serialization_format: 'json',
        size_bytes: Buffer.byteLength(JSON.stringify(result.artifacts)),
        ...result.artifacts,
      };
      forecast.seasonality = seasonality;
      forecast.trend = trend;
      forecast.training_cost_usd = this.estimateTrainingCost(forecast.method, trainingData.length);

      await this.forecastRepo.save(forecast);
    } catch (error) {
      forecast.status = ForecastStatus.FAILED;
      forecast.error_message = error instanceof Error ? error.message : String(error);
      forecast.training_completed_at = new Date();
      await this.forecastRepo.save(forecast);
    }
  }

  private async fetchTrainingData(forecast: Forecast): Promise<TimeSeriesDataPoint[]> {
    const trainingConfig = forecast.trainingData;
    let rows: any[] = trainingConfig?.data || [];
    if (trainingConfig?.source) {
      const document = await this.documentService.getDocumentById(forecast.organizationId, trainingConfig.source);
      const content = (await this.documentService.getDocumentContent(forecast.organizationId, trainingConfig.source)).toString('utf8');
      const extension = document.name.split('.').pop()?.toLowerCase();
      if (extension === 'json' || document.type.toLowerCase().includes('json')) {
        const parsed = JSON.parse(content);
        rows = Array.isArray(parsed) ? parsed : parsed?.data || parsed?.rows || parsed?.observations;
      } else if (extension === 'csv' || document.type.toLowerCase().includes('csv')) {
        rows = this.parseTrainingCsv(content, trainingConfig.features || []);
      } else {
        throw new ServiceUnavailableException('Forecast training documents must be CSV or JSON');
      }
    }
    if (!Array.isArray(rows)) throw new BadRequestException('Forecast training data must contain an array of observations');

    const start = trainingConfig?.start_date ? new Date(trainingConfig.start_date) : undefined;
    const end = trainingConfig?.end_date ? new Date(trainingConfig.end_date) : undefined;
    if ((start && !Number.isFinite(start.getTime())) || (end && !Number.isFinite(end.getTime())) || (start && end && start > end)) {
      throw new BadRequestException('Forecast training date range is invalid');
    }
    const points = rows.map((row, index): TimeSeriesDataPoint => {
      const timestamp = new Date(row?.timestamp ?? row?.date ?? row?.ds);
      const rawValue = row?.value ?? row?.y ?? row?.actual;
      const value = Number(rawValue);
      if (!Number.isFinite(timestamp.getTime()) || rawValue === undefined || rawValue === null || String(rawValue).trim() === '' || !Number.isFinite(value)) {
        throw new BadRequestException(`Forecast observation ${index + 1} must have a valid timestamp and finite value`);
      }
      const features: Record<string, number> = {};
      for (const feature of trainingConfig?.features || []) {
        const rawFeature = row?.features?.[feature] ?? row?.[feature];
        if (rawFeature === undefined || rawFeature === null || String(rawFeature).trim() === '') continue;
        const featureValue = Number(rawFeature);
        if (Number.isFinite(featureValue)) features[feature] = featureValue;
      }
      return { timestamp, value, features };
    });

    return points
      .filter((point) => (!start || point.timestamp >= start) && (!end || point.timestamp <= end))
      .sort((left, right) => left.timestamp.getTime() - right.timestamp.getTime());
  }

  private parseTrainingCsv(content: string, featureNames: string[]): any[] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    for (let index = 0; index < content.length; index++) {
      const char = content[index];
      if (char === '"' && quoted && content[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') {
        quoted = !quoted;
      } else if (char === ',' && !quoted) {
        row.push(cell.trim());
        cell = '';
      } else if ((char === '\n' || char === '\r') && !quoted) {
        if (char === '\r' && content[index + 1] === '\n') index++;
        row.push(cell.trim());
        if (row.some((value) => value.length > 0)) rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += char;
      }
    }
    if (quoted) throw new BadRequestException('Forecast CSV contains an unterminated quoted field');
    row.push(cell.trim());
    if (row.some((value) => value.length > 0)) rows.push(row);
    if (rows.length < 2) throw new BadRequestException('Forecast CSV must include a header and at least one row');

    const headers = rows[0].map((header) => header.toLowerCase());
    const dateIndex = headers.findIndex((header) => ['timestamp', 'date', 'ds', 'period'].includes(header));
    const valueIndex = headers.findIndex((header) => ['value', 'y', 'actual'].includes(header));
    if (dateIndex < 0 || valueIndex < 0) {
      throw new BadRequestException('Forecast CSV requires timestamp/date and value/y columns');
    }
    return rows.slice(1).map((cells) => ({
      timestamp: cells[dateIndex],
      value: cells[valueIndex],
      features: Object.fromEntries(featureNames.flatMap((name) => {
        const column = headers.indexOf(name.toLowerCase());
        return column >= 0 ? [[name, cells[column]]] : [];
      })),
    }));
  }

  private async generateBacktest(
    modelClient: ModelClient,
    modelId: string,
    data: TimeSeriesDataPoint[],
  ): Promise<Forecast['backtest_results']> {
    const testSize = Math.max(1, Math.floor(data.length * 0.2));
    const testData = data.slice(-testSize);

    const predictions = await modelClient.predict(modelId, testSize);

    return testData.map((actual, i) => ({
      period: actual.timestamp.toISOString().slice(0, 7),
      actual: actual.value,
      predicted: predictions[i].predicted,
      lower_bound: predictions[i].lower_bound,
      upper_bound: predictions[i].upper_bound,
    }));
  }

  private detectSeasonality(data: TimeSeriesDataPoint[]): Forecast['seasonality'] {
    // Simplified seasonality detection
    const values = data.map(d => d.value);
    const n = values.length;

    if (n < 24) return { detected: false, periods: [], strength: 0, type: 'additive' };

    // Check for yearly seasonality (12 months)
    let correlation = 0;
    for (let i = 12; i < n; i++) {
      correlation += (values[i] - this.mean(values)) * (values[i - 12] - this.mean(values));
    }
    correlation /= n - 12;
    const variance = this.variance(values);
    const seasonalStrength = variance > 0 ? correlation / variance : 0;

    return {
      detected: Math.abs(seasonalStrength) > 0.3,
      periods: [12],
      strength: Math.abs(seasonalStrength),
      type: seasonalStrength > 0 ? 'additive' : 'multiplicative',
    };
  }

  private detectTrend(data: TimeSeriesDataPoint[]): Forecast['trend'] {
    const values = data.map(d => d.value);
    const n = values.length;

    if (n < 2) {
      return { detected: false, direction: 'stable', slope: 0, significance: 0, change_points: [] };
    }

    // Linear regression slope
    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += values[i];
      sumXY += i * values[i];
      sumXX += i * i;
    }
    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const strength = Math.abs(slope) / (this.std(values) || 1);

    return {
      detected: strength > 0.1,
      direction: slope > 0.01 ? 'increasing' : slope < -0.01 ? 'decreasing' : 'stable',
      slope,
      significance: Math.min(1, strength),
      change_points: [],
    };
  }

  private generatePeriodLabel(frequency: ForecastFrequency, lastDate: string | undefined, offset: number): string {
    const base = lastDate ? new Date(lastDate) : new Date();
    switch (frequency) {
      case ForecastFrequency.HOURLY:
        base.setHours(base.getHours() + offset);
        return base.toISOString().slice(0, 13);
      case ForecastFrequency.DAILY:
        base.setDate(base.getDate() + offset);
        return base.toISOString().slice(0, 10);
      case ForecastFrequency.WEEKLY:
        base.setDate(base.getDate() + offset * 7);
        const week = Math.ceil(base.getDate() / 7);
        return `${base.getFullYear()}-W${week.toString().padStart(2, '0')}`;
      case ForecastFrequency.BIWEEKLY:
        base.setDate(base.getDate() + offset * 14);
        return base.toISOString().slice(0, 10);
      case ForecastFrequency.MONTHLY:
        base.setMonth(base.getMonth() + offset);
        return base.toISOString().slice(0, 7);
      case ForecastFrequency.QUARTERLY:
        base.setMonth(base.getMonth() + offset * 3);
        const quarter = Math.ceil((base.getMonth() + 1) / 3);
        return `${base.getFullYear()}-Q${quarter}`;
      case ForecastFrequency.YEARLY:
        base.setFullYear(base.getFullYear() + offset);
        return base.getFullYear().toString();
      default:
        throw new BadRequestException(`Forecast frequency ${frequency} is not supported`);
    }
  }

  private mean(arr: number[]): number {
    return arr.reduce((a, b) => a + b, 0) / arr.length;
  }

  private variance(arr: number[]): number {
    const m = this.mean(arr);
    return arr.reduce((sum, v) => sum + Math.pow(v - m, 2), 0) / arr.length;
  }

  private std(arr: number[]): number {
    return Math.sqrt(this.variance(arr));
  }

  private estimateTrainingCost(method: ForecastMethod, dataPoints: number): number {
    const baseCosts: Partial<Record<ForecastMethod, number>> = {
      [ForecastMethod.ARIMA]: 0.001,
      [ForecastMethod.PROPHET]: 0.002,
      [ForecastMethod.ETS]: 0.001,
      [ForecastMethod.LINEAR_REGRESSION]: 0.0005,
      [ForecastMethod.XGBOOST]: 0.005,
      [ForecastMethod.LIGHTGBM]: 0.005,
      [ForecastMethod.NEURAL_NETWORK]: 0.02,
      [ForecastMethod.TRANSFORMER]: 0.05,
      [ForecastMethod.ENSEMBLE]: 0.01,
      [ForecastMethod.MOVING_AVERAGE]: 0.0001,
      [ForecastMethod.EXPONENTIAL_SMOOTHING]: 0.0001,
      [ForecastMethod.CROSTON]: 0.001,
      [ForecastMethod.CUSTOM]: 0.01,
    };
    return (baseCosts[method] || 0.001) * (dataPoints / 100);
  }

  async getForecast(organizationId: string, forecastId: string): Promise<Forecast> {
    const forecast = await this.forecastRepo.findOne({
      where: { id: forecastId, organizationId },
    });
    if (!forecast) throw new NotFoundException('Forecast not found');
    return forecast;
  }

  async listForecasts(
    organizationId: string,
    options: { type?: ForecastType; status?: ForecastStatus; page?: number; limit?: number } = {},
  ): Promise<{ items: Forecast[]; total: number }> {
    const page = Number(options.page ?? 1);
    const limit = Number(options.limit ?? 20);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
      throw new BadRequestException('Forecast pagination values are invalid');
    }
    const qb = this.forecastRepo
      .createQueryBuilder('f')
      .where('f.organizationId = :orgId', { orgId: organizationId });

    if (options.type) qb.andWhere('f.type = :type', { type: options.type });
    if (options.status) qb.andWhere('f.status = :status', { status: options.status });

    qb.orderBy('f.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getForecastResult(organizationId: string, forecastId: string): Promise<ForecastResult> {
    const forecast = await this.getForecast(organizationId, forecastId);

    if (forecast.status !== ForecastStatus.READY) {
      throw new BadRequestException(`Forecast not ready (status: ${forecast.status})`);
    }

    return {
      forecast,
      predictions: forecast.predictions || [],
      metrics: forecast.validation_metrics,
    };
  }

  async runScenarioAnalysis(
    organizationId: string,
    forecastId: string,
    scenarios: Array<{ name: string; adjustments: Record<string, number> }>,
  ): Promise<Array<{ name: string; predictions: ForecastResult['predictions'] }>> {
    const forecast = await this.forecastRepo.findOne({ where: { id: forecastId, organizationId } });
    if (!forecast) throw new NotFoundException('Forecast not found');
    if (forecast.status !== ForecastStatus.READY) throw new BadRequestException('Forecast not ready');
    if (!Array.isArray(scenarios) || scenarios.length === 0 || scenarios.length > 100) {
      throw new BadRequestException('Provide between one and 100 scenarios');
    }
    for (const scenario of scenarios) {
      if (!scenario?.name?.trim() || !scenario.adjustments || typeof scenario.adjustments !== 'object' || Array.isArray(scenario.adjustments)) {
        throw new BadRequestException('Every scenario requires a name and numeric adjustments');
      }
      if (Object.values(scenario.adjustments).some((value) => !Number.isFinite(value))) {
        throw new BadRequestException('Scenario adjustments must be finite numbers');
      }
    }

    return scenarios.map((scenario) => ({
      name: scenario.name.trim(),
      predictions: (forecast.predictions || []).map(p => ({
        ...p,
        predicted: p.predicted * (scenario.adjustments[p.timestamp] ?? scenario.adjustments.predicted ?? 1),
      })),
    }));
  }

  async getForecastStats(organizationId: string): Promise<{
    total: number;
    by_type: Record<string, number>;
    by_method: Record<string, number>;
    by_status: Record<string, number>;
    avg_mape: number;
    total_training_cost: number;
  }> {
    const forecasts = await this.forecastRepo.find({ where: { organizationId } });

    const stats = {
      total: forecasts.length,
      by_type: {} as Record<string, number>,
      by_method: {} as Record<string, number>,
      by_status: {} as Record<string, number>,
      avg_mape: 0,
      total_training_cost: 0,
    };

    let mapeSum = 0;
    let mapeCount = 0;

    for (const f of forecasts) {
      stats.by_type[f.type] = (stats.by_type[f.type] || 0) + 1;
      stats.by_method[f.method] = (stats.by_method[f.method] || 0) + 1;
      stats.by_status[f.status] = (stats.by_status[f.status] || 0) + 1;
      stats.total_training_cost += Number(f.training_cost_usd);

      if (f.validation_metrics?.mape) {
        mapeSum += f.validation_metrics.mape;
        mapeCount++;
      }
    }

    stats.avg_mape = mapeCount > 0 ? Math.round((mapeSum / mapeCount) * 100) / 100 : 0;
    stats.total_training_cost = Math.round(stats.total_training_cost * 10000) / 10000;

    return stats;
  }
}
