import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { Model, ModelStatus } from './entities/model.entity';
import { ModelVersion, PromotionStrategy, VersionStatus } from './entities/model-version.entity';

@Injectable()
export class ModelVersioningService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Model)
    private readonly modelRepository: Repository<Model>,
    @InjectRepository(ModelVersion)
    private readonly versionRepository: Repository<ModelVersion>,
  ) {}

  async createVersion(modelId: string, input: {
    version: string;
    metrics?: Record<string, number>;
    artifacts?: any[];
    promotedBy?: string;
  }): Promise<ModelVersion> {
    const model = await this.modelRepository.findOne({ where: { id: modelId } });
    if (!model) throw new NotFoundException('Model not found');
    const existing = await this.versionRepository.findOne({ where: { modelId, version: input.version } });
    if (existing) throw new BadRequestException('Model version already exists');

    return this.versionRepository.save(this.versionRepository.create({
      id: randomUUID(),
      modelId,
      version: input.version,
      status: VersionStatus.DRAFT,
      stage: 'development',
      metrics: input.metrics ?? {},
      artifacts: input.artifacts ?? [],
      modelSizeBytes: model.modelSizeBytes ?? '0',
      modelHash: model.modelHash,
      modelPath: model.modelPath,
      metadata: { createdBy: input.promotedBy },
      promotionHistory: [],
    }));
  }

  async promoteVersion(
    versionId: string,
    targetStage: string,
    promotedBy: string,
    strategy: PromotionStrategy,
    organizationId?: string,
  ): Promise<ModelVersion> {
    const stageToStatus: Record<string, VersionStatus> = {
      development: VersionStatus.CANDIDATE,
      candidate: VersionStatus.CANDIDATE,
      staging: VersionStatus.STAGING,
      production: VersionStatus.PRODUCTION,
      archived: VersionStatus.ARCHIVED,
      deprecated: VersionStatus.DEPRECATED,
    };
    const nextStatus = stageToStatus[targetStage.toLowerCase()];
    if (!nextStatus) throw new BadRequestException('Unsupported model version stage');

    return this.dataSource.transaction(async (manager) => {
      const versions = manager.getRepository(ModelVersion);
      const models = manager.getRepository(Model);
      const version = await versions.findOne({ where: { id: versionId }, relations: ['model'] });
      if (!version) throw new NotFoundException('Model version not found');
      if (organizationId && version.model.organizationId !== organizationId) {
        throw new NotFoundException('Model version not found');
      }

      const previousStage = version.stage;
      if (nextStatus === VersionStatus.PRODUCTION) {
        await versions.update({ modelId: version.modelId, status: VersionStatus.PRODUCTION }, {
          status: VersionStatus.ARCHIVED,
          stage: 'archived',
        });
      }
      version.status = nextStatus;
      version.stage = targetStage.toLowerCase();
      version.promotedBy = promotedBy;
      version.promotedAt = new Date();
      version.promotionHistory = [
        ...(version.promotionHistory ?? []),
        { fromStage: previousStage, toStage: version.stage, promotedBy, promotedAt: version.promotedAt, reason: strategy },
      ];
      const saved = await versions.save(version);
      if (nextStatus === VersionStatus.PRODUCTION) {
        await models.update({ id: version.modelId }, { status: ModelStatus.PRODUCTION });
      }
      return saved;
    });
  }
}
