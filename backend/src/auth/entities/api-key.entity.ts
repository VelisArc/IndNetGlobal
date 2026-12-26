import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('api_keys')
@Index('IDX_api_keys_owner_scope', ['owner_user_id', 'key_scope'])
@Index('IDX_api_keys_prefix', ['key_prefix'])
@Index('IDX_api_keys_workspace_listing', ['organization_id', 'key_scope', 'created_at', 'id'])
@Index('UQ_api_keys_secret_hash', ['secret_hash'], { unique: true })
export class ApiKey {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) owner_user_id: string;
  @Column({ length: 36, nullable: true }) organization_id: string | null;
  @Column({ length: 20 }) key_scope: 'workspace' | 'platform';
  @Column({ length: 120 }) name: string;
  @Column({ length: 60 }) template_id: string;
  @Column({ length: 32 }) key_prefix: string;
  @Column({ type: 'varchar', length: 64, select: false }) secret_hash: string;
  @Index('UQ_api_keys_previous_secret_hash', { unique: true })
  @Column({ type: 'varchar', length: 64, nullable: true, select: false }) previous_secret_hash: string | null;
  @Column({ type: Date, nullable: true }) previous_valid_until: Date | null;
  @Column({ type: 'simple-json' }) scopes: string[];
  @Column({ nullable: true }) expires_at: Date | null;
  @Column({ nullable: true }) revoked_at: Date | null;
  @Column({ nullable: true }) disabled_at: Date | null;
  @Column({ nullable: true }) last_used_at: Date | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
