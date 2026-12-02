import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type CompetencyLevel = 'foundation' | 'intermediate' | 'advanced' | 'expert';

@Entity('pm_competencies')
@Index(['organizationId'])
@Index(['organizationId', 'category'])
export class Competency {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'competency_code', length: 40 })
  competencyCode!: string;

  @Column({ name: 'name', length: 200 })
  name!: string;

  @Column({ name: 'category', length: 120 })
  category!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', name: 'default_level', length: 30, default: 'intermediate' })
  defaultLevel!: CompetencyLevel;

  @Column({ name: 'is_core', default: false })
  isCore!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
