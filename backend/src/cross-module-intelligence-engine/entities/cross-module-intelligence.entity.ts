import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('cross_module_intelligence')
@Index(['tenantId', 'type', 'createdAt'])
@Index(['moduleA', 'moduleB', 'tenantId'])
export class CrossModuleIntelligence {
  @PrimaryColumn('uuid')
  intelligenceId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 50 })
  type: string;

  @Column({ length: 100, nullable: true })
  moduleA: string;

  @Column({ length: 100, nullable: true })
  moduleB: string;

  @Column('jsonb', { nullable: true })
  data: any;

  @Column('decimal', { precision: 5, scale: 4, nullable: true })
  strength: number;

  @Column('decimal', { precision: 5, scale: 4, nullable: true })
  confidence: number;

  @Column('jsonb', { nullable: true })
  metadata: any;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}