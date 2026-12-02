import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

@Entity('developer_profiles')
@Unique(['organization_id', 'user_id'])
@Index(['organization_id'])
export class DeveloperProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  user_id: string;

  @Column({ type: 'text', nullable: true })
  bio: string;

  @Column({ type: 'simple-array', nullable: true })
  skills: string[];

  @Column({
    type: 'enum',
    enum: ['beginner', 'intermediate', 'advanced', 'expert'],
    default: 'intermediate',
  })
  experience_level: string;

  @Column({ type: 'simple-array', nullable: true })
  preferred_languages: string[];

  @Column({ length: 500, nullable: true })
  github_url: string;

  @Column({ length: 500, nullable: true })
  linkedin_url: string;

  @Column({ type: 'jsonb', nullable: true })
  settings: Record<string, any>;

  @Column({ type: 'simple-array', nullable: true })
  favorite_endpoints: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}