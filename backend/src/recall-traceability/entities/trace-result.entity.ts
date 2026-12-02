import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const TRACE_DIRECTIONS = ['backward', 'forward'] as const;
export type TraceDirection = (typeof TRACE_DIRECTIONS)[number];

export interface TraceLinkRecord {
  from: string;
  to: string;
  type: string;
}

@Entity('trace_result')
@Check('CHK_trace_result_direction', "direction IN ('backward','forward')")
@Index('IDX_trace_result_org_case', ['organization_id', 'case_id', 'created_at'])
@Index('IDX_trace_result_org_created', ['organization_id', 'created_at'])
export class TraceResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  case_id: string;

  @Column({ type: 'varchar', length: 12 })
  direction: TraceDirection;

  @Column({ type: 'simple-json', default: '[]' })
  seed_lots: string[];

  @Column({ type: 'simple-json', default: '[]' })
  traced_lots: string[];

  @Column({ type: 'simple-json', default: '[]' })
  links: TraceLinkRecord[];

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  affected_quantity: number;

  @Column({ default: 0 })
  depth: number;

  @Column('uuid', { nullable: true })
  generated_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
