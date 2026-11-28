import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Experiment, ExperimentRun, Model, ModelVersion } from './entities';

export interface MlflowExperiment {
  experiment_id: string;
  name: string;
  artifact_location: string;
  lifecycle_stage: string;
  creation_time: number;
  tags: Array<{ key: string; value: string }>;
}

export interface MlflowRun {
  run_id: string;
  experiment_id: string;
  status: string;
  start_time: number;
  end_time: number;
  artifacts: Array<{ path: string }>;
  metrics: Array<{ key: string; value: number; timestamp: number; step: number }>;
  params: Array<{ key: string; value: string }>;
  tags: Array<{ key: string; value: string }>;
}

export interface MlflowModel {
  name: string;
  creation_timestamp: number;
  last_updated_timestamp: number;
  description: string;
  latest_versions: Array<{
    version: string;
    current_stage: string;
    run_id: string;
    source: string;
  }>;
}

/** Minimal maintained REST client for the MLflow tracking and registry APIs. */
class MlflowClient {
  constructor(
    private readonly trackingUri: string,
    private readonly registryUri: string,
  ) {}

  listExperiments(): Promise<{ experiments: MlflowExperiment[] } | MlflowExperiment[]> {
    return this.request('api/2.0/mlflow/experiments/search', 'POST', { max_results: 1000 });
  }

  createExperiment(data: Record<string, any>): Promise<{ experiment_id: string }> {
    return this.request('api/2.0/mlflow/experiments/create', 'POST', data);
  }

  createRun(data: Record<string, any>): Promise<{ run: { info: { run_id: string } } }> {
    return this.request('api/2.0/mlflow/runs/create', 'POST', data);
  }

  logBatch(data: Record<string, any>): Promise<void> {
    return this.request('api/2.0/mlflow/runs/log-batch', 'POST', data);
  }

  updateRunInfo(data: Record<string, any>): Promise<void> {
    return this.request('api/2.0/mlflow/runs/update', 'POST', data);
  }

  createRegisteredModel(data: Record<string, any>): Promise<void> {
    return this.request('api/2.0/mlflow/registered-models/create', 'POST', data, true);
  }

  createModelVersion(data: Record<string, any>): Promise<{ version: string }> {
    return this.request('api/2.0/mlflow/model-versions/create', 'POST', data, true);
  }

  transitionModelVersionStage(data: Record<string, any>): Promise<void> {
    return this.request('api/2.0/mlflow/model-versions/transition-stage', 'POST', data, true);
  }

  getModelVersion(data: { name: string; version: string }): Promise<any> {
    return this.request('api/2.0/mlflow/model-versions/get', 'GET', data, true);
  }

  searchRuns(data: Record<string, any>): Promise<{ runs: any[] }> {
    return this.request('api/2.0/mlflow/runs/search', 'POST', data);
  }

  getExperiment(data: { experiment_id: string }): Promise<{ experiment: MlflowExperiment }> {
    return this.request('api/2.0/mlflow/experiments/get', 'GET', data);
  }

  getExperimentByName(data: { experiment_name: string }): Promise<{ experiment: MlflowExperiment }> {
    return this.request('api/2.0/mlflow/experiments/get-by-name', 'GET', data);
  }

  deleteExperiment(data: { experiment_id: string }): Promise<void> {
    return this.request('api/2.0/mlflow/experiments/delete', 'POST', data);
  }

  getRun(data: { run_id: string }): Promise<{ run: any }> {
    return this.request('api/2.0/mlflow/runs/get', 'GET', data);
  }

  setExperimentTag(data: Record<string, string>): Promise<void> {
    return this.request('api/2.0/mlflow/experiments/set-experiment-tag', 'POST', data);
  }

  setTag(data: Record<string, string>): Promise<void> {
    return this.request('api/2.0/mlflow/runs/set-tag', 'POST', data);
  }

  private async request(
    endpoint: string,
    method: 'GET' | 'POST',
    data?: Record<string, any>,
    registry = false,
  ): Promise<any> {
    const base = registry ? this.registryUri : this.trackingUri;
    const url = new URL(endpoint, base.endsWith('/') ? base : `${base}/`);
    const headers: Record<string, string> = {};
    const username = process.env.MLFLOW_TRACKING_USERNAME;
    const password = process.env.MLFLOW_TRACKING_PASSWORD;
    if (username && password) {
      headers.Authorization = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
    }
    if (method === 'GET') {
      for (const [key, value] of Object.entries(data ?? {})) {
        url.searchParams.set(key, String(value));
      }
    }
    const response = await fetch(url, {
      method,
      headers: {
        ...headers,
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(method === 'POST' ? { body: JSON.stringify(data ?? {}) } : {}),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`MLflow ${method} ${url.pathname} failed (${response.status}): ${detail}`);
    }
    if (response.status === 204) return undefined;
    const text = await response.text();
    return text ? JSON.parse(text) : undefined;
  }
}

@Injectable()
export class MlflowIntegrationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MlflowIntegrationService.name);
  private client: MlflowClient;
  private connected = false;
  private experimentCache: Map<string, string> = new Map(); // name -> experiment_id

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    if (this.configService.get<string>('MLFLOW_TRACKING_URI')) await this.connect();
    else this.logger.log('MLflow integration is idle; set MLFLOW_TRACKING_URI to enable it');
  }

  async onModuleDestroy() {
    // Mlflow client doesn't need explicit disconnect
    this.connected = false;
  }

  async connect(): Promise<void> {
    if (this.connected) return;

    const trackingUri = this.configService.get<string>('MLFLOW_TRACKING_URI');
    if (!trackingUri) return;
    const registryUri = this.configService.get<string>('MLFLOW_REGISTRY_URI', trackingUri);

    this.client = new MlflowClient(trackingUri, registryUri);

    try {
      // Test connection
      await this.client.listExperiments();
      this.connected = true;
      this.logger.log(`MLflow connected to ${trackingUri}`);
    } catch (error) {
      this.logger.error(`MLflow connection failed: ${error.message}`);
      throw error;
    }
  }

  async createExperiment(experiment: Experiment): Promise<string> {
    if (!this.connected) throw new Error('MLflow not connected');

    try {
      const response = await this.client.createExperiment({
        name: experiment.name,
        artifact_location: experiment.config?.artifactLocation,
        tags: experiment.tags?.map(tag => ({ key: tag, value: '' })) || [],
      });

      this.experimentCache.set(experiment.name, response.experiment_id);
      this.experimentCache.set(experiment.id, response.experiment_id);
      this.logger.log(`MLflow experiment created: ${experiment.name} (${response.experiment_id})`);
      return response.experiment_id;
    } catch (error) {
      if (error.message.includes('already exists')) {
        const existing = await this.getExperimentByName(experiment.name);
        if (existing) {
          this.experimentCache.set(experiment.name, existing.experiment_id);
          return existing.experiment_id;
        }
      }
      throw error;
    }
  }

  async getExperimentByName(name: string): Promise<MlflowExperiment | null> {
    try {
      const response = await this.client.getExperimentByName({ experiment_name: name });
      return response.experiment ?? null;
    } catch (error) {
      if (error instanceof Error && error.message.includes('RESOURCE_DOES_NOT_EXIST')) return null;
      throw error;
    }
  }

  async startRun(run: ExperimentRun): Promise<string> {
    if (!this.connected) throw new Error('MLflow not connected');

    const experimentId = this.experimentCache.get(run.experimentId);
    if (!experimentId) {
      // Try to find by name
      const experiment = await this.getExperimentByName(run.experiment?.name ?? run.name.split('_')[0]);
      if (!experiment) throw new Error(`MLflow experiment not found for run ${run.id}`);
      this.experimentCache.set(run.experimentId, experiment.experiment_id);
    }

    const response = await this.client.createRun({
      experiment_id: this.experimentCache.get(run.experimentId) ?? experimentId ?? run.experimentId,
      start_time: Date.now(),
      tags: Object.entries(run.tags ?? {}).map(([key, value]) => ({ key, value })),
    });

    return response.run.info.run_id;
  }

  async logMetrics(runId: string, metrics: Record<string, number>, step?: number): Promise<void> {
    const metricList = Object.entries(metrics).map(([key, value]) => ({
      key,
      value,
      timestamp: Date.now(),
      step: step || 0,
    }));

    await this.client.logBatch({
      run_id: runId,
      metrics: metricList,
    });
  }

  async logParams(runId: string, params: Record<string, string>): Promise<void> {
    const paramList = Object.entries(params).map(([key, value]) => ({
      key,
      value,
    }));

    await this.client.logBatch({
      run_id: runId,
      params: paramList,
    });
  }

  async logArtifacts(runId: string, localDir: string, artifactPath?: string): Promise<void> {
    // MLflow client doesn't have direct artifact upload
    // Would need to use REST API or mlflow CLI
    this.logger.log(`Artifacts logging for run ${runId} - implement via REST API`);
  }

  async endRun(run: ExperimentRun, result: {
    status: string;
    metrics?: Record<string, number>;
    artifacts?: any[];
  }): Promise<void> {
    const mlflowStatus = this.mapRunStatus(result.status);

    const mlflowRunId = run.tags?.mlflow_run_id || run.runId;
    await this.client.updateRunInfo({
      run_id: mlflowRunId,
      status: mlflowStatus,
      end_time: Date.now(),
    });

    if (result.metrics) {
      await this.logMetrics(mlflowRunId, result.metrics);
    }
  }

  private mapRunStatus(status: string): string {
    const mapping: Record<string, string> = {
      'completed': 'FINISHED',
      'failed': 'FAILED',
      'cancelled': 'KILLED',
      'running': 'RUNNING',
    };
    return mapping[status] || 'FAILED';
  }

  async registerModel(model: Model): Promise<void> {
    if (!this.connected) throw new Error('MLflow not connected');

    try {
      await this.client.createRegisteredModel({
        name: model.name,
        tags: model.tags?.map(t => ({ key: t, value: '' })) || [],
        description: model.description,
      });

      this.logger.log(`MLflow model registered: ${model.name}`);
    } catch (error) {
      if (!error.message.includes('already exists')) {
        throw error;
      }
      this.logger.log(`MLflow model ${model.name} already registered`);
    }
  }

  async createModelVersion(modelVersion: ModelVersion): Promise<string> {
    if (!this.connected) throw new Error('MLflow not connected');

    const response = await this.client.createModelVersion({
      name: modelVersion.model.name,
      source: modelVersion.modelPath,
      run_id: modelVersion.evaluationResults?.[0]?.runId,
      tags: Object.entries(modelVersion.metadata ?? {}).map(([key, value]) => ({ key, value: String(value) })),
      description: `Version ${modelVersion.version}`,
    });

    return response.version;
  }

  async transitionModelVersion(
    modelName: string,
    version: string,
    stage: 'Staging' | 'Production' | 'Archived' | 'None',
    archiveExisting: boolean = true
  ): Promise<void> {
    await this.client.transitionModelVersionStage({
      name: modelName,
      version,
      stage,
      archive_existing_versions: archiveExisting,
    });
  }

  async getModelVersion(modelName: string, version: string): Promise<any> {
    return this.client.getModelVersion({
      name: modelName,
      version,
    });
  }

  async searchRuns(experimentId: string, filter?: string, maxResults: number = 100): Promise<MlflowRun[]> {
    const response = await this.client.searchRuns({
      experiment_ids: [experimentId],
      filter_string: filter,
      max_results: maxResults,
      order_by: ['start_time DESC'],
    });

    return response.runs.map((run) => this.toMlflowRun(run));
  }

  async getExperiment(experimentId: string): Promise<MlflowExperiment> {
    const response = await this.client.getExperiment({ experiment_id: experimentId });
    return response.experiment;
  }

  async deleteExperiment(experimentId: string): Promise<void> {
    await this.client.deleteExperiment({ experiment_id: experimentId });
    this.experimentCache.clear();
  }

  async listExperiments(): Promise<MlflowExperiment[]> {
    const response = await this.client.listExperiments();
    return Array.isArray(response) ? response : response.experiments;
  }

  async getRun(runId: string): Promise<MlflowRun> {
    const response = await this.client.getRun({ run_id: runId });
    return this.toMlflowRun(response.run);
  }

  private toMlflowRun(run: any): MlflowRun {
    if (!run?.info) return run as MlflowRun;
    return {
      run_id: run.info.run_id,
      experiment_id: run.info.experiment_id,
      status: run.info.status,
      start_time: run.info.start_time,
      end_time: run.info.end_time,
      artifacts: [],
      metrics: (run.data?.metrics ?? []).map((metric: any) => ({
        key: metric.key,
        value: metric.value,
        timestamp: metric.timestamp,
        step: metric.step,
      })),
      params: (run.data?.params ?? []).map((param: any) => ({ key: param.key, value: param.value })),
      tags: (run.data?.tags ?? []).map((tag: any) => ({ key: tag.key, value: tag.value })),
    };
  }

  async downloadArtifacts(runId: string, path: string, dstPath: string): Promise<void> {
    // Would use MLflow REST API for artifact download
    this.logger.log(`Downloading artifacts for run ${runId} from ${path} to ${dstPath}`);
  }

  async createExperimentTag(experimentId: string, key: string, value: string): Promise<void> {
    await this.client.setExperimentTag({ experiment_id: experimentId, key, value });
  }

  async setRunTag(runId: string, key: string, value: string): Promise<void> {
    await this.client.setTag({ run_id: runId, key, value });
  }

  isConnected(): boolean {
    return this.connected;
  }

  async healthCheck(): Promise<{ status: string; latency: number }> {
    const start = Date.now();
    try {
      await this.client.listExperiments();
      return { status: 'healthy', latency: Date.now() - start };
    } catch (error) {
      return { status: 'unhealthy', latency: Date.now() - start };
    }
  }
}
