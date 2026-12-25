import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('workspace_saved_searches')
@Index('UQ_workspace_saved_search', ['organization_id', 'user_id', 'fingerprint'], { unique: true })
@Index('IDX_workspace_saved_search_owner', ['organization_id', 'user_id', 'created_at'])
export class WorkspaceSavedSearch {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column() user_id: string;
  @Column({ length: 100 }) name: string;
  @Column({ length: 500 }) query: string;
  @Column({ type: 'simple-json' }) types: ('product' | 'supplier')[];
  @Column({ length: 64 }) fingerprint: string;
  @CreateDateColumn() created_at: Date;
}
