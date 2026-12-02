import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum NodeStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  OFFLINE = 'offline',
  SUSPENDED = 'suspended',
  BLACKLISTED = 'blacklisted',
}

export enum NodeType {
  ORGANIZATION = 'organization',
  DEVICE = 'device',
  EDGE_NODE = 'edge_node',
  CLOUD_NODE = 'cloud_node',
}

@Entity({ name: 'fl_participant_node' })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'node_type'])
@Index(['node_id'], { unique: true, where: '"is_active" = true' })
export class ParticipantNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'varchar', length: 200, name: 'node_id', unique: true })
  nodeId: string;

  @Column({ type: 'varchar', length: 200, name: 'name' })
  name: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: NodeType,
    name: 'node_type',
  })
  nodeType: NodeType;

  @Column({
    type: 'enum',
    enum: NodeStatus,
    name: 'status',
    default: NodeStatus.ACTIVE,
  })
  status: NodeStatus;

  @Column({ type: 'varchar', length: 500, name: 'endpoint_url', nullable: true })
  endpointUrl: string | null;

  @Column({ type: 'jsonb', name: 'capabilities', default: '[]' })
  capabilities: string[];

  @Column({ type: 'jsonb', name: 'hardware_specs', default: '{}' })
  hardwareSpecs: Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'location', default: '{}' })
  location: {
    latitude?: number;
    longitude?: number;
    address?: string;
    site?: string;
  };

  @Column({ type: 'int', name: 'reputation_score', default: 100 })
  reputationScore: number;

  @Column({ type: 'int', name: 'total_contributions', default: 0 })
  totalContributions: number;

  @Column({ type: 'int', name: 'successful_contributions', default: 0 })
  successfulContributions: number;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'timestamp with time zone', name: 'last_seen_at', nullable: true })
  lastSeenAt: Date | null;

  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
