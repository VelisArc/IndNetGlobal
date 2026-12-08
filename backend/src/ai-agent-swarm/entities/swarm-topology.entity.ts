import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { SwarmEntity } from './swarm.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum TopologyType {
  HIERARCHICAL = 'hierarchical',
  MESH = 'mesh',
  STAR = 'star',
  RING = 'ring',
  TREE = 'tree',
  HYBRID = 'hybrid',
  DYNAMIC = 'dynamic',
  FEDERATED = 'federated',
  SMALL_WORLD = 'small_world',
  SCALE_FREE = 'scale_free',
  RANDOM = 'random',
  CLUSTERED = 'clustered',
  BIPARTITE = 'bipartite',
}

export enum ConsensusMechanism {
  MAJORITY = 'majority',
  SUPERMAJORITY = 'supermajority',
  UNANIMOUS = 'unanimous',
  WEIGHTED = 'weighted',
  RAFT = 'raft',
  PBFT = 'pbft',
  PROOF_OF_STAKE = 'proof_of_stake',
  PROOF_OF_AUTHORITY = 'proof_of_authority',
  BYZANTINE = 'byzantine',
  DYNAMIC_QUORUM = 'dynamic_quorum',
  FEDERATED = 'federated',
}

@Entity('ai_agent_swarm_topologies')
@Index(['swarmId', 'topologyType'])
export class SwarmTopologyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  swarmId: string;

  @ManyToOne(() => SwarmEntity, swarm => swarm.topologies, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'swarmId' })
  swarm: SwarmEntity;

  @Column({ type: 'varchar', length: 50 })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: TopologyType,
    default: TopologyType.HIERARCHICAL,
  })
  topologyType: TopologyType;

  @Column({ type: 'jsonb', nullable: true })
  parameters: {
    // Hierarchical
    maxDepth: number;
    branchingFactor: number;
    // Mesh
    connectionProbability: number;
    // Star
    hubAgentId: string;
    // Ring
    direction: 'clockwise' | 'counterclockwise';
    // Tree
    treeType: 'binary' | 'ternary' | 'n_ary';
    // Dynamic
    rewiringProbability: number;
    adaptationIntervalMs: number;
    // Federated
    federationCount: number;
    interFederationConnections: number;
    // Small World
    rewiringRate: number;
    // Scale Free
    preferentialAttachment: boolean;
    // Clustered
    clusterCount: number;
    intraClusterDensity: number;
    interClusterDensity: number;
    // Bipartite
    partitionSizes: [number, number];
  };

  @Column({ type: 'jsonb', nullable: true })
  adjacencyMatrix: number[][];

  @Column({ type: 'jsonb', nullable: true })
  adjacencyList: Record<string, string[]>;

  @Column({ type: 'jsonb', nullable: true })
  clusters: {
    id: string;
    name: string;
    agentIds: string[];
    leaderId: string;
    parentClusterId: string | null;
    childClusterIds: string[];
    intraConnections: number;
    interConnections: number;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  consensus: {
    mechanism: ConsensusMechanism;
    threshold: number;
    timeoutMs: number;
    maxRounds: number;
    quorumSize: number;
    weights: Record<string, number>;
  };

  @Column({ type: 'jsonb', nullable: true })
  routing: {
    algorithm: 'shortest_path' | 'flooding' | 'gossip' | 'dht' | 'hierarchical' | 'adaptive';
    parameters: Record<string, any>;
    cacheSize: number;
    cacheTtlMs: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    diameter: number;
    avgPathLength: number;
    clusteringCoefficient: number;
    modularity: number;
    assortativity: number;
    centralization: number;
    connectivity: number;
    robustness: number;
    efficiency: number;
    lastCalculatedAt: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  dynamics: {
    adaptationEnabled: boolean;
    adaptationRules: Array<{
      trigger: string;
      condition: string;
      action: string;
      parameters: Record<string, any>;
    }>;
    rewiringHistory: Array<{
      timestamp: Date;
      addedEdges: string[][];
      removedEdges: string[][];
      reason: string;
    }>;
    lastAdaptationAt: Date | null;
  };

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}