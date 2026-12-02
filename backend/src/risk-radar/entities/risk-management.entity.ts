import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('risk_radar_watchlists')
@Index(['organization_id', 'is_active'])
export class RiskWatchlist {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'organization_id', type: 'uuid' }) organization_id: string;
  @Column({ length: 200 }) name: string;
  @Column({ type: 'text', nullable: true }) description: string;
  @Column({ type: 'jsonb', default: {} }) criteria: Record<string, unknown>;
  @Column({ name: 'is_active', default: true }) is_active: boolean;
  @Column({ name: 'created_by_user_id', type: 'uuid' }) created_by_user_id: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) created_at: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updated_at: Date;
}

@Entity('risk_radar_watchlist_items')
@Index(['watchlist_id', 'item_type', 'item_id'], { unique: true })
@Index(['organization_id', 'item_type', 'item_id'])
export class RiskWatchlistItem {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'organization_id', type: 'uuid' }) organization_id: string;
  @Column({ name: 'watchlist_id', type: 'uuid' }) watchlist_id: string;
  @Column({ name: 'item_type', length: 100 }) item_type: string;
  @Column({ name: 'item_id', length: 100 }) item_id: string;
  @Column({ name: 'item_label', length: 255, nullable: true }) item_label: string;
  @Column({ type: 'jsonb', default: {} }) metadata: Record<string, unknown>;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) created_at: Date;
}

@Entity('risk_radar_mitigation_actions')
@Index(['organization_id', 'risk_id', 'status'])
@Index(['organization_id', 'owner_user_id', 'due_at'])
export class RiskMitigationAction {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'organization_id', type: 'uuid' }) organization_id: string;
  @Column({ name: 'risk_id', type: 'uuid' }) risk_id: string;
  @Column({ length: 255 }) title: string;
  @Column({ type: 'text', nullable: true }) description: string;
  @Column({ name: 'owner_user_id', type: 'uuid', nullable: true }) owner_user_id: string;
  @Column({ name: 'due_at', type: 'timestamptz', nullable: true }) due_at: Date;
  @Column({ type: 'varchar', length: 20, default: 'planned' }) status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true }) completed_at: Date;
  @Column({ name: 'completed_by_user_id', type: 'uuid', nullable: true }) completed_by_user_id: string;
  @Column({ type: 'text', nullable: true }) evidence: string;
  @Column({ type: 'jsonb', default: {} }) metadata: Record<string, unknown>;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) created_at: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updated_at: Date;
}
