import { PartialType } from '@nestjs/swagger';
import { CreateAutoMLExperimentDto } from './create-automl-experiment.dto';
import { IsEnum, IsOptional } from 'class-validator';
import { AutoMLStatus } from '../entities/automl-experiment.entity';

export class UpdateAutoMLExperimentDto extends PartialType(CreateAutoMLExperimentDto) {
  @IsEnum(AutoMLStatus)
  @IsOptional()
  status?: AutoMLStatus;
}