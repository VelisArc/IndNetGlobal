import { ApiProperty } from '@nestjs/swagger';
import {
  KeyType,
  KeyAlgorithm,
  KeyStatus,
  KeyUsage,
} from '../entities';

export class KeyResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  key_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: KeyType })
  key_type: KeyType;

  @ApiProperty({ enum: KeyAlgorithm })
  algorithm: KeyAlgorithm;

  @ApiProperty({ enum: KeyStatus })
  status: KeyStatus;

  @ApiProperty({ enum: KeyUsage, isArray: true })
  key_usage: KeyUsage[];

  @ApiProperty()
  key_size: number;

  @ApiProperty()
  public_key: string;

  @ApiProperty()
  private_key: string;

  @ApiProperty()
  secret_key: string;

  @ApiProperty()
  key_metadata: any;

  @ApiProperty({ type: 'array' })
  certificates: any[];

  @ApiProperty()
  created_at_key: Date;

  @ApiProperty()
  expires_at: Date;

  @ApiProperty()
  revoked_at: Date;

  @ApiProperty()
  revocation_reason: string;

  @ApiProperty()
  rotated_from_key_id: string;

  @ApiProperty()
  rotated_to_key_id: string;

  @ApiProperty()
  is_quantum_resistant: boolean;

  @ApiProperty()
  usage_count: number;

  @ApiProperty()
  max_usage_count: number;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
