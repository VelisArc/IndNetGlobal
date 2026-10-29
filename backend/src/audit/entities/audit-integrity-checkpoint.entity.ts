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

  @Column({ nullable: true })
  range_start: Date;

  @Column()
  range_end: Date;

  @Column({ type: 'int' })
  total_logs: number;

  @Column({ length: 64 })
  checksum: string;

  @Column({ nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;
}
