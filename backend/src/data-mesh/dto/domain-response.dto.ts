import { ApiProperty } from '@nestjs/swagger';
import {
  DataDomainType,
  DataDomainStatus,
} from '../entities';

export class DomainResponseDto {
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

  @ApiProperty({ enum: DataDomainType })
  domain_type: DataDomainType;

  @ApiProperty({ enum: DataDomainStatus })
  status: DataDomainStatus;

  @ApiProperty({ type: 'array' })
  data_products: any[];

  @ApiProperty()
  data_contracts: any;

  @ApiProperty()
  schema_registry: any;

  @ApiProperty()
  governance_policies: any;

  @ApiProperty({ type: [String] })
  tags: string[];

  @ApiProperty({ type: [String] })
  owners: string[];

  @ApiProperty({ type: [String] })
  consumers: string[];

  @ApiProperty()
  dataset_count: number;

  @ApiProperty()
  pipeline_count: number;

  @ApiProperty()
  quality_score: number;

  @ApiProperty()
  catalog_url: string;

  @ApiProperty()
  documentation_url: string;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
