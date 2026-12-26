import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Stored audit checksum used to detect later tampering. */
@Entity('audit_integrity_checkpoints')
@Index(['organization_id', 'created_at'])
export class AuditIntegrityCheckpoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: Date, nullable: true })
  range_start: Date | null;

  @Column()
  range_end: Date;

  @Column({ type: 'int' })
  total_logs: number;

  @Column({ length: 64 })
  checksum: string;

  // Existing checkpoints use the original, limited checksum format.
  @Column({ default: 1 })
  checksum_version: number;

  @Column({ type: 'varchar', length: 64, nullable: true })
  signature_key_id: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true, select: false })
  signature_mac: string | null;

  @Column({ nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;
}
