import { ExecutionStatus } from '../entities';

export interface ContractExecutionQueryDto {
  page?: number;
  limit?: number;
  status?: ExecutionStatus;
  contract_id?: string;
  function_name?: string;
  search?: string;
}
