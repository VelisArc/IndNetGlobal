import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('connections')
@Index(['tenantId', 'connectorId', 'status'])
@Index(['tenantId', 'status'])
export class Connection {
  @PrimaryColumn('uuid')
  connectionId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100 })
  connectorId: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 50, default: 'active' })
  status: string;

  @Column('jsonb')
  credentials: any;

  @Column('jsonb', { nullable: true })
  configuration: any;

  @Column({ nullable: true })
  lastTestedAt: Date;

  @Column({ length: 50, nullable: true })
  lastTestStatus: string;

  @Column('text', { nullable: true })
  lastTestError: string;

  @Column({ default: 0 })
  testCount: number;

  @Column({ default: 0 })
  successCount: number;

  @Column({ default: 0 })
  failureCount: number;

  @Column({ nullable: true })
  expiresAt: Date;

  @Column({ nullable: true })
  refreshedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}