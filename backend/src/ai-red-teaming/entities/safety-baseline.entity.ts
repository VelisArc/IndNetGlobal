import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('ai_safety_baselines')
@Index(['organizationId', 'modelName'])
export class SafetyBaseline {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  modelName: string;

  @Column({ nullable: true })
  modelVersion: string;

  @Column({ type: 'uuid', nullable: true })
  campaignId: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  safetyScore: number;

  @Column({ type: 'jsonb', nullable: true })
  attackCoverage: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  thresholds: Record<string, any>;

  @Column({ nullable: true })
  capturedAt: Date;

  @Column({ default: false })
  isCurrent: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
