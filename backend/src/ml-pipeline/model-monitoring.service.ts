import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { Deployment } from './entities/deployment.entity';
import { ModelMonitor, MonitorStatus } from './entities/model-monitor.entity';

@Injectable()
export class ModelMonitoringService {
  constructor(
    @InjectRepository(ModelMonitor)
    private readonly monitorRepository: Repository<ModelMonitor>,
    @InjectRepository(Deployment)
    private readonly deploymentRepository: Repository<Deployment>,
  ) {}

  async createMonitor(input: {
    deploymentId: string;
    organizationId: string;
    name: string;
    metrics: any[];
    driftDetection?: any[];
    alerting?: any;
    sampling?: any;
    baselines?: any[];
    schedules?: any[];
  }): Promise<ModelMonitor> {
    const deployment = await this.deploymentRepository.findOne({
      where: { id: input.deploymentId, organizationId: input.organizationId },
    });
    if (!deployment) throw new NotFoundException('Deployment not found');
    return this.monitorRepository.save(this.monitorRepository.create({
      id: randomUUID(),
      deploymentId: deployment.id,
      monitorId: `monitor-${randomUUID()}`,
      name: input.name,
      status: MonitorStatus.ACTIVE,
      metrics: input.metrics ?? [],
      driftDetection: input.driftDetection ?? [],
      alerting: input.alerting,
      alertingEnabled: input.alerting?.enabled ?? true,
      sampling: input.sampling,
      baselines: input.baselines ?? [],
      schedules: input.schedules ?? [],
      totalChecks: 0,
      alertCount: 0,
      recentAlerts: [],
    }));
  }
}
