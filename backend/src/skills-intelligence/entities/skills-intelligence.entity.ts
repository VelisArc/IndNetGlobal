import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum SkillType {
  HARD = 'hard',
  SOFT = 'soft',
  TOOL = 'tool',
  CERTIFICATION = 'certification',
  LANGUAGE = 'language',
}

export enum ProficiencyLevel {
  NOVICE = 'novice',
  BEGINNER = 'beginner',
  INTERMEDIATE = 'intermediate',
  ADVANCED = 'advanced',
  EXPERT = 'expert',
}

export enum GigStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  CLOSED = 'closed',
}

export enum GigApplicationStatus {
  APPLIED = 'applied',
  SHORTLISTED = 'shortlisted',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  WITHDRAWN = 'withdrawn',
}

export enum MatchScoreBand {
  EXCELLENT = 'excellent', // 85-100
  GOOD = 'good', // 65-84
  FAIR = 'fair', // 40-64
  POOR = 'poor', // 0-39
}

export interface EmployeeSkill {
  skill_name: string;
  skill_type: SkillType;
  proficiency: ProficiencyLevel;
  years_of_experience: number;
  last_used?: string;
  certified: boolean;
  certification_id?: string;
}

export interface GigRequirement {
  skill_name: string;
  skill_type: SkillType;
  min_proficiency: ProficiencyLevel;
  weight: number; // 0-100
}

export interface TalentMatch {
  user_id: string;
  user_name: string;
  match_score: number;
  band: MatchScoreBand;
  matched_skills: string[];
  missing_skills: string[];
  availability: string;
}

@Entity('si_skills')
@Index(['organization_id', 'user_id'], { unique: true })
export class SiSkillInventory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'simple-json' })
  skills: EmployeeSkill[];

  @Column({ type: 'int', default: 0 })
  skill_count: number;

  @Column({ type: 'simple-json', nullable: true })
  skill_taxonomy: string[];

  @Column({ type: 'text', nullable: true })
  bio: string;

  @Column({ type: 'text', nullable: true })
  headline: string;

  @Column({ type: 'simple-json', nullable: true })
  work_preferences: {
    remote: boolean;
    onsite: boolean;
    hybrid: boolean;
    travel_willingness: number;
    preferred_departments: string[];
  };

  @Column({ type: 'timestamptz', nullable: true })
  last_assessed_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  last_updated_by_user: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('si_gigs')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'department'])
@Index(['organization_id', 'owner_user_id'])
export class SiGig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  owner_user_id: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ length: 100 })
  department: string;

  @Column({ type: 'simple-json' })
  requirements: GigRequirement[];

  @Column({ type: 'simple-json', nullable: true })
  required_skills: string[];

  @Column({ type: 'simple-enum', enum: GigStatus, default: GigStatus.OPEN })
  status: GigStatus;

  @Column({ type: 'simple-json', nullable: true })
  effort: { hours_estimate: number; duration_weeks: number; level: 'junior' | 'mid' | 'senior' | 'lead' };

  @Column({ type: 'timestamptz', nullable: true })
  start_date: Date;

  @Column({ type: 'timestamptz', nullable: true })
  end_date: Date;

  @Column({ type: 'simple-json', nullable: true })
  compensation: { type: 'fixed' | 'hourly'; amount: number; currency: string };

  @Column({ type: 'int', default: 0 })
  application_count: number;

  @Column({ type: 'text', nullable: true })
  selected_user_id: string;

  @Column({ type: 'timestamptz', nullable: true })
  closed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => SiGigApplication, (a) => a.gig)
  applications: SiGigApplication[];
}

@Entity('si_gig_applications')
@Index(['organization_id', 'gig_id'])
@Index(['organization_id', 'user_id'])
@Index(['gig_id', 'user_id'], { unique: true })
export class SiGigApplication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  gig_id: string;

  @ManyToOne(() => SiGig, (g) => g.applications, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'gig_id' })
  gig: SiGig;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'simple-enum', enum: GigApplicationStatus, default: GigApplicationStatus.APPLIED })
  status: GigApplicationStatus;

  @Column({ type: 'text', nullable: true })
  cover_letter: string;

  @Column({ type: 'simple-json', nullable: true })
  matched_skills: string[];

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  match_score: number;

  @Column({ type: 'simple-json', nullable: true })
  proposed: { hours_per_week?: number; start_date?: string; rate?: number };

  @Column({ type: 'timestamptz', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ type: 'timestamptz', nullable: true })
  accepted_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('si_career_paths')
@Index(['organization_id', 'user_id'])
@Index(['organization_id', 'target_role'])
export class SiCareerPath {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ length: 255 })
  target_role: string;

  @Column({ length: 255, nullable: true })
  current_role: string;

  @Column({ type: 'simple-json' })
  gap_skills: Array<{ skill_name: string; current_level: ProficiencyLevel; target_level: ProficiencyLevel }>;

  @Column({ type: 'simple-json', nullable: true })
  recommended_learning: Array<{ title: string; type: 'course' | 'certification' | 'on_the_job'; provider?: string; url?: string }>;

  @Column({ type: 'int', default: 0 })
  readiness_score: number;

  @Column({ type: 'simple-json', nullable: true })
  milestones: Array<{ title: string; target_date?: string; completed: boolean }>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ name: 'applications', type: 'jsonb', nullable: true })
  applications: any;
}
