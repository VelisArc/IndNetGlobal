import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as k8s from '@kubernetes/client-node';

export interface K8sResource {
  apiVersion: string;
  kind: string;
  metadata: {
    name: string;
    namespace?: string;
    labels?: Record<string, string>;
    annotations?: Record<string, string>;
  };
  spec?: any;
  status?: any;
}

@Injectable()
export class K8sClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(K8sClient.name);
  private kc: k8s.KubeConfig;
  private k8sApi: k8s.CoreV1Api;
  private k8sAppsApi: k8s.AppsV1Api;
  private k8sCustomApi: k8s.CustomObjectsApi;
  private k8sBatchApi: k8s.BatchV1Api;
  private connected = false;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    const configured = this.configService.get('KUBERNETES_IN_CLUSTER') === 'true'
      || Boolean(this.configService.get<string>('KUBECONFIG_PATH'))
      || Boolean(this.configService.get<string>('KUBERNETES_CLUSTER_URL') && this.configService.get<string>('KUBERNETES_TOKEN'));
    if (!configured) {
      this.logger.log('Kubernetes integration is idle; configure cluster credentials to enable it');
      return;
    }
    await this.connect();
  }

  async onModuleDestroy() {
    this.connected = false;
  }

  async connect(): Promise<void> {
    if (this.connected) return;

    try {
      this.kc = new k8s.KubeConfig();

      // Load from kubeconfig or in-cluster config
      if (this.configService.get('KUBERNETES_IN_CLUSTER') === 'true') {
        this.kc.loadFromCluster();
      } else {
        const kubeconfigPath = this.configService.get<string>('KUBECONFIG_PATH');
        if (kubeconfigPath) {
          this.kc.loadFromFile(kubeconfigPath);
        } else {
          this.kc.loadFromDefault();
        }
      }

      // Override with env vars if provided
      const clusterUrl = this.configService.get('KUBERNETES_CLUSTER_URL');
      const token = this.configService.get('KUBERNETES_TOKEN');
      const caCert = this.configService.get('KUBERNETES_CA_CERT');

      if (clusterUrl && token) {
        this.kc.setCurrentContext('indnetglobal');
        this.kc.contexts = [{
          name: 'indnetglobal',
          cluster: 'indnetglobal-cluster',
          user: 'indnetglobal-user',
        }];
        this.kc.clusters = [{
          name: 'indnetglobal-cluster',
          server: clusterUrl,
          caData: caCert,
          skipTLSVerify: false,
        }];
        this.kc.users = [{
          name: 'indnetglobal-user',
          token,
        }];
      }

      this.k8sApi = this.kc.makeApiClient(k8s.CoreV1Api);
      this.k8sAppsApi = this.kc.makeApiClient(k8s.AppsV1Api);
      this.k8sCustomApi = this.kc.makeApiClient(k8s.CustomObjectsApi);
      this.k8sBatchApi = this.kc.makeApiClient(k8s.BatchV1Api);

      // Test connection
      await this.k8sApi.listNamespace();
      this.connected = true;
      this.logger.log('Kubernetes client connected');
    } catch (error) {
      this.logger.error(`Kubernetes connection failed: ${error.message}`);
      throw error;
    }
  }

  // ============ Generic CRUD ============

  async create(groupVersion: string, kind: string, resource: any): Promise<any> {
    const [group, version] = groupVersion.split('/');
    const plural = this.toPlural(kind);

    return this.k8sCustomApi.createNamespacedCustomObject({
      group,
      version,
      namespace: resource.metadata.namespace || 'default',
      plural,
      body: resource,
    });
  }

  async get(groupVersion: string, kind: string, name: string, namespace?: string): Promise<any> {
    const [group, version] = groupVersion.split('/');
    const plural = this.toPlural(kind);

    return this.k8sCustomApi.getNamespacedCustomObject({ group, version, namespace: namespace || 'default', plural, name });
  }

  async update(groupVersion: string, kind: string, name: string, patch: any, namespace?: string): Promise<any> {
    const [group, version] = groupVersion.split('/');
    const plural = this.toPlural(kind);

    return this.k8sCustomApi.patchNamespacedCustomObject({
      group,
      version,
      namespace: namespace || 'default',
      plural,
      name,
      body: patch,
    });
  }

  async patch(groupVersion: string, kind: string, name: string, patch: any, namespace?: string): Promise<any> {
    return this.update(groupVersion, kind, name, patch, namespace);
  }

  async delete(groupVersion: string, kind: string, name: string, namespace?: string): Promise<void> {
    const [group, version] = groupVersion.split('/');
    const plural = this.toPlural(kind);

    await this.k8sCustomApi.deleteNamespacedCustomObject({ group, version, namespace: namespace || 'default', plural, name });
  }

  async list(groupVersion: string, kind: string, options?: { labelSelector?: string; fieldSelector?: string; namespace?: string }): Promise<any> {
    const [group, version] = groupVersion.split('/');
    const plural = this.toPlural(kind);

    return this.k8sCustomApi.listNamespacedCustomObject({
      group,
      version,
      namespace: options?.namespace || 'default',
      plural,
      labelSelector: options?.labelSelector,
      fieldSelector: options?.fieldSelector,
    });
  }

  async apply(groupVersion: string, kind: string, name: string, resource: any, namespace?: string): Promise<any> {
    const existing = await this.get(groupVersion, kind, name, namespace).catch(() => null);

    if (existing) {
      return this.update(groupVersion, kind, name, resource, namespace);
    } else {
      return this.create(groupVersion, kind, resource);
    }
  }

  // ============ Core Resources ============

  async listNamespaces(): Promise<string[]> {
    const result = await this.k8sApi.listNamespace({});
    return result.items.map(ns => ns.metadata.name);
  }

  async createNamespace(name: string, labels?: Record<string, string>): Promise<any> {
    const ns = {
      apiVersion: 'v1',
      kind: 'Namespace',
      metadata: {
        name,
        labels: labels || {},
      },
    };
    return this.k8sApi.createNamespace({ body: ns });
  }

  async deleteNamespace(name: string): Promise<void> {
    await this.k8sApi.deleteNamespace({ name });
  }

  // ============ Pods ============

  async listPods(options?: { labelSelector?: string; fieldSelector?: string; namespace?: string }): Promise<any> {
    return this.k8sApi.listNamespacedPod({
      namespace: options?.namespace || 'default',
      labelSelector: options?.labelSelector,
      fieldSelector: options?.fieldSelector,
    });
  }

  async getPod(name: string, namespace?: string): Promise<any> {
    return this.k8sApi.readNamespacedPod({ name, namespace: namespace || 'default' });
  }

  async getPodLogs(name: string, options?: { container?: string; tailLines?: number; timestamps?: boolean; sinceSeconds?: number }, namespace?: string): Promise<string> {
    return this.k8sApi.readNamespacedPodLog({
      name,
      namespace: namespace || 'default',
      container: options?.container,
      tailLines: options?.tailLines,
      timestamps: options?.timestamps,
      sinceSeconds: options?.sinceSeconds,
    });
  }

  async deletePod(name: string, namespace?: string): Promise<void> {
    await this.k8sApi.deleteNamespacedPod({ name, namespace: namespace || 'default' });
  }

  // ============ Services ============

  async createService(service: any): Promise<any> {
    return this.k8sApi.createNamespacedService({ namespace: service.metadata.namespace || 'default', body: service });
  }

  async getService(name: string, namespace?: string): Promise<any> {
    return this.k8sApi.readNamespacedService({ name, namespace: namespace || 'default' });
  }

  async deleteService(name: string, namespace?: string): Promise<void> {
    await this.k8sApi.deleteNamespacedService({ name, namespace: namespace || 'default' });
  }

  // ============ ConfigMaps & Secrets ============

  async createConfigMap(configMap: any): Promise<any> {
    return this.k8sApi.createNamespacedConfigMap({ namespace: configMap.metadata.namespace || 'default', body: configMap });
  }

  async createSecret(secret: any): Promise<any> {
    return this.k8sApi.createNamespacedSecret({ namespace: secret.metadata.namespace || 'default', body: secret });
  }

  // ============ Deployments ============

  async createDeployment(deployment: any): Promise<any> {
    return this.k8sAppsApi.createNamespacedDeployment({ namespace: deployment.metadata.namespace || 'default', body: deployment });
  }

  async getDeployment(name: string, namespace?: string): Promise<any> {
    return this.k8sAppsApi.readNamespacedDeployment({ name, namespace: namespace || 'default' });
  }

  async updateDeployment(name: string, deployment: any, namespace?: string): Promise<any> {
    return this.k8sAppsApi.patchNamespacedDeployment({ name, namespace: namespace || 'default', body: deployment });
  }

  async scaleDeployment(name: string, replicas: number, namespace?: string): Promise<void> {
    await this.k8sAppsApi.patchNamespacedDeploymentScale({ name, namespace: namespace || 'default', body: { spec: { replicas } } });
  }

  // ============ Jobs & CronJobs ============

  async createJob(job: any): Promise<any> {
    return this.k8sBatchApi.createNamespacedJob({ namespace: job.metadata.namespace || 'default', body: job });
  }

  async createCronJob(cronJob: any): Promise<any> {
    return this.k8sBatchApi.createNamespacedCronJob({ namespace: cronJob.metadata.namespace || 'default', body: cronJob });
  }

  // ============ Ingress ============

  async createIngress(ingress: any): Promise<any> {
    const networkingApi = this.kc.makeApiClient(k8s.NetworkingV1Api);
    return networkingApi.createNamespacedIngress({ namespace: ingress.metadata.namespace || 'default', body: ingress });
  }

  // ============ Persistent Volumes ============

  async createPVC(pvc: any): Promise<any> {
    return this.k8sApi.createNamespacedPersistentVolumeClaim({ namespace: pvc.metadata.namespace || 'default', body: pvc });
  }

  // ============ Utility ============

  private toPlural(kind: string): string {
    const plurals: Record<string, string> = {
      'Pipeline': 'pipelines',
      'PipelineRun': 'pipelineruns',
      'Experiment': 'experiments',
      'Run': 'runs',
      'RecurringRun': 'recurringruns',
      'PipelineVersion': 'pipelineversions',
      'ExperimentRun': 'experimentruns',
      'InferenceService': 'inferenceservices',
      'Model': 'models',
      'ModelVersion': 'modelversions',
      'Trigger': 'triggers',
    };
    return plurals[kind] || kind.toLowerCase() + 's';
  }

  isConnected(): boolean {
    return this.connected;
  }

  async healthCheck(): Promise<{ status: string; latency: number }> {
    const start = Date.now();
    try {
      await this.k8sApi.listNamespace({});
      return { status: 'healthy', latency: Date.now() - start };
    } catch (error) {
      return { status: 'unhealthy', latency: Date.now() - start };
    }
  }
}
