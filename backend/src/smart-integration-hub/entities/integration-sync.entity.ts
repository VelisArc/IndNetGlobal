import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('integration_syncs')
@Index(['organization_id', 'instance_id'])
@Index(['status'])
@Index(['started_at'])
export class IntegrationSync {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  instance_id: string;

  @Column({ type: 'enum', enum: ['pending', 'running', 'completed', 'failed'], default: 'pending' })
  status: string;

  @Column({ type: 'int', default: 0 })
  records_processed: number;

  @Column({ type: 'int', default: 0 })
  records_succeeded: number;

  @Column({ type: 'int', default: 0 })
  records_failed: number;

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  @Column()
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;
}
