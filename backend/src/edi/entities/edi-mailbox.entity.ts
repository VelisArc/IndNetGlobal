import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type EdiMailboxProtocol = 'AS2' | 'SFTP' | 'FTP' | 'HTTPS';
export type EdiMailboxStatus = 'ACTIVE' | 'INACTIVE' | 'ERROR';

@Entity('edi_mailboxes')
@Index(['organization_id', 'protocol'])
@Index(['organization_id', 'status'])
@Index(['mailbox_name'], { unique: true })
export class EdiMailbox {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  organization_id!: string;

  @Column({ type: 'varchar', length: 100 })
  @Index({ unique: true })
  mailbox_name!: string;

  @Column({ type: 'enum', enum: ['AS2', 'SFTP', 'FTP', 'HTTPS'] })
  protocol: EdiMailboxProtocol;

  @Column({ type: 'varchar', length: 200, nullable: true })
  endpoint_url?: string;

  @Column({ type: 'int', nullable: true })
  port?: number;

  @Column({ type: 'varchar', length: 200, nullable: true })
  username?: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  encrypted_password?: string;

  @Column({ type: 'text', nullable: true })
  public_certificate?: string;

  @Column({ type: 'text', nullable: true })
  private_key?: string;

  @Column({ type: 'boolean', default: true })
  require_acknowledgment!: boolean;

  @Column({ type: 'int', default: 3 })
  max_retries!: number;

  @Column({ type: 'int', default: 300 })
  retry_interval_seconds!: number;

  @Column({
    type: 'enum',
    enum: ['ACTIVE', 'INACTIVE', 'ERROR'],
    default: 'ACTIVE',
  })
  status: EdiMailboxStatus = 'ACTIVE';

  @Column({ type: 'text', nullable: true })
  last_error?: string;

  @Column({ type: 'timestamptz', nullable: true })
  last_checked_at?: Date;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
