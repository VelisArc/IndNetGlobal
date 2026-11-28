import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('pwa_app_versions')
@Index(['platform', 'version'], { unique: true })
@Index(['is_active', 'is_mandatory'])
export class AppVersionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  platform: string; // 'ios', 'android', 'web', 'desktop'

  @Column({ length: 50 })
  version: string; // Semantic version

  @Column({ length: 20 })
  build_number: string;

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: false })
  is_mandatory: boolean; // Force update

  @Column({ type: 'jsonb', nullable: true })
  release_notes: {
    en: string;
    [lang: string]: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  features: string[];

  @Column({ type: 'jsonb', nullable: true })
  bug_fixes: string[];

  @Column({ type: 'jsonb', nullable: true })
  breaking_changes: string[];

  @Column({ type: 'jsonb', nullable: true })
  min_supported_version: string;

  @Column({ nullable: true })
  release_date: Date;

  @Column({ nullable: true })
  deprecation_date: Date;

  @Column({ type: 'text', nullable: true })
  download_url: string;

  @Column({ type: 'text', nullable: true })
  checksum: string; // SHA256 of the bundle

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}