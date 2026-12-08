import { ApiProperty } from '@nestjs/swagger';
import {
  ContractType,
  ContractStatus,
  AuditStatus,
  ContractRiskLevel,
} from '../entities';

export class ContractResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  contract_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: ContractType })
  contract_type: ContractType;

  @ApiProperty({ enum: ContractStatus })
  status: ContractStatus;

  @ApiProperty()
  blockchain_network: string;

  @ApiProperty()
  contract_address: string;

  @ApiProperty()
  transaction_hash: string;

  @ApiProperty()
  block_number: string;

  @ApiProperty()
  source_code: string;

  @ApiProperty()
  bytecode: string;

  @ApiProperty()
  abi: string;

  @ApiProperty()
  constructor_args: any;

  @ApiProperty({ type: 'array' })
  functions: any[];

  @ApiProperty({ type: 'array' })
  events: any[];

  @ApiProperty({ enum: AuditStatus })
  audit_status: AuditStatus;

  @ApiProperty({ enum: ContractRiskLevel })
  risk_level: ContractRiskLevel;

  @ApiProperty()
  audit_findings: any;

  @ApiProperty()
  audit_report: any;

  @ApiProperty()
  total_transactions: number;

  @ApiProperty()
  total_value_locked: number;

  @ApiProperty()
  deployed_at: Date;

  @ApiProperty()
  verified_at: Date;

  @ApiProperty()
  owner_address: string;

  @ApiProperty()
  admin_address: string;

  @ApiProperty({ type: [String] })
  tags: string[];

  @ApiProperty()
  documentation_url: string;

  @ApiProperty()
  explorer_url: string;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
