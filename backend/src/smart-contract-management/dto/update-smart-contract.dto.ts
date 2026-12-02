export interface UpdateSmartContractDto {
  name?: string;
  description?: string;
  source_code?: string;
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
