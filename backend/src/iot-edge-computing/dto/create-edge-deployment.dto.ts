import { DeploymentType } from '../entities';

export interface CreateEdgeDeploymentDto {
  device_id: string;
  device_name?: string;
  deployment_type: DeploymentType;
  name: string;
  description?: string;
  package: {
    type: 'firmware' | 'software' | 'config' | 'script' | 'certificate';
    url: string;
    version: string;
    checksum: string;
    size_bytes: number;
    signature?: string;
  };
  parameters?: Record<string, unknown>;
  max_retries?: number;
  scheduled_at?: Date;
}
