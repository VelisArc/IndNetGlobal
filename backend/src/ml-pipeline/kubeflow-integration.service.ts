import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { K8sClient } from './k8s-client';
import { PipelineRun, ExperimentRun, Deployment } from './entities';

export interface KubeflowPipeline {
  id: string;
  name: string;
  description: string;
  parameters: Array<{ name: string; value: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface KubeflowRun {
  runId: string;
  pipelineId: string;
  name: string;
  status: string;
  createdAt: string;
  finishedAt?: string;
  metrics?: Record<string, number>;
  parameters: Array<{ name: string; value: string }>;
}

export interface KubeflowExperiment {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  runs: KubeflowRun[];
}

export interface KFPipelineSpec {
  name: string;
  description: string;
  inputDefinitions: { parameters: Array<{ name: string; type: string }> };
  outputDefinitions: { parameters: Array<{ name: string; type: string }> };
  deploymentSpec: {
    executors: {
      default: {
        container: {
          image: string;
          command: string[];
          args: string[];
          env: Array<{ name: string; value: string }>;
          resources: {
            limits: Record<string, string>;
            requests: Record<string, string>;
          };
        };
      };
    };
    tasks: KFTask[];
  };
}

export interface KFTask {
  name: string;
  componentRef: { name: string };
  inputs: { parameters: Array<{ name: string; value: string }> };
  outputs: { parameters: Array<{ name: string }> };
  dependencies: string[];
  enableCaching: boolean;
  retryPolicy: { retries: number; backoffDuration: string; backoffFactor: number; backoffMaxDuration: string };
  timeout: string;
}

@Injectable()
export class KubeflowIntegrationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KubeflowIntegrationService.name);
  private k8s: K8sClient;
  private connected = false;
  private pipelineCache: Map<string, KFPipelineSpec> = new Map();
  private runCache: Map<string, KubeflowRun> = new Map();

  constructor(
    private readonly configService: ConfigService,
    private readonly k8sClient: K8sClient,
  ) {}

  async onModuleInit() {
    if (this.configService.get('KUBERNETES_IN_CLUSTER') === 'true'
      || this.configService.get<string>('KUBECONFIG_PATH')
      || (this.configService.get<string>('KUBERNETES_CLUSTER_URL') && this.configService.get<string>('KUBERNETES_TOKEN'))) {
      await this.connect();
    } else {
      this.logger.log('Kubeflow integration is idle; configure Kubernetes credentials to enable it');
    }
  }

  async onModuleDestroy() {
    this.connected = false;
  }

  async connect(): Promise<void> {
    if (this.connected) return;

    try {
      this.k8s = this.k8sClient;
      await this.k8s.connect();
      this.connected = true;
      this.logger.log('Kubeflow integration connected');
    } catch (error) {
      this.logger.error(`Kubeflow connection failed: ${error.message}`);
      throw error;
    }
  }

  async submitPipelineRun(pipelineRun: PipelineRun): Promise<string> {
    if (!this.connected) throw new Error('Kubeflow not connected');

    const pipeline = await this.getPipelineDefinition(pipelineRun.pipelineId);
    if (!pipeline) throw new Error(`Pipeline ${pipelineRun.pipelineId} not found`);

    // Create PipelineRun CR
    const runCR = this.buildPipelineRunCR(pipelineRun, pipeline);

    await this.k8s.apply('kubeflow.org/v1beta1', 'PipelineRun', pipelineRun.runId, runCR);

    this.logger.log(`Submitted Kubeflow pipeline run: ${pipelineRun.runId}`);
    return pipelineRun.runId;
  }

  async submitExperimentRun(experimentRun: ExperimentRun): Promise<string> {
    if (!this.connected) throw new Error('Kubeflow not connected');

    // Create a Kubeflow run for the experiment
    const runCR = this.buildExperimentRunCR(experimentRun);

    await this.k8s.apply('kubeflow.org/v1beta1', 'Run', experimentRun.runId, runCR);

    this.logger.log(`Submitted Kubeflow experiment run: ${experimentRun.runId}`);
    return experimentRun.runId;
  }

  async deployModel(deployment: Deployment, version: any): Promise<string> {
    if (!this.connected) throw new Error('Kubeflow not connected');

    // Create InferenceService or KServe InferenceService
    const inferenceService = this.buildInferenceService(deployment, version);

    await this.k8s.apply('serving.kserve.io/v1beta1', 'InferenceService', deployment.deploymentId, inferenceService);

    this.logger.log(`Deployed model via KServe: ${deployment.deploymentId}`);
    return deployment.deploymentId;
  }

  async getPipelineRunStatus(runId: string): Promise<KubeflowRun | null> {
    if (!this.connected) return null;

    try {
      const run = await this.k8s.get('kubeflow.org/v1beta1', 'PipelineRun', runId);
      return this.mapPipelineRun(run);
    } catch (error) {
      this.logger.warn(`Failed to get pipeline run ${runId}: ${error.message}`);
      return null;
    }
  }

  async getRunLogs(runId: string, tailLines: number = 100): Promise<string> {
    if (!this.connected) return '';

    // Get pods for the run and fetch logs
    const pods = await this.k8s.listPods({
      labelSelector: `pipeline-run=${runId}`,
    });

    let logs = '';
    for (const pod of pods.items) {
      try {
        const podLogs = await this.k8s.getPodLogs(pod.metadata.name, { tailLines });
        logs += `=== Pod: ${pod.metadata.name} ===\n${podLogs}\n\n`;
      } catch (e) {
        // Pod might not have logs yet
      }
    }

    return logs;
  }

  async cancelRun(runId: string): Promise<void> {
    if (!this.connected) return;

    await this.k8s.patch('kubeflow.org/v1beta1', 'PipelineRun', runId, {
      spec: { runStatus: { condition: 'Cancelled' } },
    });
  }

  async listExperiments(): Promise<KubeflowExperiment[]> {
    if (!this.connected) return [];

    const experiments = await this.k8s.list('kubeflow.org/v1beta1', 'Experiment');
    return experiments.items.map(this.mapExperiment);
  }

  async createExperiment(name: string, description: string): Promise<KubeflowExperiment> {
    const experiment = await this.k8s.create('kubeflow.org/v1beta1', 'Experiment', {
      metadata: { name, labels: { 'kubeflow.org/experiment': 'true' } },
      spec: { description },
    });

    return this.mapExperiment(experiment);
  }

  async getPipelineDefinition(pipelineId: string): Promise<KFPipelineSpec | null> {
    if (this.pipelineCache.has(pipelineId)) {
      return this.pipelineCache.get(pipelineId)!;
    }

    if (!this.connected) return null;
    try {
      const pipeline = await this.k8s.get('kubeflow.org/v1beta1', 'Pipeline', pipelineId, 'kubeflow');
      if (!pipeline?.spec) return null;
      const spec = pipeline.spec as KFPipelineSpec;
      this.pipelineCache.set(pipelineId, spec);
      return spec;
    } catch (error) {
      this.logger.warn(`Kubeflow pipeline ${pipelineId} was not found: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }

  async registerPipeline(spec: KFPipelineSpec): Promise<string> {
    // Upload pipeline to Kubeflow
    const pipeline = await this.k8s.create('kubeflow.org/v1beta1', 'Pipeline', {
      metadata: { name: spec.name, labels: { 'kubeflow.org/pipeline': 'true' } },
      spec: spec,
    });

    const id = pipeline.metadata.name;
    this.pipelineCache.set(spec.name, spec);
    this.pipelineCache.set(id, spec);
    return id;
  }

  async uploadPipelinePackage(pipelineId: string, packageBuffer: Buffer): Promise<void> {
    // Upload compiled pipeline package (YAML/zip) to Kubeflow
    this.logger.log(`Uploading pipeline package for ${pipelineId}`);
  }

  async createRecurringRun(pipelineId: string, cronSchedule: string, parameters: Record<string, string>): Promise<string> {
    const recurringRun = await this.k8s.create('kubeflow.org/v1beta1', 'RecurringRun', {
      metadata: { name: `${pipelineId}-recurring-${Date.now()}` },
      spec: {
        pipelineRef: { name: pipelineId },
        trigger: { cron: cronSchedule },
        params: Object.entries(parameters).map(([name, value]) => ({ name, value })),
        concurrencyPolicy: 'Forbid',
      },
    });

    return recurringRun.metadata.name;
  }

  async getRecurringRuns(pipelineId: string): Promise<any[]> {
    const runs = await this.k8s.list('kubeflow.org/v1beta1', 'RecurringRun', {
      labelSelector: `pipeline=${pipelineId}`,
    });
    return runs.items;
  }

  async enableModelMonitoring(deployment: Deployment): Promise<void> {
    // Create ModelMonitoring CR for KServe
    const monitor = {
      apiVersion: 'monitoring.kserve.io/v1alpha1',
      kind: 'ModelMonitor',
      metadata: { name: `${deployment.deploymentId}-monitor` },
      spec: {
        predictor: deployment.deploymentId,
        storage: { uri: 's3://model-monitoring' },
        metrics: [
          { name: 'latency', type: 'latency' },
          { name: 'error_rate', type: 'error_rate' },
          { name: 'drift', type: 'data_drift' },
        ],
      },
    };

    await this.k8s.apply('monitoring.kserve.io/v1alpha1', 'ModelMonitor', deployment.deploymentId, monitor);
  }

  async getModelMetrics(deploymentId: string): Promise<any> {
    // Query Prometheus/Grafana for model metrics
    return {};
  }

  private buildPipelineRunCR(pipelineRun: PipelineRun, spec: KFPipelineSpec): any {
    return {
      apiVersion: 'kubeflow.org/v1beta1',
      kind: 'PipelineRun',
      metadata: {
        name: pipelineRun.runId,
        namespace: 'kubeflow',
        labels: {
          'pipeline': pipelineRun.pipelineId,
          'run': pipelineRun.runId,
        },
      },
      spec: {
        pipelineRef: { name: pipelineRun.pipelineId },
        params: Object.entries(pipelineRun.parameters || {}).map(([name, value]) => ({
          name,
          value: String(value),
        })),
        runId: pipelineRun.runId,
        serviceAccount: 'pipeline-runner',
      },
    };
  }

  private buildExperimentRunCR(experimentRun: ExperimentRun): any {
    return {
      apiVersion: 'kubeflow.org/v1beta1',
      kind: 'Run',
      metadata: {
        name: experimentRun.runId,
        namespace: 'kubeflow',
        labels: {
          'experiment': experimentRun.experimentId,
          'run': experimentRun.runId,
        },
      },
      spec: {
        pipelineRef: { name: experimentRun.experimentId },
        params: Object.entries(experimentRun.parameters || {}).map(([name, value]) => ({
          name,
          value: String(value),
        })),
      },
    };
  }

  private buildInferenceService(deployment: Deployment, version: any): any {
    return {
      apiVersion: 'serving.kserve.io/v1beta1',
      kind: 'InferenceService',
      metadata: {
        name: deployment.deploymentId,
        namespace: deployment.targetConfig?.namespace || 'kubeflow',
        labels: {
          'model': deployment.modelVersionId,
          'deployment': deployment.deploymentId,
        },
      },
      spec: {
        predictor: {
          model: {
            modelFormat: { name: version.framework.toLowerCase() },
            storageUri: version.modelPath,
            resources: {
              limits: {
                cpu: deployment.infrastructure?.compute?.cpu || '2',
                memory: deployment.infrastructure?.compute?.memory || '4Gi',
                'nvidia.com/gpu': deployment.infrastructure?.gpu?.count || '0',
              },
              requests: {
                cpu: deployment.infrastructure?.compute?.cpu || '1',
                memory: deployment.infrastructure?.compute?.memory || '2Gi',
              },
            },
            env: [
              { name: 'MODEL_NAME', value: version.model.name },
              { name: 'MODEL_VERSION', value: version.version },
            ],
          },
        },
        transformer: deployment.trafficSplit ? {
          containers: [{
            name: 'transformer',
            image: 'transformer:latest',
            resources: { limits: { cpu: '1', memory: '2Gi' } },
          }],
        } : undefined,
        explainer: {
          image: 'explainer:latest',
          resources: { limits: { cpu: '1', memory: '2Gi' } },
        },
      },
    };
  }

  private mapPipelineRun(run: any): KubeflowRun {
    return {
      runId: run.metadata.name,
      pipelineId: run.spec.pipelineRef?.name || '',
      name: run.metadata.labels?.['pipeline'] || '',
      status: run.status?.condition || 'Unknown',
      createdAt: run.metadata.creationTimestamp,
      finishedAt: run.status?.completionTime,
      metrics: run.status?.metrics || {},
      parameters: run.spec?.params?.map((p: any) => ({ name: p.name, value: p.value })) || [],
    };
  }

  private mapExperiment(exp: any): KubeflowExperiment {
    return {
      id: exp.metadata.name,
      name: exp.metadata.name,
      description: exp.spec?.description || '',
      createdAt: exp.metadata.creationTimestamp,
      runs: [],
    };
  }

  isConnected(): boolean {
    return this.connected;
  }

  async healthCheck(): Promise<{ status: string; latency: number }> {
    const start = Date.now();
    try {
      await this.k8s.list('kubeflow.org/v1beta1', 'Pipeline');
      return { status: 'healthy', latency: Date.now() - start };
    } catch (error) {
      return { status: 'unhealthy', latency: Date.now() - start };
    }
  }
}
