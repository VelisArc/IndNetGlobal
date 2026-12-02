import { DeploymentStatus, Network } from '../entities';

export interface ContractDeploymentQueryDto {
  page?: number;
  limit?: number;
  status?: DeploymentStatus;
  network?: Network;
  contract_id?: string;
  search?: string;
}
