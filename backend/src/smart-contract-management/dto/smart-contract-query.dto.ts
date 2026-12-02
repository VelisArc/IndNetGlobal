import { ContractStatus, ContractType } from '../entities';

export interface SmartContractQueryDto {
  page?: number;
  limit?: number;
  status?: ContractStatus;
  contract_type?: ContractType;
  language?: string;
  network?: string;
  search?: string;
  tag?: string;
  is_active?: boolean;
}
