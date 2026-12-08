import { ApiProperty } from '@nestjs/swagger';
import {
  ModelType,
  ModelStatus,
} from '../entities';

export class ModelResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: ModelType })
  model_type: ModelType;

  @ApiProperty({ enum: ModelStatus })
  status: ModelStatus;

  @ApiProperty()
  hyperparameters: any;

  @ApiProperty()
  feature_config: any;

  @ApiProperty()
  training_config: any;

  @ApiProperty()
  evaluation_metrics: any;

  @ApiProperty()
  training_data_info: any;

  @ApiProperty()
  model_artifact: any;

  @ApiProperty()
  model_uri: string;

  @ApiProperty()
  version: string;

  @ApiProperty()
  accuracy: number;

  @ApiProperty()
  precision_score: number;

  @ApiProperty()
  recall_score: number;

  @ApiProperty()
  f1_score: number;

  @ApiProperty()
  total_predictions: number;

  @ApiProperty()
  successful_predictions: number;

  @ApiProperty()
  failed_predictions: number;

  @ApiProperty()
  last_trained_at: Date;

  @ApiProperty()
  last_deployed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
