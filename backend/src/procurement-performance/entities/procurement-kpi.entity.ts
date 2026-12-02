import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum KpiCategory {
  EFFICIENCY = 'efficiency',
  EFFECTIVENESS = 'effectiveness',
  FINANCIAL = 'financial',
  COMPLIANCE = 'compliance',
  STAKEHOLDER = 'stakeholder',
  SUSTAINABILITY = 'sustainability',
  INNOVATION = 'innovation',
}

export enum KpiDirection {
  HIGHER_IS_BETTER = 'higher_is_better',
  LOWER_IS_BETTER = 'lower_is_better',
  TARGET = 'target',
}

@Entity('procurement_kpis')
@Index(['organizationId', 'category'])
@Index(['organizationId', 'isActive'])
export class ProcurementKpi {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  category: KpiCategory;

  @Column({ type: 'varchar', length: 50, default: KpiDirection.HIGHER_IS_BETTER })
  direction: KpiDirection;

  @Column({ length: 20 })
  unit: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  currentValue: number;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  targetValue: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  previousValue: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  achievementPercentage: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  trend: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  owner: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  dataSource: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  refreshFrequency: string;

  @Column({ type: 'simple-json', nullable: true })
  thresholds: {
    excellent?: number;
    good?: number;
    acceptable?: number;
    poor?: number;
  };

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'simple-json', nullable: true })
  history: any[];

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}