import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('cursor_positions')
@Index(['sessionId', 'participantId'])
@Index(['sessionId', 'timestamp'])
export class CursorPosition {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  sessionId: string;

  @Column('uuid')
  participantId: string;

  @Column('int')
  position: number;

  @Column('int', { nullable: true })
  line: number;

  @Column('int', { nullable: true })
  column: number;

  @Column('int', { nullable: true })
  x: number;

  @Column('int', { nullable: true })
  y: number;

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