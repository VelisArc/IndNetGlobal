import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('workspace_saved_searches')
@Index('UQ_workspace_saved_search', ['organization_id', 'user_id', 'fingerprint'], { unique: true })
@Index('IDX_workspace_saved_search_owner', ['organization_id', 'user_id', 'created_at'])
@Index('IDX_workspace_saved_search_alert', ['alert_enabled', 'last_checked_at'])
@Index('IDX_workspace_saved_search_attempt', ['alert_enabled', 'last_attempt_at'])
export class WorkspaceSavedSearch {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column() user_id: string;
  @Column({ length: 100 }) name: string;
  @Column({ length: 500 }) query: string;
  @Column({ type: 'simple-json' }) types: ('product' | 'supplier')[];
  @Column({ length: 64 }) fingerprint: string;
  @Column({ default: false }) alert_enabled: boolean;
  @Column({ type: Date, nullable: true }) last_checked_at: Date | null;
  @Column({ type: Date, nullable: true }) last_attempt_at: Date | null;
  @Column({ type: 'integer', default: 0 }) consecutive_failures: number;
  @Column({ type: 'integer', default: 0 }) alert_generation: number;
  @Column({ type: 'simple-json', nullable: true }) last_result_keys: string[] | null;
  @CreateDateColumn() created_at: Date;
}
