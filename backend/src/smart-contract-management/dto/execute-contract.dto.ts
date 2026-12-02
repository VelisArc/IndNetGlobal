export interface ExecuteContractDto {
  contract_id: string;
  function_name: string;
  function_args?: unknown[];
  executed_by?: string;
}
