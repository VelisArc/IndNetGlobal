import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('selection_ranges')
@Index(['sessionId', 'participantId'])
@Index(['sessionId', 'timestamp'])
export class SelectionRange {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  sessionId: string;

  @Column('uuid')
  participantId: string;

  @Column('int')
  start: number;

  @Column('int')
  end: number;

  @Column('int', { nullable: true })
  startLine: number;

  @Column('int', { nullable: true })
  startColumn: number;

  @Column('int', { nullable: true })
  endLine: number;

  @Column('int', { nullable: true })
  endColumn: number;

  @Column('varchar', { length: 7 })
  color: string;

  @Column('varchar', { length: 100 })
  label: string;

  @Column('boolean', { default: true })
  visible: boolean;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  timestamp: Date;
}