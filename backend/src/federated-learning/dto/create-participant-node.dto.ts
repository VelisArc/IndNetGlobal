import { NodeType } from '../entities';

export interface CreateParticipantNodeDto {
  node_id: string;
  name: string;
  description?: string;
  node_type: NodeType;
  endpoint_url?: string;
  capabilities?: string[];
  hardware_specs?: Record<string, unknown>;
  location?: {
    latitude?: number;
    longitude?: number;
    address?: string;
    site?: string;
  };
  metadata?: Record<string, unknown>;
}
