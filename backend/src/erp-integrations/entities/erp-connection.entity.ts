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
import { ErpIntegration } from './erp-integration.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum ConnectionStatus {
  CONNECTED = 'connected',
  DISCONNECTED = 'disconnected',
  CONNECTING = 'connecting',
  ERROR = 'error',
  EXPIRED = 'expired',
}

@Entity('erp_connections')
@Index(['integration_id', 'status'])
@Index(['organization_id', 'status'])
export class ErpConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'integration_id' })
  integration_id: string;

  @ManyToOne(() => ErpIntegration, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'integration_id' })
  integration: ErpIntegration;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'connection_name', length: 255 })
  connection_name: string;

  @Column({ name: 'endpoint_url', length: 500 })
  endpoint_url: string;

  @Column({ name: 'company_code', length: 50, nullable: true })
  company_code: string;

  @Column({ name: 'plant_code', length: 50, nullable: true })
  plant_code: string;

  @Column({ name: 'storage_location', length: 50, nullable: true })
  storage_location: string;

  @Column({ type: 'enum', enum: ConnectionStatus, default: ConnectionStatus.DISCONNECTED })
  status: ConnectionStatus;

  @Column({ name: 'access_token', type: 'text', nullable: true })
  access_token: string;

  @Column({ name: 'refresh_token', type: 'text', nullable: true })
  refresh_token: string;

  @Column({ name: 'token_expires_at', nullable: true })
  token_expires_at: Date;

  @Column({ name: 'token_type', length: 50, nullable: true })
  token_type: string;

  @Column({ name: 'scope', length: 500, nullable: true })
  scope: string;

  @Column({ name: 'last_connected_at', nullable: true })
  last_connected_at: Date;

  @Column({ name: 'last_disconnected_at', nullable: true })
  last_disconnected_at: Date;

  @Column({ name: 'connection_error', type: 'text', nullable: true })
  connection_error: string;

  @Column({ name: 'retry_count', default: 0 })
  retry_count: number;

  @Column({ name: 'max_retries', default: 3 })
  max_retries: number;

  @Column({ name: 'is_default', default: false })
  is_default: boolean;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}