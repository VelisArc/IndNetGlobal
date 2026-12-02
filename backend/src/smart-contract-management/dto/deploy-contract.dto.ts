import { Network } from '../entities/contract-deployment.entity';

export interface DeployContractDto {
  contract_id: string;
  network: Network;
  deployer_address?: string;
  constructor_args?: Record<string, unknown>;
}
