import { ContractType, ContractLanguage } from '../entities';

export interface CreateSmartContractDto {
  name: string;
  description?: string;
  contract_code: string;
  contract_type: ContractType;
  language: ContractLanguage;
  source_code: string;
  compiler_version?: string;
  constructor_args?: Record<string, unknown>;
  network?: string;
  parties?: Array<{
    party_id: string;
    party_name: string;
    role: string;
    address: string;
  }>;
  metadata?: Record<string, unknown>;
  tags?: string[];
}
