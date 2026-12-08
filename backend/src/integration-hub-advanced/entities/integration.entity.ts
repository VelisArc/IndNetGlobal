import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('integrations')
@Index(['tenantId', 'status'])
@Index(['connectorId', 'tenantId'])
export class Integration {
  @PrimaryColumn('uuid')
  integrationId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100 })
  connectorId: string;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ length: 50, default: 'active' })
  status: string;

  @Column('jsonb', { nullable: true })
  configuration: any;

  @Column('jsonb', { nullable: true })
  credentials: any;

  @Column('jsonb', { nullable: true })
  fieldMappings: any;

  @Column('jsonb', { nullable: true })
  syncSchedule: any;

  @Column('jsonb', { nullable: true })
  filters: any;

  @Column({ nullable: true })
  lastSyncAt: Date;

  @Column({ nullable: true })
  nextSyncAt: Date;

  @Column({ default: 0 })
  syncCount: number;

  @Column({ default: 0 })
  errorCount: number;

  @Column('text', { nullable: true })
  lastError: string;

  @Column({ nullable: true })
  lastErrorAt: Date;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}