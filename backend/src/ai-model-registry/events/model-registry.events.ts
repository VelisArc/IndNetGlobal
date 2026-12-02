import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface ModelCreatedEvent {
  modelId: string;
  organizationId: string;
  name: string;
  type: string;
  createdBy: string;
}

export interface ModelVersionCreatedEvent {
  modelId: string;
  versionId: string;
  version: string;
  organizationId: string;
  createdBy: string;
}

export interface ModelVersionValidatedEvent {
  modelId: string;
  versionId: string;
  version: string;
  organizationId: string;
  validatedBy: string;
  metrics: Record<string, number>;
}

export interface ModelDeployedEvent {
  modelId: string;
  versionId: string;
  deploymentId: string;
  organizationId: string;
  endpoint: string;
  target: string;
}

export interface ModelPromotedEvent {
  modelId: string;
  fromVersionId: string;
  toVersionId: string;
  organizationId: string;
  promotedBy: string;
  environment: string;
}

export interface ModelDriftDetectedEvent {
  modelId: string;
  versionId: string;
  deploymentId: string;
  organizationId: string;
  driftType: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  metrics: Record<string, number>;
}

export interface ModelPerformanceAlertEvent {
  modelId: string;
  deploymentId: string;
  organizationId: string;
  metricName: string;
  currentValue: number;
  threshold: number;
  severity: 'info' | 'warning' | 'critical';
}

export interface ExperimentCompletedEvent {
  experimentId: string;
  modelId: string;
  organizationId: string;
  status: string;
  bestMetrics: Record<string, number>;
}

export interface ModelComparisonCompletedEvent {
  comparisonId: string;
  modelIds: string[];
  organizationId: string;
  winnerModelId: string;
  metrics: Record<string, Record<string, number>>;
}

export interface ABTestCompletedEvent {
  testId: string;
  modelAId: string;
  modelBId: string;
  organizationId: string;
  winner: 'A' | 'B' | 'inconclusive';
  confidence: number;
  metrics: Record<string, { a: number; b: number }>;
}

export interface GovernanceCheckEvent {
  modelId: string;
  versionId: string;
  organizationId: string;
  checkType: string;
  passed: boolean;
  details: Record<string, any>;
}

@Injectable()
export class ModelRegistryEventEmitter {
  constructor(private readonly eventEmitter: EventEmitter2) {}

  emitModelCreated(event: ModelCreatedEvent): void {
    this.eventEmitter.emit('model.created', event);
  }

  emitModelVersionCreated(event: ModelVersionCreatedEvent): void {
    this.eventEmitter.emit('model.version.created', event);
  }

  emitModelVersionValidated(event: ModelVersionValidatedEvent): void {
    this.eventEmitter.emit('model.version.validated', event);
  }

  emitModelDeployed(event: ModelDeployedEvent): void {
    this.eventEmitter.emit('model.deployed', event);
  }

  emitModelPromoted(event: ModelPromotedEvent): void {
    this.eventEmitter.emit('model.promoted', event);
  }

  emitModelDriftDetected(event: ModelDriftDetectedEvent): void {
    this.eventEmitter.emit('model.drift.detected', event);
  }

  emitModelPerformanceAlert(event: ModelPerformanceAlertEvent): void {
    this.eventEmitter.emit('model.performance.alert', event);
  }

  emitExperimentCompleted(event: ExperimentCompletedEvent): void {
    this.eventEmitter.emit('model.experiment.completed', event);
  }

  emitModelComparisonCompleted(event: ModelComparisonCompletedEvent): void {
    this.eventEmitter.emit('model.comparison.completed', event);
  }

  emitABTestCompleted(event: ABTestCompletedEvent): void {
    this.eventEmitter.emit('model.ab_test.completed', event);
  }

  emitGovernanceCheck(event: GovernanceCheckEvent): void {
    this.eventEmitter.emit('model.governance.check', event);
  }
}