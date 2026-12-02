import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

@Entity('developer_sdks')
@Index(['organization_id'])
@Index(['language'])
@Index(['version'])
export class DeveloperSdk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ length: 50 })
  @Index()
  language: string;

  @Column({ length: 50, nullable: true })
  framework: string;

  @Column({ length: 50 })
  @Index()
  version: string;

  @Column({ length: 20 })
  @Index()
  status: string;

  @Column({ length: 500 })
  download_url: string;

  @Column({ length: 20 })
  size: string;

  @Column({ length: 64 })
  sha256: string;

  @Column({ type: 'text', nullable: true })
  release_notes: string;

  @Column({ nullable: true })
  published_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  checksums: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  examples: Record<string, any>[];

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}