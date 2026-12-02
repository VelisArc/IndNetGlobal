import { DeploymentStatus, DeploymentType } from '../entities';

export interface EdgeDeploymentQueryDto {
  page?: number;
  limit?: number;
  status?: DeploymentStatus;
  deployment_type?: DeploymentType;
  device_id?: string;
  search?: string;
}
