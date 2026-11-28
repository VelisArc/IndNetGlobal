import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { ProjectTask } from './project-task.entity';

export enum DependencyType {
  FINISH_TO_START = 'finish_to_start',
  START_TO_START = 'start_to_start',
  FINISH_TO_FINISH = 'finish_to_finish',
  START_TO_FINISH = 'start_to_finish',
}

@Entity('project_task_dependencies')
@Index(['task_id', 'depends_on_task_id'])
@Unique(['task_id', 'depends_on_task_id'])
export class ProjectTaskDependency {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  task_id: string;

  @ManyToOne(() => ProjectTask, (task) => task.dependencies)
  @JoinColumn({ name: 'task_id' })
  task: ProjectTask;

  @Column({ type: 'uuid' })
  @Index()
  depends_on_task_id: string;

  @ManyToOne(() => ProjectTask, (task) => task.dependencies)
  @JoinColumn({ name: 'depends_on_task_id' })
  depends_on_task: ProjectTask;

  @Column({
    type: 'enum',
    enum: DependencyType,
    default: DependencyType.FINISH_TO_START,
  })
  type: DependencyType;

  @Column({ type: 'int', default: 0 })
  lag_days: number;

  @Column({ type: 'boolean', default: true })
  is_mandatory: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}