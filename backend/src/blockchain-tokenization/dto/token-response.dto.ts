import { ApiProperty } from '@nestjs/swagger';
import {
  TokenType,
  TokenStatus,
  TokenStandard,
} from '../entities';

export class TokenResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  symbol: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: TokenType })
  token_type: TokenType;

  @ApiProperty({ enum: TokenStatus })
  status: TokenStatus;

  @ApiProperty({ enum: TokenStandard })
  token_standard: TokenStandard;

  @ApiProperty()
  blockchain_network: string;

  @ApiProperty()
  contract_address: string;

  @ApiProperty()
  transaction_hash: string;

  @ApiProperty()
  total_supply: number;

  @ApiProperty()
  circulating_supply: number;

  @ApiProperty()
  decimals: number;

  @ApiProperty()
  metadata: any;

  @ApiProperty({ type: 'array' })
  roles: any[];

  @ApiProperty()
  permissions: any;

  @ApiProperty()
  tokenomics: any;

  @ApiProperty()
  audit_report_url: string;

  @ApiProperty()
  holder_count: number;

  @ApiProperty()
  market_cap_usd: number;

  @ApiProperty()
  price_usd: number;

  @ApiProperty()
  deployed_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
