import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum MftProtocol {
  AS2 = 'as2',
  SFTP = 'sftp',
  FTP = 'ftp',
  FTPS = 'ftps',
  HTTPS = 'https',
}

export enum MftConnectionStatus {
  CONNECTED = 'connected',
  DISCONNECTED = 'disconnected',
  ERROR = 'error',
  TESTING = 'testing',
}

export enum MftTransferDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
}

export enum MftTransferStatus {
  QUEUED = 'queued',
  TRANSFERRING = 'transferring',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  RETRYING = 'retrying',
}

export enum MftMessageDisposition {
  PENDING = 'pending',
  SENT = 'sent',
  RECEIVED = 'received',
  PROCESSED = 'processed',
  FAILED = 'failed',
  MDN_RECEIVED = 'mdn_received',
  MDN_FAILED = 'mdn_failed',
}

@Entity('mft_connections')
@Index(['organization_id', 'protocol'])
@Index(['organization_id', 'endpoint_name'], { unique: true })
@Index(['organization_id', 'is_active'])
export class MftConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  endpoint_name: string;

  @Column({ type: 'simple-enum', enum: MftProtocol })
  protocol: MftProtocol;

  @Column({ length: 500 })
  host: string;

  @Column({ type: 'int', default: 22 })
  port: number;

  @Column({ length: 100, nullable: true })
  username: string;

  @Column({ type: 'text', nullable: true })
  encrypted_password: string;

  @Column({ type: 'text', nullable: true })
  private_key_ref: string;

  @Column({ type: 'text', nullable: true })
  certificate_ref: string;

  @Column({ type: 'simple-json', nullable: true })
  as2_config: Record<string, any>; // { as2_from, as2_to, mdn_receipt_url, mdn_signing, encryption_alg }

  @Column({ type: 'simple-json', nullable: true })
  sftp_config: Record<string, any>; // { host_key_algorithms, ciphers, kex_algorithms }

  @Column({ type: 'simple-json', nullable: true })
  remote_directories: Record<string, any>; // { inbound, outbound, archive }

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'simple-enum', enum: MftConnectionStatus, default: MftConnectionStatus.DISCONNECTED })
  status: MftConnectionStatus;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: Date, nullable: true })
  last_connected_at: Date;

  @Column({ type: 'int', default: 0 })
  total_transfers: number;

  @Column({ type: 'int', default: 0 })
  failed_transfers: number;

  @Column({ type: 'simple-json', nullable: true, default: {} })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('mft_transfers')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'direction'])
@Index(['organization_id', 'connection_id'])
@Index(['organization_id', 'created_at'])
@Index(['correlation_id'])
export class MftTransfer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  connection_id: string;

  @ManyToOne(() => MftConnection, { nullable: true })
  @JoinColumn({ name: 'connection_id' })
  connection: MftConnection;

  @Column({ type: 'simple-enum', enum: MftTransferDirection })
  direction: MftTransferDirection;

  @Column({ type: 'simple-enum', enum: MftTransferStatus, default: MftTransferStatus.QUEUED })
  status: MftTransferStatus;

  @Column({ length: 500 })
  remote_path: string;

  @Column({ length: 500, nullable: true })
  local_path: string;

  @Column({ length: 255 })
  file_name: string;

  @Column({ type: 'bigint' })
  file_size: number;

  @Column({ length: 100, nullable: true })
  mime_type: string;

  @Column({ length: 64, nullable: true })
  checksum_md5: string;

  @Column({ length: 64, nullable: true })
  checksum_sha256: string;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: 'int', default: 3 })
  max_retries: number;

  @Column({ type: 'simple-json', nullable: true })
  mdn_receipt: Record<string, any>; // AS2 MDN details

  @Column({ type: 'simple-json', nullable: true })
  transfer_log: Array<{ timestamp: string; level: string; message: string }>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('mft_messages')
@Index(['organization_id', 'disposition'])
@Index(['organization_id', 'connection_id'])
@Index(['organization_id', 'created_at'])
@Index(['message_id'], { unique: true })
export class MftMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  connection_id: string;

  @ManyToOne(() => MftConnection, { nullable: true })
  @JoinColumn({ name: 'connection_id' })
  connection: MftConnection;

  @Column({ length: 255 })
  message_id: string;

  @Column({ type: 'simple-enum', enum: MftMessageDisposition, default: MftMessageDisposition.PENDING })
  disposition: MftMessageDisposition;

  @Column({ type: 'simple-enum', enum: MftProtocol })
  protocol: MftProtocol;

  @Column({ length: 500 })
  subject: string;

  @Column({ type: 'text', nullable: true })
  headers: string;

  @Column({ type: 'text', nullable: true })
  body: string;

  @Column({ type: 'simple-json', nullable: true })
  attachments: Array<{ name: string; size: number; path: string; checksum: string }>;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'simple-json', nullable: true })
  mdn: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true })
  sent_at: Date;

  @Column({ type: Date, nullable: true })
  received_at: Date;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
