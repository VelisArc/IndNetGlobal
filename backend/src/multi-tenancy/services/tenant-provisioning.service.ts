import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Tenant } from '../entities/tenant.entity';
import { TenantFeature } from '../entities/tenant-feature.entity';
import { TenantDomain } from '../entities/tenant-domain.entity';
import { TenantStatus, TenantIsolationLevel, TenantTier } from '../entities/tenant.entity';
import { TenantFeatureType, TenantFeatureStatus } from '../entities/tenant-feature.entity';
import { TenantDomainStatus, TenantDomainType } from '../entities/tenant-domain.entity';

export interface ProvisioningJob {
  id: string;
  tenantId: string;
  status: ProvisioningJobStatus;
  progress: number;
  currentStep: string;
  steps: ProvisioningStep[];
  startedAt: Date;
  completedAt?: Date;
  error?: string;
}

export enum ProvisioningJobStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ROLLED_BACK = 'rolled_back',
}

export interface ProvisioningStep {
  name: string;
  description: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  startedAt?: Date;
  completedAt?: Date;
  error?: string;
  retryable: boolean;
}

export interface ProvisioningPlan {
  tenantId: string;
  isolationLevel: TenantIsolationLevel;
  tier: TenantTier;
  estimatedDurationMinutes: number;
  steps: Array<{
    name: string;
    description: string;
    estimatedDurationSeconds: number;
    dependencies: string[];
    rollbackAction: string;
  }>;
}

@Injectable()
export class TenantProvisioningService {
  private readonly logger = new Logger(TenantProvisioningService.name);
  private provisioningJobs = new Map<string, ProvisioningJob>();

  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    @InjectRepository(TenantFeature)
    private readonly featureRepo: Repository<TenantFeature>,
    @InjectRepository(TenantDomain)
    private readonly domainRepo: Repository<TenantDomain>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async generateProvisioningPlan(tenantId: string): Promise<ProvisioningPlan> {
    const tenant = await this.tenantRepo.findOneBy({ id: tenantId });
    if (!tenant) throw new Error('Tenant not found');

    const baseSteps = [
      {
        name: 'create_namespace',
        description: 'Create tenant namespace/schema',
        estimatedDurationSeconds: 30,
        dependencies: [],
        rollbackAction: 'drop_namespace',
      },
      {
        name: 'create_database_objects',
        description: 'Create tables, indexes, and constraints',
        estimatedDurationSeconds: 60,
        dependencies: ['create_namespace'],
        rollbackAction: 'drop_database_objects',
      },
      {
        name: 'seed_initial_data',
        description: 'Seed default configurations and reference data',
        estimatedDurationSeconds: 30,
        dependencies: ['create_database_objects'],
        rollbackAction: 'truncate_data',
      },
      {
        name: 'configure_features',
        description: 'Enable tier-appropriate features',
        estimatedDurationSeconds: 20,
        dependencies: ['seed_initial_data'],
        rollbackAction: 'disable_features',
      },
      {
        name: 'setup_domains',
        description: 'Configure custom domains and SSL',
        estimatedDurationSeconds: 45,
        dependencies: ['configure_features'],
        rollbackAction: 'remove_domains',
      },
      {
        name: 'initialize_monitoring',
        description: 'Set up logging, metrics, and alerts',
        estimatedDurationSeconds: 30,
        dependencies: ['setup_domains'],
        rollbackAction: 'cleanup_monitoring',
      },
      {
        name: 'run_health_checks',
        description: 'Verify all systems operational',
        estimatedDurationSeconds: 20,
        dependencies: ['initialize_monitoring'],
        rollbackAction: 'none',
      },
    ];

    // Adjust steps based on isolation level
    let steps = [...baseSteps];
    let estimatedDuration = steps.reduce((sum, s) => sum + s.estimatedDurationSeconds, 0);

    switch (tenant.isolation_level) {
      case TenantIsolationLevel.SCHEMA:
        steps = [
          {
            name: 'create_schema',
            description: 'Create dedicated PostgreSQL schema',
            estimatedDurationSeconds: 30,
            dependencies: [],
            rollbackAction: 'drop_schema',
          },
          ...steps.slice(1).map(s => ({ ...s, dependencies: s.dependencies.map(d => d === 'create_namespace' ? 'create_schema' : d) })),
        ];
        estimatedDuration = steps.reduce((sum, s) => sum + s.estimatedDurationSeconds, 0);
        break;
      case TenantIsolationLevel.DATABASE:
        steps = [
          {
            name: 'provision_database',
            description: 'Provision dedicated database instance',
            estimatedDurationSeconds: 300,
            dependencies: [],
            rollbackAction: 'delete_database',
          },
          {
            name: 'configure_replication',
            description: 'Set up read replicas',
            estimatedDurationSeconds: 120,
            dependencies: ['provision_database'],
            rollbackAction: 'remove_replication',
          },
          ...steps.slice(1).map(s => ({ ...s, dependencies: s.dependencies.map(d => d === 'create_namespace' ? 'provision_database' : d) })),
        ];
        estimatedDuration = steps.reduce((sum, s) => sum + s.estimatedDurationSeconds, 0);
        break;
      case TenantIsolationLevel.CLUSTER:
        steps = [
          {
            name: 'provision_cluster',
            description: 'Provision Kubernetes cluster',
            estimatedDurationSeconds: 600,
            dependencies: [],
            rollbackAction: 'delete_cluster',
          },
          {
            name: 'configure_networking',
            description: 'Set up VPC, subnets, load balancers',
            estimatedDurationSeconds: 180,
            dependencies: ['provision_cluster'],
            rollbackAction: 'cleanup_networking',
          },
          {
            name: 'deploy_database',
            description: 'Deploy database on cluster',
            estimatedDurationSeconds: 240,
            dependencies: ['configure_networking'],
            rollbackAction: 'delete_database',
          },
          ...steps.slice(1).map(s => ({ ...s, dependencies: s.dependencies.map(d => d === 'create_namespace' ? 'deploy_database' : d) })),
        ];
        estimatedDuration = steps.reduce((sum, s) => sum + s.estimatedDurationSeconds, 0);
        break;
    }

    return {
      tenantId,
      isolationLevel: tenant.isolation_level,
      tier: tenant.tier,
      estimatedDurationMinutes: Math.ceil(estimatedDuration / 60),
      steps,
    };
  }

  async provisionTenant(tenantId: string): Promise<ProvisioningJob> {
    const tenant = await this.tenantRepo.findOneBy({ id: tenantId });
    if (!tenant) throw new Error('Tenant not found');

    const plan = await this.generateProvisioningPlan(tenantId);
    const jobId = `prov-${tenantId}-${Date.now()}`;

    const job: ProvisioningJob = {
      id: jobId,
      tenantId,
      status: ProvisioningJobStatus.PENDING,
      progress: 0,
      currentStep: '',
      steps: plan.steps.map(s => ({
        name: s.name,
        description: s.description,
        status: 'pending',
        retryable: true,
      })),
      startedAt: new Date(),
    };

    this.provisioningJobs.set(jobId, job);

    // Execute provisioning asynchronously
    this.executeProvisioning(jobId, plan).catch(error => {
      this.logger.error(`Provisioning job ${jobId} failed`, error);
      job.status = ProvisioningJobStatus.FAILED;
      job.error = error.message;
      job.completedAt = new Date();
      this.eventEmitter.emit('provisioning.job.failed', { jobId, error: error.message });
    });

    return job;
  }

  private async executeProvisioning(jobId: string, plan: ProvisioningPlan): Promise<void> {
    const job = this.provisioningJobs.get(jobId);
    if (!job) return;

    job.status = ProvisioningJobStatus.RUNNING;
    this.eventEmitter.emit('provisioning.job.started', { jobId });

    try {
      for (let i = 0; i < plan.steps.length; i++) {
        const step = plan.steps[i];
        const jobStep = job.steps[i];

        job.currentStep = step.name;
        jobStep.status = 'running';
        jobStep.startedAt = new Date();
        this.updateProgress(job);

        this.logger.log(`Executing step: ${step.name} for tenant ${job.tenantId}`);

        try {
          await this.executeStep(job.tenantId, step);
          jobStep.status = 'completed';
          jobStep.completedAt = new Date();
        } catch (error) {
          jobStep.status = 'failed';
          jobStep.error = error instanceof Error ? error.message : String(error);
          jobStep.completedAt = new Date();

          // Attempt rollback
          await this.rollback(job.tenantId, job.steps.slice(0, i + 1));
          job.status = ProvisioningJobStatus.FAILED;
          job.error = `Step ${step.name} failed: ${jobStep.error}`;
          job.completedAt = new Date();
          throw error;
        }

        this.updateProgress(job);
      }

      job.status = ProvisioningJobStatus.COMPLETED;
      job.completedAt = new Date();
      job.progress = 100;
      this.eventEmitter.emit('provisioning.job.completed', { jobId });
    } catch (error) {
      // Error already handled in loop
    }
  }

  private async executeStep(tenantId: string, step: ProvisioningPlan['steps'][0]): Promise<void> {
    // Simulate step execution
    await new Promise(r => setTimeout(r, step.estimatedDurationSeconds * 100));

    switch (step.name) {
      case 'create_namespace':
      case 'create_schema':
        await this.createNamespace(tenantId);
        break;
      case 'provision_database':
        await this.provisionDatabase(tenantId);
        break;
      case 'provision_cluster':
        await this.provisionCluster(tenantId);
        break;
      case 'configure_replication':
        await this.configureReplication(tenantId);
        break;
      case 'configure_networking':
        await this.configureNetworking(tenantId);
        break;
      case 'deploy_database':
        await this.deployDatabase(tenantId);
        break;
      case 'create_database_objects':
        await this.createDatabaseObjects(tenantId);
        break;
      case 'seed_initial_data':
        await this.seedInitialData(tenantId);
        break;
      case 'configure_features':
        await this.configureFeatures(tenantId);
        break;
      case 'setup_domains':
        await this.setupDomains(tenantId);
        break;
      case 'initialize_monitoring':
        await this.initializeMonitoring(tenantId);
        break;
      case 'run_health_checks':
        await this.runHealthChecks(tenantId);
        break;
    }
  }

  private async createNamespace(tenantId: string): Promise<void> {
    this.logger.log(`Creating namespace for tenant ${tenantId}`);
    // CREATE SCHEMA tenant_${tenantId};
  }

  private async provisionDatabase(tenantId: string): Promise<void> {
    this.logger.log(`Provisioning database for tenant ${tenantId}`);
    // Provision RDS/Cloud SQL instance
  }

  private async provisionCluster(tenantId: string): Promise<void> {
    this.logger.log(`Provisioning cluster for tenant ${tenantId}`);
    // Provision EKS/GKE/AKS cluster
  }

  private async configureReplication(tenantId: string): Promise<void> {
    this.logger.log(`Configuring replication for tenant ${tenantId}`);
  }

  private async configureNetworking(tenantId: string): Promise<void> {
    this.logger.log(`Configuring networking for tenant ${tenantId}`);
  }

  private async deployDatabase(tenantId: string): Promise<void> {
    this.logger.log(`Deploying database for tenant ${tenantId}`);
  }

  private async createDatabaseObjects(tenantId: string): Promise<void> {
    this.logger.log(`Creating database objects for tenant ${tenantId}`);
    // Run migrations for tenant schema
  }

  private async seedInitialData(tenantId: string): Promise<void> {
    this.logger.log(`Seeding initial data for tenant ${tenantId}`);
    // Insert default configs, roles, permissions
  }

  private async configureFeatures(tenantId: string): Promise<void> {
    this.logger.log(`Configuring features for tenant ${tenantId}`);
    // Enable/disable features based on tier
  }

  private async setupDomains(tenantId: string): Promise<void> {
    this.logger.log(`Setting up domains for tenant ${tenantId}`);
    // Configure DNS, SSL certificates
  }

  private async initializeMonitoring(tenantId: string): Promise<void> {
    this.logger.log(`Initializing monitoring for tenant ${tenantId}`);
    // Set up logging, metrics, alerts
  }

  private async runHealthChecks(tenantId: string): Promise<void> {
    this.logger.log(`Running health checks for tenant ${tenantId}`);
    // Verify database connectivity, API endpoints, etc.
  }

  private async rollback(tenantId: string, completedSteps: ProvisioningJob['steps']): Promise<void> {
    this.logger.warn(`Rolling back provisioning for tenant ${tenantId}`);

    for (const step of completedSteps.reverse()) {
      if (step.status === 'completed' && step.name !== 'run_health_checks') {
        try {
          await this.executeRollback(tenantId, step.name);
          step.status = 'completed'; // Mark rollback as completed
        } catch (error) {
          this.logger.error(`Rollback failed for step ${step.name}`, error);
        }
      }
    }
  }

  private async executeRollback(tenantId: string, stepName: string): Promise<void> {
    switch (stepName) {
      case 'initialize_monitoring':
        this.logger.log(`Cleaning up monitoring for tenant ${tenantId}`);
        break;
      case 'setup_domains':
        this.logger.log(`Removing domains for tenant ${tenantId}`);
        break;
      case 'configure_features':
        this.logger.log(`Disabling features for tenant ${tenantId}`);
        break;
      case 'seed_initial_data':
        this.logger.log(`Truncating data for tenant ${tenantId}`);
        break;
      case 'create_database_objects':
        this.logger.log(`Dropping database objects for tenant ${tenantId}`);
        break;
      case 'configure_replication':
        this.logger.log(`Removing replication for tenant ${tenantId}`);
        break;
      case 'configure_networking':
        this.logger.log(`Cleaning up networking for tenant ${tenantId}`);
        break;
      case 'deploy_database':
        this.logger.log(`Deleting database for tenant ${tenantId}`);
        break;
      case 'provision_database':
        this.logger.log(`Deleting database instance for tenant ${tenantId}`);
        break;
      case 'provision_cluster':
        this.logger.log(`Deleting cluster for tenant ${tenantId}`);
        break;
      case 'create_schema':
        this.logger.log(`Dropping schema for tenant ${tenantId}`);
        break;
      case 'create_namespace':
        this.logger.log(`Dropping namespace for tenant ${tenantId}`);
        break;
    }
  }

  private updateProgress(job: ProvisioningJob): void {
    const completed = job.steps.filter(s => s.status === 'completed').length;
    job.progress = Math.round((completed / job.steps.length) * 100);
    this.eventEmitter.emit('provisioning.job.progress', { jobId: job.id, progress: job.progress });
  }

  async getProvisioningJob(jobId: string): Promise<ProvisioningJob | null> {
    return this.provisioningJobs.get(jobId) || null;
  }

  async getProvisioningJobs(tenantId?: string): Promise<ProvisioningJob[]> {
    let jobs = Array.from(this.provisioningJobs.values());
    if (tenantId) {
      jobs = jobs.filter(j => j.tenantId === tenantId);
    }
    return jobs.sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
  }
}