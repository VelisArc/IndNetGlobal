import { NodeStatus, NodeType } from '../entities';

export interface ParticipantNodeQueryDto {
  page?: number;
  limit?: number;
  status?: NodeStatus;
  node_type?: NodeType;
  search?: string;
  is_active?: boolean;
}
