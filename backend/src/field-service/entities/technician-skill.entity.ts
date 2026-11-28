import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { Technician } from './technician.entity';

export enum SkillLevel {
  BEGINNER = 'beginner',
  INTERMEDIATE = 'intermediate',
  ADVANCED = 'advanced',
  EXPERT = 'expert',
  MASTER = 'master',
}

export enum SkillCategory {
  ELECTRICAL = 'electrical',
  MECHANICAL = 'mechanical',
  HVAC = 'hvac',
  PLUMBING = 'plumbing',
  NETWORKING = 'networking',
  SOFTWARE = 'software',
  INSTRUMENTATION = 'instrumentation',
  SAFETY = 'safety',
  CUSTOMER_SERVICE = 'customer_service',
  MANAGEMENT = 'management',
  CUSTOM = 'custom',
}

@Entity('field_technician_skills')
@Index(['organization_id', 'technician_id'])
@Index(['organization_id', 'skill_name'])
@Index(['technician_id', 'skill_name'], { unique: true })
export class TechnicianSkill {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  technician_id: string;

  @ManyToOne(() => Technician)
  @JoinColumn({ name: 'technician_id' })
  technician: Technician;

  @Column({ length: 100 })
  skill_name: string;

  @Column({ length: 255, nullable: true })
  skill_description: string;

  @Column({
    type: 'enum',
    enum: SkillCategory,
    default: SkillCategory.CUSTOM,
  })
  category: SkillCategory;

  @Column({
    type: 'enum',
    enum: SkillLevel,
    default: SkillLevel.BEGINNER,
  })
  level: SkillLevel;

  @Column({ type: 'boolean', default: true })
  verified: boolean;

  @Column({ nullable: true })
  verified_by: string;

  @Column({ nullable: true })
  verified_at: Date;

  @Column({ nullable: true })
  certified_at: Date;

  @Column({ nullable: true })
  certification_expiry: Date;

  @Column({ length: 100, nullable: true })
  certification_authority: string;

  @Column({ length: 100, nullable: true })
  certification_number: string;

  @Column({ type: 'int', default: 0 })
  years_experience: number;

  @Column({ type: 'int', default: 0 })
  jobs_completed: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  proficiency_score: number; // 0-100

  @Column('simple-json', { nullable: true })
  prerequisites: string[]; // Other skill IDs

  @Column('simple-json', { nullable: true })
  related_equipment: string[]; // Equipment types this skill applies to

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}