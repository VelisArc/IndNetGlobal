import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { FeatureSet, FeatureSetStatus } from './entities/feature-set.entity';

@Injectable()
export class FeatureStoreService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(FeatureSet)
    private readonly featureSetRepository: Repository<FeatureSet>,
  ) {}

  async getFeatureVector(input: {
    organizationId: string;
    featureSetId: string;
    entityIds: string[];
    features?: string[];
  }): Promise<Array<{ entity_id: string; features: Record<string, unknown> }>> {
    const featureSet = await this.featureSetRepository.findOne({
      where: { id: input.featureSetId, organizationId: input.organizationId },
    });
    if (!featureSet) throw new NotFoundException('Feature set not found');
    if (featureSet.status !== FeatureSetStatus.ACTIVE) {
      throw new BadRequestException('Feature set is not active');
    }

    const metadata = this.dataSource.entityMetadatas.find((entity) =>
      entity.name === featureSet.entityType ||
      entity.targetName === featureSet.entityType ||
      entity.tableName === featureSet.entityType,
    );
    if (!metadata) throw new BadRequestException(`Unknown feature entity: ${featureSet.entityType}`);

    const idColumn = metadata.findColumnWithPropertyName(featureSet.entityIdColumn)
      ?? metadata.findColumnWithDatabaseName(featureSet.entityIdColumn);
    if (!idColumn) throw new BadRequestException('Feature entity ID column is not mapped');

    const definitions = Array.isArray(featureSet.features) ? featureSet.features : [];
    const requested = input.features?.length ? new Set(input.features) : null;
    const selected = definitions.filter((definition) => !requested || requested.has(definition.name));
    if (requested && selected.length !== requested.size) {
      throw new BadRequestException('Requested feature is not in this feature set');
    }
    const columns = selected.map((definition) => {
      const column = metadata.findColumnWithPropertyName(definition.name)
        ?? metadata.findColumnWithDatabaseName(definition.name);
      if (!column) throw new BadRequestException(`Feature column is not mapped: ${definition.name}`);
      return column;
    });

    if (input.entityIds.length === 0) return [];
    const repository = this.dataSource.getRepository(metadata.target as any);
    const select = [idColumn.propertyName, ...columns.map((column) => column.propertyName)];
    const rows = await repository.find({
      select: select as any,
      where: { [idColumn.propertyName]: In(input.entityIds) } as any,
    });

    return rows.map((row: Record<string, any>) => ({
      entity_id: String(row[idColumn.propertyName]),
      features: Object.fromEntries(columns.map((column) => [column.propertyName, row[column.propertyName]])),
    }));
  }
}
