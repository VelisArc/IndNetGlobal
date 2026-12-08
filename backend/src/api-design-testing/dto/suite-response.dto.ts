import { ApiProperty } from '@nestjs/swagger';
import {
  ApiTestSuiteType,
  ApiTestSuiteStatus,
} from '../entities';

export class SuiteResponseDto {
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

  @ApiProperty({ enum: ApiTestSuiteType })
  suite_type: ApiTestSuiteType;

  @ApiProperty({ enum: ApiTestSuiteStatus })
  status: ApiTestSuiteStatus;

  @ApiProperty()
  base_url: string;

  @ApiProperty()
  auth_config: any;

  @ApiProperty({ type: 'array' })
  headers: any[];

  @ApiProperty({ type: 'array' })
  test_cases: any[];

  @ApiProperty()
  environment_variables: any;

  @ApiProperty()
  total_tests: number;

  @ApiProperty()
  passed_tests: number;

  @ApiProperty()
  failed_tests: number;

  @ApiProperty()
  skipped_tests: number;

  @ApiProperty()
  last_run_at: Date;

  @ApiProperty()
  last_run_results: any;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
