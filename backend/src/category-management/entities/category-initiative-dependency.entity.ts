import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { CategoryInitiative } from './category-initiative.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum DependencyType {
  PREDECESSOR = 'predecessor',
  SUCCESSOR = 'successor',
  EXTERNAL = 'external',
  RESOURCE = 'resource',
  TECHNICAL = 'technical',
  REGULATORY = 'regulatory',
  FINANCIAL = 'financial',
  ORGANIZATIONAL = 'organizational',
}

export enum DependencyStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  SATISFIED = 'satisfied',
  BLOCKED = 'blocked',
  WAIVED = 'waived',
  CANCELLED = 'cancelled',
}

@Entity('category_initiative_dependencies')
@Index(['initiativeId', 'status'])
@Index(['dependsOnInitiativeId', 'status'])
export class CategoryInitiativeDependency {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  initiativeId: string;

  @ManyToOne(() => CategoryInitiative, (initiative) => initiative.initiativeDependencies)
  @JoinColumn({ name: 'initiativeId' })
  initiative: CategoryInitiative;

  @Column({ type: 'uuid', nullable: true })
  dependsOnInitiativeId: string;

  @ManyToOne(() => CategoryInitiative)
  @JoinColumn({ name: 'dependsOnInitiativeId' })
  dependsOnInitiative: CategoryInitiative;

  @Column({ type: 'varchar', length: 50, default: DependencyType.PREDECESSOR })
  type: DependencyType;

  @Column({ length: 200, nullable: true })
  externalDependencyName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50, default: DependencyStatus.PENDING })
  status: DependencyStatus;

  @Column({ type: Date, nullable: true })
  requiredByDate: Date;

  @Column({ type: Date, nullable: true })
  expectedDate: Date;

  @Column({ type: Date, nullable: true })
  satisfiedDate: Date;

  @Column({ type: 'simple-json', nullable: true })
  impact: {
    scheduleImpactDays?: number;
    costImpact?: number;
    scopeImpact?: string;
    qualityImpact?: string;
    riskImpact?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  mitigation: {
    alternativeApproach?: string;
    workaround?: string;
    escalationPath?: string[];
    contingencyBudget?: number;
  };

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;
}
