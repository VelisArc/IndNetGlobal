import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const BLOCKCHAIN_NETWORK_TYPES = [
  'ethereum',
  'polygon',
  'hyperledger_fabric',
  'corda',
  'quorum',
  'solana',
  'custom',
] as const;
export type BlockchainNetworkType = (typeof BLOCKCHAIN_NETWORK_TYPES)[number];

export const BLOCKCHAIN_NETWORK_STATUS = [
  'configured',
  'connected',
  'disconnected',
  'error',
  'deprecated',
] as const;
export type BlockchainNetworkStatus = (typeof BLOCKCHAIN_NETWORK_STATUS)[number];

@Entity('blockchain_networks')
@Check(
  'CHK_blockchain_networks_type',
  "type IN ('ethereum','polygon','hyperledger_fabric','corda','quorum','solana','custom')",
)
@Check(
  'CHK_blockchain_networks_status',
  "status IN ('configured','connected','disconnected','error','deprecated')",
)
@Index('IDX_blockchain_networks_org_status', [
  'organization_id',
  'status',
  'created_at',
])
export class BlockchainNetwork {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 40 })
  type: BlockchainNetworkType;

  @Column({ length: 60 })
  chain_id: string;

  @Column({ length: 200 })
  rpc_url: string;

  @Column({ length: 200, nullable: true })
  ws_url: string | null;

  @Column({ type: 'varchar', length: 20, default: 'configured' })
  status: BlockchainNetworkStatus;

  @Column({ type: 'simple-json', default: '{}' })
  config: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  contract_address: string;

  @Column({ type: 'text', default: '' })
  abi: string;

  @Column({ type: 'text', default: '' })
  explorer_url: string;

  @Column({ nullable: true })
  last_block_number: number | null;

  @Column({ nullable: true })
  last_synced_at: Date | null;

  @Column({ nullable: true })
  connected_at: Date | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
