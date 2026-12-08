import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('sync_logs')
@Index(['tenantId', 'createdAt'])
@Index(['jobId', 'createdAt'])
@Index(['integrationId', 'createdAt'])
export class SyncLog {
  @PrimaryColumn('uuid')
  logId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100 })
  jobId: string;

  @Column({ length: 100 })
  integrationId: string;

  @Column({ length: 20 })
  level: string;

  @Column('text')
  message: string;

  @Column('jsonb', { nullable: true })
  details: any;

  @Column({ length: 100, nullable: true })
  recordId: string;

  @Column({ length: 50, nullable: true })
  operation: string;

  @CreateDateColumn()
  createdAt: Date;
}