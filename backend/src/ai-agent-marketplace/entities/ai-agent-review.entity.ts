import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToOne,
} from 'typeorm';
import { AiAgentTemplate } from './ai-agent-template.entity';
import { User } from '../../iam/entities/user.entity';
import { AiAgentInstallation } from './ai-agent-installation.entity';

export enum ReviewStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  FLAGGED = 'flagged',
}

@Entity('ai_agent_reviews')
@Index(['templateId', 'status'])
@Index(['userId', 'templateId'], { unique: true })
@Index(['status', 'createdAt'])
export class AiAgentReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  rating: number;

  @Column('text', { nullable: true })
  title: string;

  @Column('text', { nullable: true })
  content: string;

  @Column({ type: 'simple-json', default: '{}' })
  pros: string[];

  @Column({ type: 'simple-json', default: '{}' })
  cons: string[];

  @Column({ type: 'simple-json', default: '{}' })
  ratings: {
    functionality: number;
    easeOfUse: number;
    performance: number;
    documentation: number;
    support: number;
    valueForMoney: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  context: {
    version: string;
    useCase: string;
    environment: 'development' | 'staging' | 'production';
    duration: string;
    teamSize: number;
  };

  @Column({
    type: 'simple-enum',
    enum: ReviewStatus,
    default: ReviewStatus.PENDING,
  })
  status: ReviewStatus;

  @Column({ nullable: true })
  templateId: string;

  @ManyToOne(() => AiAgentTemplate, (template) => template.reviews, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'template_id' })
  template: AiAgentTemplate;

  @Column({ nullable: true })
  userId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ nullable: true })
  moderatorId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'moderator_id' })
  moderator: User;

  @Column('text', { nullable: true })
  moderationNotes: string;

  @Column({ nullable: true })
  moderatedAt: Date;

  @Column({ type: 'simple-json', default: '{}' })
  helpful: {
    count: number;
    users: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  unhelpful: {
    count: number;
    users: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  reports: {
    count: number;
    reasons: string[];
    users: string[];
  };

  @Column({ nullable: true })
  reportedAt: Date;

  @Column({ nullable: true })
  installationId: string;

  @OneToOne(() => AiAgentInstallation, (installation) => installation.review)
  @JoinColumn({ name: 'installation_id' })
  installation: AiAgentInstallation;

  @Column({ type: 'simple-json', default: '{}' })
  response: {
    content: string;
    respondedBy: string;
    respondedAt: Date;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}