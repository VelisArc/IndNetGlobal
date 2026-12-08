import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('correlation_rules')
@Index(['tenantId', 'moduleA', 'moduleB', 'isActive'])
@Index(['ruleType', 'isActive'])
export class CorrelationRule {
  @PrimaryColumn('uuid')
  ruleId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100 })
  moduleA: string;

  @Column({ length: 100 })
  moduleB: string;

  @Column({ length: 50 })
  ruleType: string;

  @Column('decimal', { precision: 5, scale: 4 })
  minCorrelation: number;

  @Column('decimal', { precision: 5, scale: 4, nullable: true })
  maxCorrelation: number;

  @Column('jsonb', { nullable: true })
  conditions: any;

  @Column('jsonb', { nullable: true })
  actions: any;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: 0 })
  triggerCount: number;

  @Column({ nullable: true })
  lastTriggeredAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}